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
import { config } from "./config.js";
import { database, transaction, parseJson, audit } from "./db.js";
import {
  requireUser,
  allow,
  hashPassword,
  verifyPassword,
  hashToken,
  fail,
  id,
  rateLimit,
} from "./security.js";
import {
  lockBalance,
  available,
  reserve,
  changeStock,
  consumeReservations,
  validatePrecision,
} from "./inventory.js";
import { operations, readAttachment } from "./operations.js";
import { purchasing } from "./purchasing.js";

const admin = allow("ADMIN"),
  operator = allow("ADMIN", "ADVISOR");
async function settings(c: any = database()) {
  const rows = await c.query("SELECT payload FROM app_settings WHERE id=1");
  return rows.length
    ? settingsSchema.parse(parseJson(rows[0].payload))
    : defaultSettings;
}
const productSelect = `SELECT p.*, COALESCE((SELECT SUM(b.quantity_milli) FROM stock_balances b JOIN warehouses w ON w.id=b.warehouse_id WHERE b.product_id=p.id AND w.active=TRUE AND w.web_enabled=TRUE),0)-COALESCE((SELECT SUM(r.quantity_milli) FROM stock_reservations r JOIN warehouses w ON w.id=r.warehouse_id WHERE r.product_id=p.id AND w.active=TRUE AND w.web_enabled=TRUE AND r.status='ACTIVE' AND r.expires_at>UTC_TIMESTAMP()),0) AS available_milli FROM products p`;
function productDto(p: any) {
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
const publicSettings = (s: any) => ({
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
const keySchema = z
  .string()
  .min(16)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/);
const uuidKey = (req: express.Request) =>
  keySchema.parse(req.get("Idempotency-Key"));
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);
  app.use(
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
  app.use(express.json({ limit: "8mb" }));
  app.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const origin = req.get("origin");
      const origins = new Set([
        config.origin,
        ...(!config.production
          ? [
              `http://localhost:${config.port}`,
              `http://127.0.0.1:${config.port}`,
              "http://localhost:5173",
              "http://127.0.0.1:5173",
            ]
          : []),
      ]);
      if (origin && !origins.has(origin))
        return res.status(403).json({ error: "Origen no permitido" });
    }
    next();
  });
  app.get("/api/v1/health", async (_q, r) => {
    try {
      await database().query("SELECT 1");
      r.json({ status: "ok", service: "gestion-taller" });
    } catch {
      r.status(503).json({ status: "error", service: "gestion-taller" });
    }
  });
  app.get("/api/v1/media/:id", async (q, r) => {
    const file = await readAttachment(id(q.params.id), true);
    r.setHeader("Content-Type", file.mime);
    r.setHeader("Cache-Control", "public, max-age=3600");
    r.send(file.buffer);
  });
  app.get("/api/v1/setup/status", async (_q, r) => {
    const rows = await database().query("SELECT COUNT(*) AS count FROM users");
    r.json({ initialized: rows[0].count > 0 });
  });
  app.post("/api/v1/setup", async (q, r) => {
    await rateLimit("setup:" + q.ip, 10);
    const input = z
      .object({
        token: z.string().min(32),
        name: text(160).min(2),
        email: z.string().email().max(150),
        password: z.string().min(12).max(128),
      })
      .parse(q.body);
    const actual = process.env.BOOTSTRAP_TOKEN || "";
    const provided = Buffer.from(input.token);
    const expected = Buffer.from(actual);
    if (
      !actual ||
      provided.length !== expected.length ||
      !timingSafeEqual(provided, expected)
    )
      fail(403, "Token de inicialización incorrecto");
    const pw = await hashPassword(input.password);
    const userId = await transaction(async (c) => {
      await c.query("SELECT id FROM app_settings WHERE id=1 FOR UPDATE");
      const users = await c.query("SELECT id FROM users LIMIT 1");
      if (users.length) fail(409, "La instalación ya fue inicializada");
      const result = await c.query(
        "INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'ADMIN')",
        [input.name, input.email.toLowerCase(), pw],
      );
      await audit(c, result.insertId, "INITIAL_SETUP", "user", result.insertId);
      return result.insertId;
    });
    r.status(201).json({ id: userId });
  });
  app.post("/api/v1/auth/login", async (q, r) => {
    await rateLimit("login:" + q.ip, 30);
    const input = z
      .object({
        email: z.string().email(),
        password: z.string().min(1).max(128),
      })
      .parse(q.body);
    await rateLimit("identity:" + input.email.toLowerCase(), 12);
    const users = await database().query(
      "SELECT * FROM users WHERE email=? AND active=TRUE",
      [input.email.toLowerCase()],
    );
    if (
      !users.length ||
      !(await verifyPassword(input.password, users[0].password_hash))
    )
      fail(401, "Correo o contraseña incorrectos");
    const token = randomBytes(32).toString("base64url");
    await database().query(
      "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 8 HOUR))",
      [hashToken(token), users[0].id],
    );
    r.cookie(config.cookie, token, {
      httpOnly: true,
      secure: config.production,
      sameSite: "lax",
      path: "/",
      maxAge: 28800000,
    });
    const { id, name, email, role } = users[0];
    r.json({ id, name, email, role });
  });
  app.post("/api/v1/auth/logout", requireUser, async (q, r) => {
    const cookie = q.headers.cookie
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(config.cookie + "="))
      ?.slice(config.cookie.length + 1);
    await database().query("DELETE FROM sessions WHERE token_hash=?", [
      hashToken(cookie || ""),
    ]);
    r.clearCookie(config.cookie, {
      path: "/",
      secure: config.production,
      httpOnly: true,
      sameSite: "lax",
    });
    r.status(204).end();
  });
  app.get("/api/v1/auth/me", requireUser, (q, r) => r.json(q.user));
  app.get("/api/v1/public/site", async (_q, r) =>
    r.json(publicSettings(await settings())),
  );
  app.get("/api/v1/public/products", async (q, r) => {
    const search = text(100).parse(q.query.search || "");
    const category = text(80).parse(q.query.category || "");
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(10000)
      .parse(q.query.page || 1);
    const where =
      " WHERE p.active=TRUE AND p.published=TRUE AND (?='' OR p.name LIKE ? OR p.sku LIKE ? OR p.brand LIKE ?) AND (?='' OR p.category=?)";
    const params = [
      search,
      "%" + search + "%",
      "%" + search + "%",
      "%" + search + "%",
      category,
      category,
    ];
    const products = await database().query(
      productSelect +
        where +
        " ORDER BY p.featured DESC,p.id DESC LIMIT 24 OFFSET ?",
      [...params, (page - 1) * 24],
    );
    const count = await database().query(
      "SELECT COUNT(*) AS total FROM products p" + where,
      params,
    );
    const categories = await database().query(
      "SELECT DISTINCT category FROM products WHERE active=TRUE AND published=TRUE ORDER BY category",
    );
    r.json({
      items: products.map(productDto),
      total: count[0].total,
      page,
      categories: categories.map((x: any) => x.category),
    });
  });
  app.get("/api/v1/public/products/:slug", async (q, r) => {
    const rows = await database().query(
      productSelect + " WHERE p.slug=? AND p.active=TRUE AND p.published=TRUE",
      [q.params.slug],
    );
    if (!rows.length) fail(404, "Producto no encontrado");
    r.json(productDto(rows[0]));
  });
  app.post("/api/v1/public/checkout", async (q, r) => {
    await rateLimit("checkout:" + q.ip, 30);
    const input = checkoutSchema.parse(q.body);
    const key = uuidKey(q);
    const requestHash = hashToken(JSON.stringify(input));
    const output = await transaction(async (c) => {
      await c.query(
        "INSERT IGNORE INTO checkout_requests(idempotency_key,request_hash) VALUES(?,?)",
        [key, requestHash],
      );
      const requests = await c.query(
        "SELECT * FROM checkout_requests WHERE idempotency_key=? FOR UPDATE",
        [key],
      );
      if (requests[0].request_hash !== requestHash)
        fail(409, "La clave de solicitud ya fue utilizada con otros datos");
      if (requests[0].order_id) {
        const old = await c.query(
          "SELECT id,public_token,total_cents,currency,JSON_UNQUOTE(JSON_EXTRACT(settings_snapshot,'$.salePrefix')) AS salePrefix FROM sales_orders WHERE id=?",
          [requests[0].order_id],
        );
        return old[0];
      }
      const site = await settings(c);
      let total = 0;
      const items = [];
      for (const item of [...input.items].sort(
        (a, b) => a.productId - b.productId,
      )) {
        const rows = await c.query(
          "SELECT * FROM products WHERE id=? AND active=TRUE AND published=TRUE FOR UPDATE",
          [item.productId],
        );
        if (!rows.length) fail(409, "Un producto ya no está disponible");
        const product = rows[0];
        if (product.price_cents !== item.expectedPriceCents)
          fail(
            409,
            "El precio cambió. Actualiza el carrito y confirma nuevamente.",
            "PRICE_CHANGED",
          );
        const qty = toMilli(item.quantity);
        validatePrecision(qty, product.quantity_precision);
        const sum = lineTotal(product.price_cents, qty);
        total += sum;
        if (!Number.isSafeInteger(total)) fail(400, "Pedido fuera de rango");
        items.push({ product, qty, sum });
      }
      const expiry = new Date(Date.now() + config.reservationHours * 3600000);
      const token = randomBytes(24).toString("hex");
      const order = await c.query(
        "INSERT INTO sales_orders(public_token,customer_name,phone,email,notes,total_cents,currency,expires_at,settings_snapshot) VALUES(?,?,?,?,?,?,?,?,?)",
        [
          token,
          input.name,
          input.phone,
          input.email,
          input.notes,
          total,
          site.currency,
          expiry,
          JSON.stringify(site),
        ],
      );
      for (const { product, qty, sum } of items) {
        await reserve(c, product.id, qty, { orderId: order.insertId }, expiry);
        await c.query(
          "INSERT INTO sales_lines(order_id,product_id,sku,name,unit,quantity_milli,price_cents,total_cents) VALUES(?,?,?,?,?,?,?,?)",
          [
            order.insertId,
            product.id,
            product.sku,
            product.name,
            product.unit,
            qty,
            product.price_cents,
            sum,
          ],
        );
      }
      await c.query(
        "UPDATE checkout_requests SET order_id=? WHERE idempotency_key=?",
        [order.insertId, key],
      );
      await audit(c, null, "ORDER_CREATED", "sale", order.insertId);
      return {
        id: order.insertId,
        public_token: token,
        total_cents: total,
        currency: site.currency,
        salePrefix: site.salePrefix,
      };
    });
    r.status(201).json({
      number: output.salePrefix + "-" + String(output.id).padStart(6, "0"),
      totalCents: output.total_cents,
      currency: output.currency,
      message:
        "Pedido recibido. El personal confirmará disponibilidad, pago y retiro.",
    });
  });
  app.use("/api/v1", requireUser);
  app.use("/api/v1", operations);
  app.use("/api/v1", purchasing);
  app.get("/api/v1/dashboard", async (q, r) => {
    const c = database();
    const products = await c.query("SELECT COUNT(*) AS total FROM products");
    const services = await c.query(
      "SELECT COUNT(*) AS total FROM service_records WHERE status NOT IN ('DELIVERED','CANCELLED')",
    );
    const result: any = {
      products: products[0].total,
      services: services[0].total,
    };
    if (q.user!.role !== "TECHNICIAN") {
      const sales = await c.query(
        "SELECT COUNT(*) AS total,COALESCE(SUM(total_cents),0) AS amount FROM sales_orders WHERE status NOT IN ('CANCELLED','EXPIRED')",
      );
      result.orders = sales[0].total;
      result.amount = Number(sales[0].amount);
    }
    r.json(result);
  });
  app.get("/api/v1/staff/settings", async (_q, r) => {
    const { taxId: _taxId, ...rest } = await settings();
    r.json(rest);
  });
  app.get("/api/v1/settings", admin, async (_q, r) => r.json(await settings()));
  app.put("/api/v1/settings", admin, async (q, r) => {
    const input = settingsUpdateSchema.parse(q.body);
    await transaction(async (c) => {
      const old = await settings(c);
      if (old.currency !== input.currency) {
        const n = await c.query("SELECT COUNT(*) AS total FROM products");
        if (n[0].total)
          fail(
            409,
            "Cambiar moneda con productos existentes requiere migración de precios",
          );
      }
      await c.query("UPDATE app_settings SET payload=? WHERE id=1", [
        JSON.stringify(input),
      ]);
      await audit(c, q.user!.id, "SETTINGS_UPDATED", "settings", 1);
    });
    r.json(input);
  });
  app.get("/api/v1/products", async (_q, r) => {
    const rows = await database().query(
      productSelect + " ORDER BY p.id DESC LIMIT 500",
    );
    r.json(rows.map(productDto));
  });
  app.post("/api/v1/products", admin, async (q, r) => {
    const p = productSchema.parse(q.body);
    const newId = await transaction(async (c) => {
      const result = await c.query(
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
      await audit(c, q.user!.id, "PRODUCT_CREATED", "product", result.insertId);
      return result.insertId;
    });
    r.status(201).json({ id: newId });
  });
  app.put("/api/v1/products/:id", admin, async (q, r) => {
    const productId = id(q.params.id);
    const p = productSchema.parse(q.body);
    await transaction(async (c) => {
      const rows = await c.query(
        "SELECT quantity_precision,unit FROM products WHERE id=? FOR UPDATE",
        [productId],
      );
      if (!rows.length) fail(404, "Producto no encontrado");
      if (
        rows[0].quantity_precision !== p.precision ||
        rows[0].unit !== p.unit
      ) {
        const used = await c.query(
          "SELECT id FROM stock_movements WHERE product_id=? LIMIT 1",
          [productId],
        );
        if (used.length)
          fail(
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
          productId,
        ],
      );
      await audit(c, q.user!.id, "PRODUCT_UPDATED", "product", productId);
    });
    r.status(204).end();
  });
  app.get("/api/v1/warehouses", async (_q, r) =>
    r.json(await database().query("SELECT * FROM warehouses ORDER BY id")),
  );
  app.post("/api/v1/warehouses", admin, async (q, r) => {
    const v = z
      .object({ name: text(100).min(2), webEnabled: z.boolean() })
      .parse(q.body);
    const newId = await transaction(async (c) => {
      const result = await c.query(
        "INSERT INTO warehouses(name,web_enabled) VALUES(?,?)",
        [v.name, v.webEnabled],
      );
      await audit(
        c,
        q.user!.id,
        "WAREHOUSE_CREATED",
        "warehouse",
        result.insertId,
      );
      return result.insertId;
    });
    r.status(201).json({ id: newId });
  });
  app.put("/api/v1/warehouses/:id", admin, async (q, r) => {
    const warehouseId = id(q.params.id);
    const v = z
      .object({
        name: text(100).min(2),
        webEnabled: z.boolean(),
        active: z.boolean(),
      })
      .parse(q.body);
    await transaction(async (c) => {
      const rows = await c.query(
        "SELECT id,active FROM warehouses WHERE id=? FOR UPDATE",
        [warehouseId],
      );
      if (!rows.length) fail(404, "Almacén no encontrado");
      if (rows[0].active && !v.active) {
        const active = await c.query(
          "SELECT id FROM warehouses WHERE active=TRUE FOR UPDATE",
        );
        if (active.length < 2)
          fail(409, "Conservar al menos un almacén activo");
      }
      await c.query(
        "UPDATE warehouses SET name=?,web_enabled=?,active=? WHERE id=?",
        [v.name, v.webEnabled, v.active, warehouseId],
      );
      await audit(
        c,
        q.user!.id,
        "WAREHOUSE_UPDATED",
        "warehouse",
        warehouseId,
        { active: v.active, webEnabled: v.webEnabled },
      );
    });
    r.status(204).end();
  });
  app.get("/api/v1/inventory", operator, async (_q, r) => {
    const balances = await database().query(
      "SELECT b.*,p.sku,p.name,p.unit,w.name AS warehouse,COALESCE((SELECT SUM(quantity_milli) FROM stock_reservations r WHERE r.product_id=b.product_id AND r.warehouse_id=b.warehouse_id AND r.status='ACTIVE' AND r.expires_at>UTC_TIMESTAMP()),0) AS reserved_milli FROM stock_balances b JOIN products p ON p.id=b.product_id JOIN warehouses w ON w.id=b.warehouse_id ORDER BY p.name,w.id",
    );
    const movements = await database().query(
      "SELECT m.*,p.name,p.sku,w.name AS warehouse FROM stock_movements m JOIN products p ON p.id=m.product_id JOIN warehouses w ON w.id=m.warehouse_id ORDER BY m.id DESC LIMIT 100",
    );
    r.json({ balances, movements });
  });
  app.post("/api/v1/inventory/movements", admin, async (q, r) => {
    const input = z
      .object({
        productId: z.number().int().positive(),
        warehouseId: z.number().int().positive(),
        quantity,
        kind: z.enum(["IN", "OUT", "TRANSFER"]),
        targetWarehouseId: z.number().int().positive().optional(),
        reason: text(500).min(3),
      })
      .parse(q.body);
    const key = uuidKey(q);
    const hash = hashToken(JSON.stringify(input));
    await transaction(async (c) => {
      await c.query(
        "INSERT IGNORE INTO checkout_requests(idempotency_key,request_hash) VALUES(?,?)",
        ["movement_" + key, hash],
      );
      const request = await c.query(
        "SELECT * FROM checkout_requests WHERE idempotency_key=? FOR UPDATE",
        ["movement_" + key],
      );
      if (request[0].request_hash !== hash)
        fail(409, "Clave reutilizada con datos distintos");
      const existing = await c.query(
        "SELECT id FROM stock_movements WHERE origin_key=?",
        ["manual:" + key],
      );
      if (existing.length) return;
      const rows = await c.query(
        "SELECT quantity_precision FROM products WHERE id=? AND active=TRUE",
        [input.productId],
      );
      if (!rows.length) fail(404, "Producto inactivo");
      const requiredWarehouses =
        input.kind === "TRANSFER"
          ? [input.warehouseId, input.targetWarehouseId!]
          : [input.warehouseId];
      const activeWarehouses = await c.query(
        `SELECT id FROM warehouses WHERE id IN (${requiredWarehouses
          .map(() => "?")
          .join(",")}) AND active=TRUE`,
        requiredWarehouses,
      );
      if (activeWarehouses.length !== requiredWarehouses.length)
        fail(409, "El almacén seleccionado está inactivo");
      const amount = toMilli(input.quantity);
      validatePrecision(amount, rows[0].quantity_precision);
      if (input.kind === "TRANSFER") {
        if (
          !input.targetWarehouseId ||
          input.targetWarehouseId === input.warehouseId
        )
          fail(400, "Selecciona otro almacén de destino");
        for (const w of [input.warehouseId, input.targetWarehouseId].sort(
          (a, b) => a - b,
        ))
          await lockBalance(c, input.productId, w);
      }
      await changeStock(
        c,
        input.productId,
        input.warehouseId,
        input.kind === "IN" ? amount : -amount,
        input.reason,
        "manual:" + key,
        q.user!.id,
      );
      if (input.kind === "TRANSFER")
        await changeStock(
          c,
          input.productId,
          input.targetWarehouseId!,
          amount,
          input.reason,
          "transfer:" + key,
          q.user!.id,
        );
    });
    r.status(204).end();
  });
  app.get("/api/v1/sales", operator, async (_q, r) =>
    r.json(
      await database().query(
        "SELECT id,customer_name,phone,email,notes,status,total_cents,payment_cents,currency,expires_at,created_at,JSON_UNQUOTE(JSON_EXTRACT(settings_snapshot,'$.salePrefix')) AS sale_prefix FROM sales_orders ORDER BY id DESC LIMIT 200",
      ),
    ),
  );
  app.get("/api/v1/sales/:id", operator, async (q, r) => {
    const orderId = id(q.params.id);
    const rows = await database().query(
      "SELECT id,customer_name,phone,email,notes,status,total_cents,payment_cents,currency,expires_at,created_at,JSON_UNQUOTE(JSON_EXTRACT(settings_snapshot,'$.salePrefix')) AS sale_prefix FROM sales_orders WHERE id=?",
      [orderId],
    );
    if (!rows.length) fail(404, "Pedido no encontrado");
    r.json({
      ...rows[0],
      lines: await database().query(
        "SELECT * FROM sales_lines WHERE order_id=?",
        [orderId],
      ),
      payments: await database().query(
        "SELECT id,amount_cents,reference,created_at FROM payments WHERE order_id=?",
        [orderId],
      ),
    });
  });
  app.post("/api/v1/sales/:id/status", operator, async (q, r) => {
    const orderId = id(q.params.id);
    const status = z
      .enum(["CONFIRMED", "READY", "DELIVERED", "CANCELLED"])
      .parse(q.body.status);
    await transaction(async (c) => {
      const rows = await c.query(
        "SELECT *,expires_at<=UTC_TIMESTAMP() AS expired FROM sales_orders WHERE id=? FOR UPDATE",
        [orderId],
      );
      if (!rows.length) fail(404, "Pedido no encontrado");
      const order = rows[0];
      if (order.status === status) return;
      if (["DELIVERED", "CANCELLED", "EXPIRED"].includes(order.status))
        fail(409, "El pedido ya está cerrado");
      if (status === "CANCELLED") {
        if (order.payment_cents)
          fail(
            409,
            "Pedido con pagos: registrar y verificar el reembolso antes de cancelar",
          );
        await c.query(
          "UPDATE stock_reservations SET status='RELEASED' WHERE order_id=? AND status='ACTIVE'",
          [orderId],
        );
      } else {
        if (order.expired)
          fail(
            409,
            "La reserva del pedido ha vencido; cancela el pedido y vuelve a solicitarlo",
          );
        if (
          (status === "CONFIRMED" && order.status !== "PENDING") ||
          (status === "READY" && order.status !== "CONFIRMED") ||
          (status === "DELIVERED" && order.status !== "READY")
        )
          fail(409, "Transición no permitida");
        if (status === "DELIVERED") {
          if (order.payment_cents !== order.total_cents)
            fail(409, "Registra el pago completo antes de entregar");
          await consumeReservations(c, { orderId }, q.user!.id);
        }
      }
      await c.query("UPDATE sales_orders SET status=? WHERE id=?", [
        status,
        orderId,
      ]);
      await audit(c, q.user!.id, "SALE_" + status, "sale", orderId);
    });
    r.status(204).end();
  });
  app.post("/api/v1/sales/:id/payments", operator, async (q, r) => {
    const orderId = id(q.params.id);
    const v = z
      .object({ amount: money, reference: text(200).min(3) })
      .parse(q.body);
    const amount = toCents(v.amount);
    if (!amount) fail(400, "El pago debe ser positivo");
    const key = uuidKey(q);
    await transaction(async (c) => {
      const orders = await c.query(
        "SELECT *,expires_at<=UTC_TIMESTAMP() AS expired FROM sales_orders WHERE id=? FOR UPDATE",
        [orderId],
      );
      if (!orders.length) fail(404, "Pedido no encontrado");
      const existing = await c.query(
        "SELECT order_id,amount_cents,reference FROM payments WHERE idempotency_key=?",
        [key],
      );
      if (existing.length) {
        if (
          existing[0].order_id !== orderId ||
          existing[0].amount_cents !== amount ||
          existing[0].reference !== v.reference
        )
          fail(409, "Clave reutilizada");
        return;
      }
      const o = orders[0];
      if (!["CONFIRMED", "READY"].includes(o.status) || o.expired)
        fail(
          409,
          "Solo se registra pago para un pedido confirmado con reserva vigente",
        );
      if (o.payment_cents + amount > o.total_cents)
        fail(400, "El pago supera el saldo");
      await c.query(
        "INSERT INTO payments(order_id,amount_cents,reference,idempotency_key,user_id) VALUES(?,?,?,?,?)",
        [orderId, amount, v.reference, key, q.user!.id],
      );
      await c.query(
        "UPDATE sales_orders SET payment_cents=payment_cents+? WHERE id=?",
        [amount, orderId],
      );
      // Un pago mantiene el compromiso de stock hasta entregar o reembolsar/cancelar.
      await c.query(
        "UPDATE sales_orders SET expires_at='9999-12-31 23:59:59' WHERE id=?",
        [orderId],
      );
      await c.query(
        "UPDATE stock_reservations SET expires_at='9999-12-31 23:59:59' WHERE order_id=? AND status='ACTIVE'",
        [orderId],
      );
      await audit(c, q.user!.id, "PAYMENT_REGISTERED", "sale", orderId, {
        amount,
      });
    });
    r.status(204).end();
  });
  app.get("/api/v1/services", async (_q, r) =>
    r.json(
      await database().query(
        "SELECT s.id,s.status,s.created_at,c.name AS customer,v.plate,JSON_UNQUOTE(JSON_EXTRACT(s.snapshot,'$.kind')) AS kind,JSON_UNQUOTE(JSON_EXTRACT(s.workshop_snapshot,'$.orderPrefix')) AS order_prefix FROM service_records s JOIN customers c ON c.id=s.customer_id JOIN vehicles v ON v.id=s.vehicle_id ORDER BY s.id DESC LIMIT 200",
      ),
    ),
  );
  app.post("/api/v1/services", operator, async (q, r) => {
    const v = serviceSchema.parse(q.body);
    if (v.inventory.some((x) => x.answer === "PENDIENTE"))
      fail(400, "Completa el inventario antes de confirmar recepción");
    const serviceId = await transaction(async (c) => {
      const profile = await settings(c);
      const submitted = v.inventory.map((x) => x.name);
      if (
        submitted.length !== profile.inventoryItems.length ||
        new Set(submitted).size !== submitted.length ||
        profile.inventoryItems.some((name: string) => !submitted.includes(name))
      )
        fail(
          400,
          "El inventario cambió. Actualiza el formulario antes de confirmar.",
        );
      const customer = await c.query(
        "INSERT INTO customers(name,document_number,phone,email) VALUES(?,?,?,?)",
        [v.customer, v.document, v.phone, v.email],
      );
      await c.query(
        "INSERT INTO vehicles(plate,brand,model,payload) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)",
        [v.plate.toUpperCase(), v.brand, v.model, JSON.stringify(v)],
      );
      const vehicle = await c.query("SELECT id FROM vehicles WHERE plate=?", [
        v.plate.toUpperCase(),
      ]);
      const s = await c.query(
        "INSERT INTO service_records(customer_id,vehicle_id,snapshot,workshop_snapshot,work_notes,verification,delivery_notes,created_by) VALUES(?,?,?,?, '', '', '',?)",
        [
          customer.insertId,
          vehicle[0].id,
          JSON.stringify({
            ...v,
            plate: v.plate.toUpperCase(),
            authorizationAt: new Date().toISOString(),
          }),
          JSON.stringify(await settings(c)),
          q.user!.id,
        ],
      );
      await audit(c, q.user!.id, "CHECKLIST_CREATED", "service", s.insertId);
      return s.insertId;
    });
    r.status(201).json({ id: serviceId });
  });
  app.get("/api/v1/services/:id", async (q, r) => {
    const serviceId = id(q.params.id);
    const rows = await database().query(
      "SELECT * FROM service_records WHERE id=?",
      [serviceId],
    );
    if (!rows.length) fail(404, "Expediente no encontrado");
    const materials = await database().query(
      "SELECT r.*,p.name,p.sku,p.unit FROM stock_reservations r JOIN products p ON p.id=r.product_id WHERE r.service_id=? ORDER BY r.id",
      [serviceId],
    );
    r.json({
      ...rows[0],
      snapshot: parseJson(rows[0].snapshot),
      workshop: parseJson(rows[0].workshop_snapshot),
      materials,
    });
  });
  app.put("/api/v1/services/:id", async (q, r) => {
    const serviceId = id(q.params.id);
    const v = z
      .object({
        status: z.string(),
        workNotes: text(10000),
        verification: text(5000),
        deliveryNotes: text(5000),
        deliveredTo: text(160),
      })
      .parse(q.body);
    await transaction(async (c) => {
      const rows = await c.query(
        "SELECT * FROM service_records WHERE id=? FOR UPDATE",
        [serviceId],
      );
      if (!rows.length) fail(404, "Expediente no encontrado");
      const old = rows[0];
      if (["DELIVERED", "CANCELLED"].includes(old.status))
        fail(409, "Expediente cerrado");
      if (
        v.status !== old.status &&
        !serviceTransitions[old.status]?.includes(v.status)
      )
        fail(409, "Transición no permitida");
      if (
        q.user!.role === "TECHNICIAN" &&
        ["DELIVERED", "CANCELLED"].includes(v.status)
      )
        fail(403, "Solo atención o administración cierra el servicio");
      if (v.status === "READY" && !v.verification.trim())
        fail(400, "Registra la verificación antes de marcar listo");
      if (v.status === "DELIVERED" && (!v.deliveredTo || !v.deliveryNotes))
        fail(400, "Registra persona de retiro y conformidad");
      if (["DELIVERED", "CANCELLED"].includes(v.status)) {
        const held = await c.query(
          "SELECT id FROM stock_reservations WHERE service_id=? AND status='ACTIVE'",
          [serviceId],
        );
        if (v.status === "DELIVERED" && held.length)
          fail(
            409,
            "Consume o libera todos los materiales reservados antes de entregar",
          );
        if (v.status === "CANCELLED")
          await c.query(
            "UPDATE stock_reservations SET status='RELEASED' WHERE service_id=? AND status='ACTIVE'",
            [serviceId],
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
          serviceId,
        ],
      );
      await audit(c, q.user!.id, "SERVICE_UPDATED", "service", serviceId, {
        from: old.status,
        to: v.status,
      });
    });
    r.status(204).end();
  });
  app.post("/api/v1/services/:id/materials", operator, async (q, r) => {
    const serviceId = id(q.params.id);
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
    const materialKey = v.action === "RESERVE" ? uuidKey(q) : null;
    await transaction(async (c) => {
      const s = await c.query(
        "SELECT status FROM service_records WHERE id=? FOR UPDATE",
        [serviceId],
      );
      if (!s.length || ["DELIVERED", "CANCELLED"].includes(s[0].status))
        fail(409, "El servicio no está abierto");
      if (v.action === "RESERVE") {
        const requestHash = hashToken(JSON.stringify({ serviceId, ...v }));
        const previous = await c.query(
          "SELECT request_hash FROM operation_requests WHERE request_key=?",
          ["material:" + materialKey],
        );
        if (previous.length) {
          if (previous[0].request_hash !== requestHash)
            fail(409, "Clave reutilizada con otros datos");
          return;
        }
        await c.query(
          "INSERT INTO operation_requests(request_key,request_hash) VALUES(?,?)",
          ["material:" + materialKey, requestHash],
        );
        const rows = await c.query(
          "SELECT quantity_precision FROM products WHERE id=? AND active=TRUE",
          [v.productId!],
        );
        if (!rows.length) fail(400, "Producto inactivo");
        const amount = toMilli(v.quantity!);
        validatePrecision(amount, rows[0].quantity_precision);
        await reserve(
          c,
          v.productId!,
          amount,
          { serviceId },
          new Date(Date.now() + config.serviceReservationHours * 3600000),
        );
      } else if (v.action === "CONSUME") {
        const consumed = await consumeReservations(
          c,
          { serviceId },
          q.user!.id,
        );
        if (!consumed)
          fail(
            409,
            "No hay materiales reservados activos para consumir.",
            "NO_ACTIVE_RESERVATIONS",
          );
      } else
        await c.query(
          "UPDATE stock_reservations SET status='RELEASED' WHERE service_id=? AND status='ACTIVE'",
          [serviceId],
        );
      await audit(c, q.user!.id, "MATERIALS_" + v.action, "service", serviceId);
    });
    r.status(204).end();
  });
  app.get("/api/v1/users", admin, async (_q, r) =>
    r.json(
      await database().query(
        "SELECT id,name,email,role,active FROM users ORDER BY id",
      ),
    ),
  );
  app.post("/api/v1/users", admin, async (q, r) => {
    const v = z
      .object({
        name: text(160).min(2),
        email: z.string().email().max(150),
        role: z.enum(["ADMIN", "ADVISOR", "TECHNICIAN"]),
        password: z.string().min(12).max(128),
      })
      .parse(q.body);
    const pw = await hashPassword(v.password);
    await transaction(async (c) => {
      const result = await c.query(
        "INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)",
        [v.name, v.email.toLowerCase(), pw, v.role],
      );
      await audit(c, q.user!.id, "USER_CREATED", "user", result.insertId);
    });
    r.status(201).json({ ok: true });
  });
  app.get("/api/v1/audit", admin, async (_q, r) =>
    r.json(
      await database().query(
        "SELECT a.*,u.name AS user_name FROM audit_events a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 200",
      ),
    ),
  );
  app.use("/api", (_q, r) =>
    r.status(404).json({ error: "Ruta API no encontrada" }),
  );
  const dist = fileURLToPath(new URL("../../client/dist/", import.meta.url));
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^(?!\/api(?:\/|$)).*/, (_q, r) => r.sendFile(dist + "index.html"));
  }
  app.use(
    (
      error: any,
      _q: express.Request,
      r: express.Response,
      _next: express.NextFunction,
    ) => {
      const status =
        error instanceof ZodError
          ? 400
          : error.status ||
            (error.code === "ER_DUP_ENTRY" && 409) ||
            (error.type === "entity.too.large" && 413) ||
            503;
      const message =
        error instanceof ZodError
          ? error.issues
              .map((x) => x.path.join(".") + ": " + x.message)
              .join("; ")
          : error.status
            ? error.message
            : error.code === "ER_DUP_ENTRY"
              ? "Ya existe un registro con ese identificador"
              : "No se pudo completar la operación. Verifica el servicio y la base de datos.";
      r.status(status).json({
        error: message,
        code: error.status ? error.code || "REQUEST_ERROR" : "SERVICE_ERROR",
      });
    },
  );
  return app;
}
