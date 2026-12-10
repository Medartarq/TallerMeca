import express from "express";
import helmet from "helmet";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z, ZodError } from "zod";
import {
  settingsSchema,
  settingsUpdateSchema,
  defaultSettings,
  productSchema,
  checkoutSchema,
  serviceSchema,
  serviceTransitions,
  toCents,
  toMilli,
  lineTotal,
  quantity,
  text,
  money,
} from "@taller/shared";
import { configuracion } from "./config.js";
import { baseDatos, transaccion, parsearJson, auditoria } from "./db.js";
import {
  requerirUsuario,
  permitir,
  hashContrasena,
  verificarContrasena,
  hashToken,
  fallar,
  identificador,
  limitarIntentos,
} from "./security.js";
import {
  bloquearSaldo,
  disponible,
  reservar,
  cambiarStock,
  consumirReservas,
  validarPrecision,
} from "./inventory.js";
import { operaciones, leerAdjunto } from "./operations.js";
import { purchasing } from "./purchasing.js";

const soloAdmin = permitir("ADMIN"),
  adminOAsesor = permitir("ADMIN", "ADVISOR");
async function leerConfiguracion(c: any = baseDatos()) {
  const filas = await c.query("SELECT payload FROM app_settings WHERE id=1");
  return filas.length
    ? settingsSchema.parse(parsearJson(filas[0].payload))
    : defaultSettings;
}
const consultaProductos = `SELECT p.*, COALESCE((SELECT SUM(b.quantity_milli) FROM stock_balances b JOIN warehouses w ON w.id=b.warehouse_id WHERE b.product_id=p.id AND w.active=TRUE AND w.web_enabled=TRUE),0)-COALESCE((SELECT SUM(r.quantity_milli) FROM stock_reservations r JOIN warehouses w ON w.id=r.warehouse_id WHERE r.product_id=p.id AND w.active=TRUE AND w.web_enabled=TRUE AND r.status='ACTIVE' AND r.expires_at>UTC_TIMESTAMP()),0) AS available_milli FROM products p`;
function productoDto(p: any) {
  return {
    id: p.id,
    sku: p.sku,
    slug: p.slug,
    name: p.name,
    category: p.category,
    brand: p.brand,
    description: p.description,
    compatibility: p.compatibility,
    imageUrl: p.image_url,
    unit: p.unit,
    precision: p.quantity_precision,
    priceCents: p.price_cents,
    published: Boolean(p.published),
    featured: Boolean(p.featured),
    active: Boolean(p.active),
    availableMilli: Number(p.available_milli || 0),
  };
}
const configuracionPublica = (s: any) => ({
  name: s.name,
  legalName: s.legalName,
  address: s.address,
  phone: s.phone,
  email: s.email,
  headline: s.headline,
  introduction: s.introduction,
  about: s.about,
  hours: s.hours,
  logoUrl: s.logoUrl,
  primaryColor: s.primaryColor,
  currency: s.currency,
});
const esquemaClave = z
  .string()
  .min(16)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/);
const claveUuid = (req: express.Request) =>
  esquemaClave.parse(req.get("Idempotency-Key"));
export function crearAplicacion() {
  const aplicacion = express();
  aplicacion.disable("x-powered-by");
  aplicacion.set("trust proxy", configuracion.trustProxy);
  aplicacion.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "img-src": ["'self'", "https:", "data:"],
          "style-src": ["'self'", "'unsafe-inline'"],
        },
      },
      crossOriginResourcePolicy: { policy: "same-origin" },
    }),
  );
  aplicacion.use(express.json({ limit: "8mb" }));
  aplicacion.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const origen = req.get("origin");
      const origenes = new Set([
        configuracion.origin,
        ...(!configuracion.production
          ? [
              `http://localhost:${configuracion.port}`,
              `http://127.0.0.1:${configuracion.port}`,
              "http://localhost:5173",
              "http://127.0.0.1:5173",
            ]
          : []),
      ]);
      if (origen && !origenes.has(origen))
        return res.status(403).json({ error: "Origen no permitido" });
    }
    next();
  });
  aplicacion.get("/api/v1/health", async (_q, r) => {
    try {
      await baseDatos().query("SELECT 1");
      r.json({ status: "ok", service: "gestion-taller" });
    } catch {
      r.status(503).json({ status: "error", service: "gestion-taller" });
    }
  });
  aplicacion.get("/api/v1/media/:id", async (q, r) => {
    const archivo = await leerAdjunto(identificador(q.params.id), true);
    r.setHeader("Content-Type", archivo.mime);
    r.setHeader("Cache-Control", "public, max-age=3600");
    r.send(archivo.buffer);
  });
  aplicacion.get("/api/v1/setup/status", async (_q, r) => {
    const filas = await baseDatos().query(
      "SELECT COUNT(*) AS count FROM users",
    );
    r.json({ initialized: filas[0].count > 0 });
  });
  aplicacion.post("/api/v1/setup", async (q, r) => {
    await limitarIntentos("setup:" + q.ip, 10);
    const entrada = z
      .object({
        token: z.string().min(32),
        name: text(160).min(2),
        email: z.string().email().max(150),
        password: z.string().min(12).max(128),
      })
      .parse(q.body);
    const actual = process.env.BOOTSTRAP_TOKEN || "";
    const proporcionado = Buffer.from(entrada.token);
    const esperado = Buffer.from(actual);
    if (
      !actual ||
      proporcionado.length !== esperado.length ||
      !timingSafeEqual(proporcionado, esperado)
    )
      fallar(403, "Token de inicialización incorrecto");
    const contrasena = await hashContrasena(entrada.password);
    const idUsuario = await transaccion(async (c) => {
      await c.query("SELECT id FROM app_settings WHERE id=1 FOR UPDATE");
      const usuarios = await c.query("SELECT id FROM users LIMIT 1");
      if (usuarios.length) fallar(409, "La instalación ya fue inicializada");
      const resultado = await c.query(
        "INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'ADMIN')",
        [entrada.name, entrada.email.toLowerCase(), contrasena],
      );
      await auditoria(
        c,
        resultado.insertId,
        "INITIAL_SETUP",
        "user",
        resultado.insertId,
      );
      return resultado.insertId;
    });
    r.status(201).json({ id: idUsuario });
  });
  aplicacion.post("/api/v1/auth/login", async (q, r) => {
    await limitarIntentos("login:" + q.ip, 30);
    const entrada = z
      .object({
        email: z.string().email(),
        password: z.string().min(1).max(128),
      })
      .parse(q.body);
    await limitarIntentos("identity:" + entrada.email.toLowerCase(), 12);
    const usuarios = await baseDatos().query(
      "SELECT * FROM users WHERE email=? AND active=TRUE",
      [entrada.email.toLowerCase()],
    );
    if (
      !usuarios.length ||
      !(await verificarContrasena(entrada.password, usuarios[0].password_hash))
    )
      fallar(401, "Correo o contraseña incorrectos");
    const token = randomBytes(32).toString("base64url");
    await baseDatos().query(
      "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 8 HOUR))",
      [hashToken(token), usuarios[0].id],
    );
    r.cookie(configuracion.cookie, token, {
      httpOnly: true,
      secure: configuracion.production,
      sameSite: "lax",
      path: "/",
      maxAge: 28800000,
    });
    const { id: identificador, name: nombre, email, role } = usuarios[0];
    r.json({ id: identificador, name: nombre, email, role });
  });
  aplicacion.post("/api/v1/auth/logout", requerirUsuario, async (q, r) => {
    const cookie = q.headers.cookie
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(configuracion.cookie + "="))
      ?.slice(configuracion.cookie.length + 1);
    await baseDatos().query("DELETE FROM sessions WHERE token_hash=?", [
      hashToken(cookie || ""),
    ]);
    r.clearCookie(configuracion.cookie, {
      path: "/",
      secure: configuracion.production,
      httpOnly: true,
      sameSite: "lax",
    });
    r.status(204).end();
  });
  aplicacion.get("/api/v1/auth/me", requerirUsuario, (q, r) => r.json(q.user));
  aplicacion.get("/api/v1/public/site", async (_q, r) =>
    r.json(configuracionPublica(await leerConfiguracion())),
  );
  aplicacion.get("/api/v1/public/products", async (q, r) => {
    const busqueda = text(100).parse(q.query.search || "");
    const categoria = text(80).parse(q.query.category || "");
    const pagina = z.coerce
      .number()
      .int()
      .min(1)
      .max(10000)
      .parse(q.query.page || 1);
    const condicion =
      " WHERE p.active=TRUE AND p.published=TRUE AND (?='' OR p.name LIKE ? OR p.sku LIKE ? OR p.brand LIKE ?) AND (?='' OR p.category=?)";
    const parametros = [
      busqueda,
      "%" + busqueda + "%",
      "%" + busqueda + "%",
      "%" + busqueda + "%",
      categoria,
      categoria,
    ];
    const productos = await baseDatos().query(
      consultaProductos +
        condicion +
        " ORDER BY p.featured DESC,p.id DESC LIMIT 24 OFFSET ?",
      [...parametros, (pagina - 1) * 24],
    );
    const conteo = await baseDatos().query(
      "SELECT COUNT(*) AS total FROM products p" + condicion,
      parametros,
    );
    const categorias = await baseDatos().query(
      "SELECT DISTINCT category FROM products WHERE active=TRUE AND published=TRUE ORDER BY category",
    );
    r.json({
      items: productos.map(productoDto),
      total: conteo[0].total,
      page: pagina,
      categories: categorias.map((x: any) => x.category),
    });
  });
  aplicacion.get("/api/v1/public/products/:slug", async (q, r) => {
    const filas = await baseDatos().query(
      consultaProductos +
        " WHERE p.slug=? AND p.active=TRUE AND p.published=TRUE",
      [q.params.slug],
    );
    if (!filas.length) fallar(404, "Producto no encontrado");
    r.json(productoDto(filas[0]));
  });
  aplicacion.post("/api/v1/public/checkout", async (q, r) => {
    await limitarIntentos("checkout:" + q.ip, 30);
    const entrada = checkoutSchema.parse(q.body);
    const clave = claveUuid(q);
    const hashSolicitud = hashToken(JSON.stringify(entrada));
    const salida = await transaccion(async (c) => {
      await c.query(
        "INSERT IGNORE INTO checkout_requests(idempotency_key,request_hash) VALUES(?,?)",
        [clave, hashSolicitud],
      );
      const solicitudes = await c.query(
        "SELECT * FROM checkout_requests WHERE idempotency_key=? FOR UPDATE",
        [clave],
      );
      if (solicitudes[0].request_hash !== hashSolicitud)
        fallar(409, "La clave de solicitud ya fue utilizada con otros datos");
      if (solicitudes[0].order_id) {
        const anterior = await c.query(
          "SELECT id,public_token,total_cents,currency,JSON_UNQUOTE(JSON_EXTRACT(settings_snapshot,'$.salePrefix')) AS salePrefix FROM sales_orders WHERE id=?",
          [solicitudes[0].order_id],
        );
        return anterior[0];
      }
      const sitio = await leerConfiguracion(c);
      let total = 0;
      const elementos = [];
      for (const elemento of [...entrada.items].sort(
        (a, b) => a.productId - b.productId,
      )) {
        const filas = await c.query(
          "SELECT * FROM products WHERE id=? AND active=TRUE AND published=TRUE FOR UPDATE",
          [elemento.productId],
        );
        if (!filas.length) fallar(409, "Un producto ya no está disponible");
        const producto = filas[0];
        if (producto.price_cents !== elemento.expectedPriceCents)
          fallar(
            409,
            "El precio cambió. Actualiza el carrito y confirma nuevamente.",
            "PRICE_CHANGED",
          );
        const cantidad = toMilli(elemento.quantity);
        validarPrecision(cantidad, producto.quantity_precision);
        const suma = lineTotal(producto.price_cents, cantidad);
        total += suma;
        if (!Number.isSafeInteger(total)) fallar(400, "Pedido fuera de rango");
        elementos.push({ product: producto, qty: cantidad, sum: suma });
      }
      const vencimiento = new Date(
        Date.now() + configuracion.reservationHours * 3600000,
      );
      const token = randomBytes(24).toString("hex");
      const pedido = await c.query(
        "INSERT INTO sales_orders(public_token,customer_name,phone,email,notes,total_cents,currency,expires_at,settings_snapshot) VALUES(?,?,?,?,?,?,?,?,?)",
        [
          token,
          entrada.name,
          entrada.phone,
          entrada.email,
          entrada.notes,
          total,
          sitio.currency,
          vencimiento,
          JSON.stringify(sitio),
        ],
      );
      for (const { product: producto, qty: cantidad, sum: suma } of elementos) {
        await reservar(
          c,
          producto.id,
          cantidad,
          { orderId: pedido.insertId },
          vencimiento,
        );
        await c.query(
          "INSERT INTO sales_lines(order_id,product_id,sku,name,unit,quantity_milli,price_cents,total_cents) VALUES(?,?,?,?,?,?,?,?)",
          [
            pedido.insertId,
            producto.id,
            producto.sku,
            producto.name,
            producto.unit,
            cantidad,
            producto.price_cents,
            suma,
          ],
        );
      }
      await c.query(
        "UPDATE checkout_requests SET order_id=? WHERE idempotency_key=?",
        [pedido.insertId, clave],
      );
      await auditoria(c, null, "ORDER_CREATED", "sale", pedido.insertId);
      return {
        id: pedido.insertId,
        public_token: token,
        total_cents: total,
        currency: sitio.currency,
        salePrefix: sitio.salePrefix,
      };
    });
    r.status(201).json({
      number: salida.salePrefix + "-" + String(salida.id).padStart(6, "0"),
      totalCents: salida.total_cents,
      currency: salida.currency,
      message:
        "Pedido recibido. El personal confirmará disponibilidad, pago y retiro.",
    });
  });
  aplicacion.use("/api/v1", requerirUsuario);
  aplicacion.use("/api/v1", operaciones);
  aplicacion.use("/api/v1", purchasing);
  aplicacion.get("/api/v1/dashboard", async (q, r) => {
    const c = baseDatos();
    const productos = await c.query("SELECT COUNT(*) AS total FROM products");
    const servicios = await c.query(
      "SELECT COUNT(*) AS total FROM service_records WHERE status NOT IN ('DELIVERED','CANCELLED')",
    );
    const resultado: any = {
      products: productos[0].total,
      services: servicios[0].total,
    };
    if (q.user!.role !== "TECHNICIAN") {
      const ventas = await c.query(
        "SELECT COUNT(*) AS total,COALESCE(SUM(total_cents),0) AS amount FROM sales_orders WHERE status NOT IN ('CANCELLED','EXPIRED')",
      );
      resultado.orders = ventas[0].total;
      resultado.amount = Number(ventas[0].amount);
    }
    r.json(resultado);
  });
  aplicacion.get("/api/v1/staff/settings", async (_q, r) => {
    const { taxId: _taxId, ...rest } = await leerConfiguracion();
    r.json(rest);
  });
  aplicacion.get("/api/v1/settings", soloAdmin, async (_q, r) =>
    r.json(await leerConfiguracion()),
  );
  aplicacion.put("/api/v1/settings", soloAdmin, async (q, r) => {
    const entrada = settingsUpdateSchema.parse(q.body);
    await transaccion(async (c) => {
      const anterior = await leerConfiguracion(c);
      if (anterior.currency !== entrada.currency) {
        const n = await c.query("SELECT COUNT(*) AS total FROM products");
        if (n[0].total)
          fallar(
            409,
            "Cambiar moneda con productos existentes requiere migración de precios",
          );
      }
      await c.query("UPDATE app_settings SET payload=? WHERE id=1", [
        JSON.stringify(entrada),
      ]);
      await auditoria(c, q.user!.id, "SETTINGS_UPDATED", "settings", 1);
    });
    r.json(entrada);
  });
  aplicacion.get("/api/v1/products", async (_q, r) => {
    const filas = await baseDatos().query(
      consultaProductos + " ORDER BY p.id DESC LIMIT 500",
    );
    r.json(filas.map(productoDto));
  });
  aplicacion.post("/api/v1/products", soloAdmin, async (q, r) => {
    const p = productSchema.parse(q.body);
    const idNuevo = await transaccion(async (c) => {
      const resultado = await c.query(
        "INSERT INTO products(sku,slug,name,category,brand,description,compatibility,image_url,unit,quantity_precision,price_cents,published,featured,active) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [
          p.sku,
          p.slug,
          p.name,
          p.category,
          p.brand,
          p.description,
          p.compatibility,
          p.imageUrl,
          p.unit,
          p.precision,
          toCents(p.price),
          p.published,
          p.featured,
          p.active,
        ],
      );
      await auditoria(
        c,
        q.user!.id,
        "PRODUCT_CREATED",
        "product",
        resultado.insertId,
      );
      return resultado.insertId;
    });
    r.status(201).json({ id: idNuevo });
  });
  aplicacion.put("/api/v1/products/:id", soloAdmin, async (q, r) => {
    const idProducto = identificador(q.params.id);
    const p = productSchema.parse(q.body);
    await transaccion(async (c) => {
      const filas = await c.query(
        "SELECT quantity_precision,unit FROM products WHERE id=? FOR UPDATE",
        [idProducto],
      );
      if (!filas.length) fallar(404, "Producto no encontrado");
      if (
        filas[0].quantity_precision !== p.precision ||
        filas[0].unit !== p.unit
      ) {
        const usado = await c.query(
          "SELECT id FROM stock_movements WHERE product_id=? LIMIT 1",
          [idProducto],
        );
        if (usado.length)
          fallar(
            409,
            "La unidad y precisión de un SKU con movimientos son inmutables",
          );
      }
      await c.query(
        "UPDATE products SET sku=?,slug=?,name=?,category=?,brand=?,description=?,compatibility=?,image_url=?,unit=?,quantity_precision=?,price_cents=?,published=?,featured=?,active=? WHERE id=?",
        [
          p.sku,
          p.slug,
          p.name,
          p.category,
          p.brand,
          p.description,
          p.compatibility,
          p.imageUrl,
          p.unit,
          p.precision,
          toCents(p.price),
          p.published,
          p.featured,
          p.active,
          idProducto,
        ],
      );
      await auditoria(c, q.user!.id, "PRODUCT_UPDATED", "product", idProducto);
    });
    r.status(204).end();
  });
  aplicacion.get("/api/v1/warehouses", async (_q, r) =>
    r.json(await baseDatos().query("SELECT * FROM warehouses ORDER BY id")),
  );
  aplicacion.post("/api/v1/warehouses", soloAdmin, async (q, r) => {
    const v = z
      .object({ name: text(100).min(2), webEnabled: z.boolean() })
      .parse(q.body);
    const idNuevo = await transaccion(async (c) => {
      const resultado = await c.query(
        "INSERT INTO warehouses(name,web_enabled) VALUES(?,?)",
        [v.name, v.webEnabled],
      );
      await auditoria(
        c,
        q.user!.id,
        "WAREHOUSE_CREATED",
        "warehouse",
        resultado.insertId,
      );
      return resultado.insertId;
    });
    r.status(201).json({ id: idNuevo });
  });
  aplicacion.put("/api/v1/warehouses/:id", soloAdmin, async (q, r) => {
    const idAlmacen = identificador(q.params.id);
    const v = z
      .object({
        name: text(100).min(2),
        webEnabled: z.boolean(),
        active: z.boolean(),
      })
      .parse(q.body);
    await transaccion(async (c) => {
      const filas = await c.query(
        "SELECT id,active FROM warehouses WHERE id=? FOR UPDATE",
        [idAlmacen],
      );
      if (!filas.length) fallar(404, "Almacén no encontrado");
      if (filas[0].active && !v.active) {
        const activo = await c.query(
          "SELECT id FROM warehouses WHERE active=TRUE FOR UPDATE",
        );
        if (activo.length < 2)
          fallar(409, "Conservar al menos un almacén activo");
      }
      await c.query(
        "UPDATE warehouses SET name=?,web_enabled=?,active=? WHERE id=?",
        [v.name, v.webEnabled, v.active, idAlmacen],
      );
      await auditoria(
        c,
        q.user!.id,
        "WAREHOUSE_UPDATED",
        "warehouse",
        idAlmacen,
        { active: v.active, webEnabled: v.webEnabled },
      );
    });
    r.status(204).end();
  });
  aplicacion.get("/api/v1/inventory", adminOAsesor, async (_q, r) => {
    const saldos = await baseDatos().query(
      "SELECT b.*,p.sku,p.name,p.unit,w.name AS warehouse,COALESCE((SELECT SUM(quantity_milli) FROM stock_reservations r WHERE r.product_id=b.product_id AND r.warehouse_id=b.warehouse_id AND r.status='ACTIVE' AND r.expires_at>UTC_TIMESTAMP()),0) AS reserved_milli FROM stock_balances b JOIN products p ON p.id=b.product_id JOIN warehouses w ON w.id=b.warehouse_id ORDER BY p.name,w.id",
    );
    const movimientos = await baseDatos().query(
      "SELECT m.*,p.name,p.sku,w.name AS warehouse FROM stock_movements m JOIN products p ON p.id=m.product_id JOIN warehouses w ON w.id=m.warehouse_id ORDER BY m.id DESC LIMIT 100",
    );
    r.json({ balances: saldos, movements: movimientos });
  });
  aplicacion.post("/api/v1/inventory/movements", soloAdmin, async (q, r) => {
    const entrada = z
      .object({
        productId: z.number().int().positive(),
        warehouseId: z.number().int().positive(),
        quantity,
        kind: z.enum(["IN", "OUT", "TRANSFER"]),
        targetWarehouseId: z.number().int().positive().optional(),
        reason: text(500).min(3),
      })
      .parse(q.body);
    const clave = claveUuid(q);
    const hash = hashToken(JSON.stringify(entrada));
    await transaccion(async (c) => {
      await c.query(
        "INSERT IGNORE INTO checkout_requests(idempotency_key,request_hash) VALUES(?,?)",
        ["movement_" + clave, hash],
      );
      const solicitud = await c.query(
        "SELECT * FROM checkout_requests WHERE idempotency_key=? FOR UPDATE",
        ["movement_" + clave],
      );
      if (solicitud[0].request_hash !== hash)
        fallar(409, "Clave reutilizada con datos distintos");
      const existente = await c.query(
        "SELECT id FROM stock_movements WHERE origin_key=?",
        ["manual:" + clave],
      );
      if (existente.length) return;
      const filas = await c.query(
        "SELECT quantity_precision FROM products WHERE id=? AND active=TRUE",
        [entrada.productId],
      );
      if (!filas.length) fallar(404, "Producto inactivo");
      const almacenesRequeridos =
        entrada.kind === "TRANSFER"
          ? [entrada.warehouseId, entrada.targetWarehouseId!]
          : [entrada.warehouseId];
      const almacenesActivos = await c.query(
        `SELECT id FROM warehouses WHERE id IN (${almacenesRequeridos
          .map(() => "?")
          .join(",")}) AND active=TRUE`,
        almacenesRequeridos,
      );
      if (almacenesActivos.length !== almacenesRequeridos.length)
        fallar(409, "El almacén seleccionado está inactivo");
      const importe = toMilli(entrada.quantity);
      validarPrecision(importe, filas[0].quantity_precision);
      if (entrada.kind === "TRANSFER") {
        if (
          !entrada.targetWarehouseId ||
          entrada.targetWarehouseId === entrada.warehouseId
        )
          fallar(400, "Selecciona otro almacén de destino");
        for (const w of [entrada.warehouseId, entrada.targetWarehouseId].sort(
          (a, b) => a - b,
        ))
          await bloquearSaldo(c, entrada.productId, w);
      }
      await cambiarStock(
        c,
        entrada.productId,
        entrada.warehouseId,
        entrada.kind === "IN" ? importe : -importe,
        entrada.reason,
        "manual:" + clave,
        q.user!.id,
      );
      if (entrada.kind === "TRANSFER")
        await cambiarStock(
          c,
          entrada.productId,
          entrada.targetWarehouseId!,
          importe,
          entrada.reason,
          "transfer:" + clave,
          q.user!.id,
        );
    });
    r.status(204).end();
  });
  aplicacion.get("/api/v1/sales", adminOAsesor, async (_q, r) =>
    r.json(
      await baseDatos().query(
        "SELECT id,customer_name,phone,email,notes,status,total_cents,payment_cents,currency,expires_at,created_at,JSON_UNQUOTE(JSON_EXTRACT(settings_snapshot,'$.salePrefix')) AS sale_prefix FROM sales_orders ORDER BY id DESC LIMIT 200",
      ),
    ),
  );
  aplicacion.get("/api/v1/sales/:id", adminOAsesor, async (q, r) => {
    const idPedido = identificador(q.params.id);
    const filas = await baseDatos().query(
      "SELECT id,customer_name,phone,email,notes,status,total_cents,payment_cents,currency,expires_at,created_at,JSON_UNQUOTE(JSON_EXTRACT(settings_snapshot,'$.salePrefix')) AS sale_prefix FROM sales_orders WHERE id=?",
      [idPedido],
    );
    if (!filas.length) fallar(404, "Pedido no encontrado");
    r.json({
      ...filas[0],
      lines: await baseDatos().query(
        "SELECT * FROM sales_lines WHERE order_id=?",
        [idPedido],
      ),
      payments: await baseDatos().query(
        "SELECT id,amount_cents,reference,created_at FROM payments WHERE order_id=?",
        [idPedido],
      ),
    });
  });
  aplicacion.post("/api/v1/sales/:id/status", adminOAsesor, async (q, r) => {
    const idPedido = identificador(q.params.id);
    const estado = z
      .enum(["CONFIRMED", "READY", "DELIVERED", "CANCELLED"])
      .parse(q.body.status);
    await transaccion(async (c) => {
      const filas = await c.query(
        "SELECT *,expires_at<=UTC_TIMESTAMP() AS expired FROM sales_orders WHERE id=? FOR UPDATE",
        [idPedido],
      );
      if (!filas.length) fallar(404, "Pedido no encontrado");
      const pedido = filas[0];
      if (pedido.status === estado) return;
      if (["DELIVERED", "CANCELLED", "EXPIRED"].includes(pedido.status))
        fallar(409, "El pedido ya está cerrado");
      if (estado === "CANCELLED") {
        if (pedido.payment_cents)
          fallar(
            409,
            "Pedido con pagos: registrar y verificar el reembolso antes de cancelar",
          );
        await c.query(
          "UPDATE stock_reservations SET status='RELEASED' WHERE order_id=? AND status='ACTIVE'",
          [idPedido],
        );
      } else {
        if (pedido.expired)
          fallar(
            409,
            "La reserva del pedido ha vencido; cancela el pedido y vuelve a solicitarlo",
          );
        if (
          (estado === "CONFIRMED" && pedido.status !== "PENDING") ||
          (estado === "READY" && pedido.status !== "CONFIRMED") ||
          (estado === "DELIVERED" && pedido.status !== "READY")
        )
          fallar(409, "Transición no permitida");
        if (estado === "DELIVERED") {
          if (pedido.payment_cents !== pedido.total_cents)
            fallar(409, "Registra el pago completo antes de entregar");
          await consumirReservas(c, { orderId: idPedido }, q.user!.id);
        }
      }
      await c.query("UPDATE sales_orders SET status=? WHERE id=?", [
        estado,
        idPedido,
      ]);
      await auditoria(c, q.user!.id, "SALE_" + estado, "sale", idPedido);
    });
    r.status(204).end();
  });
  aplicacion.post("/api/v1/sales/:id/payments", adminOAsesor, async (q, r) => {
    const idPedido = identificador(q.params.id);
    const v = z
      .object({ amount: money, reference: text(200).min(3) })
      .parse(q.body);
    const importe = toCents(v.amount);
    if (!importe) fallar(400, "El pago debe ser positivo");
    const clave = claveUuid(q);
    await transaccion(async (c) => {
      const pedidos = await c.query(
        "SELECT *,expires_at<=UTC_TIMESTAMP() AS expired FROM sales_orders WHERE id=? FOR UPDATE",
        [idPedido],
      );
      if (!pedidos.length) fallar(404, "Pedido no encontrado");
      const existente = await c.query(
        "SELECT order_id,amount_cents,reference FROM payments WHERE idempotency_key=?",
        [clave],
      );
      if (existente.length) {
        if (
          existente[0].order_id !== idPedido ||
          existente[0].amount_cents !== importe ||
          existente[0].reference !== v.reference
        )
          fallar(409, "Clave reutilizada");
        return;
      }
      const o = pedidos[0];
      if (!["CONFIRMED", "READY"].includes(o.status) || o.expired)
        fallar(
          409,
          "Solo se registra pago para un pedido confirmado con reserva vigente",
        );
      if (o.payment_cents + importe > o.total_cents)
        fallar(400, "El pago supera el saldo");
      await c.query(
        "INSERT INTO payments(order_id,amount_cents,reference,idempotency_key,user_id) VALUES(?,?,?,?,?)",
        [idPedido, importe, v.reference, clave, q.user!.id],
      );
      await c.query(
        "UPDATE sales_orders SET payment_cents=payment_cents+? WHERE id=?",
        [importe, idPedido],
      );
      // Un pago mantiene el compromiso de stock hasta entregar o reembolsar/cancelar.
      await c.query(
        "UPDATE sales_orders SET expires_at='9999-12-31 23:59:59' WHERE id=?",
        [idPedido],
      );
      await c.query(
        "UPDATE stock_reservations SET expires_at='9999-12-31 23:59:59' WHERE order_id=? AND status='ACTIVE'",
        [idPedido],
      );
      await auditoria(c, q.user!.id, "PAYMENT_REGISTERED", "sale", idPedido, {
        amount: importe,
      });
    });
    r.status(204).end();
  });
  aplicacion.get("/api/v1/services", async (_q, r) =>
    r.json(
      await baseDatos().query(
        "SELECT s.id,s.status,s.created_at,c.name AS customer,v.plate,JSON_UNQUOTE(JSON_EXTRACT(s.snapshot,'$.kind')) AS kind,JSON_UNQUOTE(JSON_EXTRACT(s.workshop_snapshot,'$.orderPrefix')) AS order_prefix FROM service_records s JOIN customers c ON c.id=s.customer_id JOIN vehicles v ON v.id=s.vehicle_id ORDER BY s.id DESC LIMIT 200",
      ),
    ),
  );
  aplicacion.post("/api/v1/services", adminOAsesor, async (q, r) => {
    const v = serviceSchema.parse(q.body);
    if (v.inventory.some((x) => x.answer === "PENDIENTE"))
      fallar(400, "Completa el inventario antes de confirmar recepción");
    const idServicio = await transaccion(async (c) => {
      const perfil = await leerConfiguracion(c);
      const enviado = v.inventory.map((x) => x.name);
      if (
        enviado.length !== perfil.inventoryItems.length ||
        new Set(enviado).size !== enviado.length ||
        perfil.inventoryItems.some(
          (nombre: string) => !enviado.includes(nombre),
        )
      )
        fallar(
          400,
          "El inventario cambió. Actualiza el formulario antes de confirmar.",
        );
      const cliente = await c.query(
        "INSERT INTO customers(name,document_number,phone,email) VALUES(?,?,?,?)",
        [v.customer, v.document, v.phone, v.email],
      );
      await c.query(
        "INSERT INTO vehicles(plate,brand,model,payload) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)",
        [v.plate.toUpperCase(), v.brand, v.model, JSON.stringify(v)],
      );
      const vehiculo = await c.query("SELECT id FROM vehicles WHERE plate=?", [
        v.plate.toUpperCase(),
      ]);
      const s = await c.query(
        "INSERT INTO service_records(customer_id,vehicle_id,snapshot,workshop_snapshot,work_notes,verification,delivery_notes,created_by) VALUES(?,?,?,?, '', '', '',?)",
        [
          cliente.insertId,
          vehiculo[0].id,
          JSON.stringify({
            ...v,
            plate: v.plate.toUpperCase(),
            authorizationAt: new Date().toISOString(),
          }),
          JSON.stringify(await leerConfiguracion(c)),
          q.user!.id,
        ],
      );
      await auditoria(
        c,
        q.user!.id,
        "CHECKLIST_CREATED",
        "service",
        s.insertId,
      );
      return s.insertId;
    });
    r.status(201).json({ id: idServicio });
  });
  aplicacion.get("/api/v1/services/:id", async (q, r) => {
    const idServicio = identificador(q.params.id);
    const filas = await baseDatos().query(
      "SELECT * FROM service_records WHERE id=?",
      [idServicio],
    );
    if (!filas.length) fallar(404, "Expediente no encontrado");
    const materiales = await baseDatos().query(
      "SELECT r.*,p.name,p.sku,p.unit FROM stock_reservations r JOIN products p ON p.id=r.product_id WHERE r.service_id=? ORDER BY r.id",
      [idServicio],
    );
    r.json({
      ...filas[0],
      snapshot: parsearJson(filas[0].snapshot),
      workshop: parsearJson(filas[0].workshop_snapshot),
      materials: materiales,
    });
  });
  aplicacion.put("/api/v1/services/:id", async (q, r) => {
    const idServicio = identificador(q.params.id);
    const v = z
      .object({
        status: z.string(),
        workNotes: text(10000),
        verification: text(5000),
        deliveryNotes: text(5000),
        deliveredTo: text(160),
      })
      .parse(q.body);
    await transaccion(async (c) => {
      const filas = await c.query(
        "SELECT * FROM service_records WHERE id=? FOR UPDATE",
        [idServicio],
      );
      if (!filas.length) fallar(404, "Expediente no encontrado");
      const anterior = filas[0];
      if (["DELIVERED", "CANCELLED"].includes(anterior.status))
        fallar(409, "Expediente cerrado");
      if (
        v.status !== anterior.status &&
        !serviceTransitions[anterior.status]?.includes(v.status)
      )
        fallar(409, "Transición no permitida");
      if (
        q.user!.role === "TECHNICIAN" &&
        ["DELIVERED", "CANCELLED"].includes(v.status)
      )
        fallar(403, "Solo atención o administración cierra el servicio");
      if (v.status === "READY" && !v.verification.trim())
        fallar(400, "Registra la verificación antes de marcar listo");
      if (v.status === "DELIVERED" && (!v.deliveredTo || !v.deliveryNotes))
        fallar(400, "Registra persona de retiro y conformidad");
      if (["DELIVERED", "CANCELLED"].includes(v.status)) {
        const retenido = await c.query(
          "SELECT id FROM stock_reservations WHERE service_id=? AND status='ACTIVE'",
          [idServicio],
        );
        if (v.status === "DELIVERED" && retenido.length)
          fallar(
            409,
            "Consume o libera todos los materiales reservados antes de entregar",
          );
        if (v.status === "CANCELLED")
          await c.query(
            "UPDATE stock_reservations SET status='RELEASED' WHERE service_id=? AND status='ACTIVE'",
            [idServicio],
          );
      }
      await c.query(
        "UPDATE service_records SET status=?,work_notes=?,verification=?,delivery_notes=?,delivered_to=?,delivered_at=IF(?='DELIVERED',UTC_TIMESTAMP(),delivered_at) WHERE id=?",
        [
          v.status,
          v.workNotes,
          v.verification,
          v.deliveryNotes,
          v.deliveredTo,
          v.status,
          idServicio,
        ],
      );
      await auditoria(c, q.user!.id, "SERVICE_UPDATED", "service", idServicio, {
        from: anterior.status,
        to: v.status,
      });
    });
    r.status(204).end();
  });
  aplicacion.post(
    "/api/v1/services/:id/materials",
    adminOAsesor,
    async (q, r) => {
      const idServicio = identificador(q.params.id);
      const v = z
        .object({
          productId: z.number().int().positive().optional(),
          quantity: quantity.optional(),
          action: z.enum(["RESERVE", "CONSUME", "RELEASE"]),
        })
        .refine(
          (x) =>
            x.action !== "RESERVE" ||
            (x.productId !== undefined && x.quantity !== undefined),
          "Indica producto y cantidad para reservar",
        )
        .parse(q.body);
      const claveMaterial = v.action === "RESERVE" ? claveUuid(q) : null;
      await transaccion(async (c) => {
        const s = await c.query(
          "SELECT status FROM service_records WHERE id=? FOR UPDATE",
          [idServicio],
        );
        if (!s.length || ["DELIVERED", "CANCELLED"].includes(s[0].status))
          fallar(409, "El servicio no está abierto");
        if (v.action === "RESERVE") {
          const hashSolicitud = hashToken(
            JSON.stringify({ serviceId: idServicio, ...v }),
          );
          const previo = await c.query(
            "SELECT request_hash FROM operation_requests WHERE request_key=?",
            ["material:" + claveMaterial],
          );
          if (previo.length) {
            if (previo[0].request_hash !== hashSolicitud)
              fallar(409, "Clave reutilizada con otros datos");
            return;
          }
          await c.query(
            "INSERT INTO operation_requests(request_key,request_hash) VALUES(?,?)",
            ["material:" + claveMaterial, hashSolicitud],
          );
          const filas = await c.query(
            "SELECT quantity_precision FROM products WHERE id=? AND active=TRUE",
            [v.productId!],
          );
          if (!filas.length) fallar(400, "Producto inactivo");
          const importe = toMilli(v.quantity!);
          validarPrecision(importe, filas[0].quantity_precision);
          await reservar(
            c,
            v.productId!,
            importe,
            { serviceId: idServicio },
            new Date(
              Date.now() + configuracion.serviceReservationHours * 3600000,
            ),
          );
        } else if (v.action === "CONSUME") {
          const consume = await consumirReservas(
            c,
            { serviceId: idServicio },
            q.user!.id,
          );
          if (!consume)
            fallar(
              409,
              "No hay materiales reservados activos para consumir.",
              "NO_ACTIVE_RESERVATIONS",
            );
        } else
          await c.query(
            "UPDATE stock_reservations SET status='RELEASED' WHERE service_id=? AND status='ACTIVE'",
            [idServicio],
          );
        await auditoria(
          c,
          q.user!.id,
          "MATERIALS_" + v.action,
          "service",
          idServicio,
        );
      });
      r.status(204).end();
    },
  );
  aplicacion.get("/api/v1/users", soloAdmin, async (_q, r) =>
    r.json(
      await baseDatos().query(
        "SELECT id,name,email,role,active FROM users ORDER BY id",
      ),
    ),
  );
  aplicacion.post("/api/v1/users", soloAdmin, async (q, r) => {
    const v = z
      .object({
        name: text(160).min(2),
        email: z.string().email().max(150),
        role: z.enum(["ADMIN", "ADVISOR", "TECHNICIAN"]),
        password: z.string().min(12).max(128),
      })
      .parse(q.body);
    const contrasena = await hashContrasena(v.password);
    await transaccion(async (c) => {
      const resultado = await c.query(
        "INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)",
        [v.name, v.email.toLowerCase(), contrasena, v.role],
      );
      await auditoria(
        c,
        q.user!.id,
        "USER_CREATED",
        "user",
        resultado.insertId,
      );
    });
    r.status(201).json({ ok: true });
  });
  aplicacion.get("/api/v1/audit", soloAdmin, async (_q, r) =>
    r.json(
      await baseDatos().query(
        "SELECT a.*,u.name AS user_name FROM audit_events a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 200",
      ),
    ),
  );
  aplicacion.use("/api", (_q, r) =>
    r.status(404).json({ error: "Ruta API no encontrada" }),
  );
  const dist = fileURLToPath(new URL("../../client/dist/", import.meta.url));
  if (existsSync(dist)) {
    aplicacion.use(express.static(dist));
    aplicacion.get(/^(?!\/api(?:\/|$)).*/, (_q, r) =>
      r.sendFile(dist + "index.html"),
    );
  }
  aplicacion.use(
    (
      error: any,
      _q: express.Request,
      r: express.Response,
      _next: express.NextFunction,
    ) => {
      const estado =
        error instanceof ZodError
          ? 400
          : error.status ||
            (error.code === "ER_DUP_ENTRY" && 409) ||
            (error.type === "entity.too.large" && 413) ||
            503;
      const mensaje =
        error instanceof ZodError
          ? error.issues
              .map((x) => x.path.join(".") + ": " + x.message)
              .join("; ")
          : error.status
            ? error.message
            : error.code === "ER_DUP_ENTRY"
              ? "Ya existe un registro con ese identificador"
              : "No se pudo completar la operación. Verifica el servicio y la base de datos.";
      r.status(estado).json({
        error: mensaje,
        code: error.status ? error.code || "REQUEST_ERROR" : "SERVICE_ERROR",
      });
    },
  );
  return aplicacion;
}
