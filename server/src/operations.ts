import { Router } from "express";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import { resolve, join, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { text, money, quantity, toCents, toMilli } from "@taller/shared";
import { baseDatos, transaccion, auditoria, parsearJson } from "./db.js";
import {
  permitir,
  identificador,
  fallar,
  hashToken,
  hashContrasena,
  verificarContrasena,
  limitarIntentos,
} from "./security.js";
import { cambiarStock } from "./inventory.js";
const soloAdmin = permitir("ADMIN"),
  adminOAsesor = permitir("ADMIN", "ADVISOR");
const claveSolicitud = (q: any) =>
  z.string().uuid().parse(q.get("Idempotency-Key"));
export function raizAlmacenamiento() {
  if (process.env.NODE_ENV === "production" && !process.env.UPLOAD_DIR)
    fallar(
      503,
      "Configura UPLOAD_DIR fuera del despliegue antes de subir archivos",
    );
  if (
    process.env.NODE_ENV === "production" &&
    !isAbsolute(process.env.UPLOAD_DIR!)
  )
    fallar(503, "UPLOAD_DIR debe ser una ruta absoluta persistente");
  return resolve(
    process.env.UPLOAD_DIR ||
      fileURLToPath(new URL("../../data/uploads/", import.meta.url)),
  );
}
export async function leerAdjunto(idAdjunto: number, soloPublicos: boolean) {
  const filas = await baseDatos().query(
    "SELECT * FROM attachments WHERE id=?" +
      (soloPublicos ? " AND is_public=TRUE" : ""),
    [idAdjunto],
  );
  if (!filas.length) fallar(404, "Archivo no encontrado");
  const archivo = filas[0];
  const buffer = await readFile(join(raizAlmacenamiento(), archivo.object_key));
  return { buffer, mime: archivo.mime };
}
export const operaciones = Router();
operaciones.get("/customers", adminOAsesor, async (_q, r) =>
  r.json(
    await baseDatos().query(
      "SELECT id,name,document_number,phone,email FROM customers ORDER BY id DESC LIMIT 500",
    ),
  ),
);
operaciones.put("/customers/:id", adminOAsesor, async (q, r) => {
  const idCliente = identificador(q.params.id);
  const v = z
    .object({
      name: text(160).min(2),
      document: text(40),
      phone: text(40),
      email: text(150),
    })
    .parse(q.body);
  await transaccion(async (c) => {
    const filas = await c.query(
      "SELECT id FROM customers WHERE id=? FOR UPDATE",
      [idCliente],
    );
    if (!filas.length) fallar(404, "Cliente inexistente");
    await c.query(
      "UPDATE customers SET name=?,document_number=?,phone=?,email=? WHERE id=?",
      [v.name, v.document, v.phone, v.email, idCliente],
    );
    await auditoria(c, q.user!.id, "CUSTOMER_UPDATED", "customer", idCliente);
  });
  r.status(204).end();
});
operaciones.get("/vehicles", adminOAsesor, async (_q, r) => {
  const filas = await baseDatos().query(
    "SELECT id,plate,brand,model,payload FROM vehicles ORDER BY id DESC LIMIT 500",
  );
  r.json(
    filas.map((v: any) => {
      const p = parsearJson(v.payload);
      return {
        id: v.id,
        plate: v.plate,
        brand: v.brand,
        model: v.model,
        year: p.year || "",
        color: p.color || "",
        engine: p.engine || "",
        vin: p.vin || "",
      };
    }),
  );
});
operaciones.put("/vehicles/:id", adminOAsesor, async (q, r) => {
  const idVehiculo = identificador(q.params.id);
  const v = z
    .object({
      plate: text(20).min(3),
      brand: text(80),
      model: text(100),
      year: text(4),
      color: text(60),
      engine: text(100),
      vin: text(40),
    })
    .parse(q.body);
  await transaccion(async (c) => {
    const filas = await c.query(
      "SELECT id FROM vehicles WHERE id=? FOR UPDATE",
      [idVehiculo],
    );
    if (!filas.length) fallar(404, "Vehículo inexistente");
    await c.query(
      "UPDATE vehicles SET plate=?,brand=?,model=?,payload=? WHERE id=?",
      [v.plate.toUpperCase(), v.brand, v.model, JSON.stringify(v), idVehiculo],
    );
    await auditoria(c, q.user!.id, "VEHICLE_UPDATED", "vehicle", idVehiculo);
  });
  r.status(204).end();
});
operaciones.post("/auth/password", async (q, r) => {
  await limitarIntentos("password:" + q.user!.id, 10);
  const v = z
    .object({
      currentPassword: z.string().max(128),
      newPassword: z.string().min(12).max(128),
    })
    .parse(q.body);
  const filas = await baseDatos().query(
    "SELECT password_hash FROM users WHERE id=?",
    [q.user!.id],
  );
  if (!(await verificarContrasena(v.currentPassword, filas[0].password_hash)))
    fallar(400, "La contraseña actual es incorrecta");
  const codificado = await hashContrasena(v.newPassword);
  await transaccion(async (c) => {
    await c.query("UPDATE users SET password_hash=? WHERE id=?", [
      codificado,
      q.user!.id,
    ]);
    await c.query("DELETE FROM sessions WHERE user_id=?", [q.user!.id]);
    await auditoria(c, q.user!.id, "PASSWORD_CHANGED", "user", q.user!.id);
  });
  r.status(204).end();
});
operaciones.get("/attachments", async (q, r) => {
  const idServicio = identificador(q.query.serviceId);
  r.json(
    await baseDatos().query(
      "SELECT id,original_name,mime,byte_size,created_at FROM attachments WHERE service_id=? AND is_public=FALSE ORDER BY id",
      [idServicio],
    ),
  );
});
operaciones.get("/attachments/:id", async (q, r) => {
  const archivo = await leerAdjunto(identificador(q.params.id), false);
  r.setHeader("Content-Type", archivo.mime);
  r.setHeader("Cache-Control", "private, no-store");
  r.send(archivo.buffer);
});
operaciones.post("/attachments", async (q, r) => {
  const v = z
    .object({
      name: text(180).min(1),
      content: z.string().max(7000000),
      public: z.boolean(),
      serviceId: z.number().int().positive().optional(),
    })
    .parse(q.body);
  if (v.public && q.user!.role !== "ADMIN")
    fallar(403, "Solo administración publica imágenes");
  if (!v.public && !v.serviceId)
    fallar(400, "Asociar la evidencia a un expediente");
  const buffer = Buffer.from(v.content, "base64");
  if (buffer.length < 8 || buffer.length > 5 * 1024 * 1024)
    fallar(400, "Imagen de hasta 5 MB");
  const png = buffer
    .subarray(0, 8)
    .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpg = buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255;
  if (!png && !jpg) fallar(400, "Solo PNG o JPEG con firma válida");
  const clave = randomUUID() + (png ? ".png" : ".jpg");
  const raiz = raizAlmacenamiento();
  await mkdir(raiz, { recursive: true, mode: 0o700 });
  await writeFile(join(raiz, clave), buffer, { flag: "wx", mode: 0o600 });
  try {
    const idAdjunto = await transaccion(async (c) => {
      if (v.serviceId) {
        const s = await c.query("SELECT id FROM service_records WHERE id=?", [
          v.serviceId,
        ]);
        if (!s.length) fallar(404, "Expediente no encontrado");
      }
      const resultado = await c.query(
        "INSERT INTO attachments(service_id,original_name,object_key,mime,byte_size,sha256,is_public,created_by) VALUES(?,?,?,?,?,?,?,?)",
        [
          v.serviceId ?? null,
          v.name,
          clave,
          png ? "image/png" : "image/jpeg",
          buffer.length,
          createHash("sha256").update(buffer).digest("hex"),
          v.public,
          q.user!.id,
        ],
      );
      await auditoria(
        c,
        q.user!.id,
        "ATTACHMENT_CREATED",
        "attachment",
        resultado.insertId,
        { public: v.public, serviceId: v.serviceId },
      );
      return resultado.insertId;
    });
    r.status(201).json({
      id: idAdjunto,
      url: "/api/v1/" + (v.public ? "media/" : "attachments/") + idAdjunto,
    });
  } catch (e) {
    await unlink(join(raiz, clave)).catch(() => {});
    throw e;
  }
});
operaciones.get("/services/:id/certificates", async (q, r) => {
  const filas = await baseDatos().query(
    "SELECT * FROM certificates WHERE service_id=? ORDER BY id DESC",
    [identificador(q.params.id)],
  );
  r.json(filas.map((x: any) => ({ ...x, snapshot: parsearJson(x.snapshot) })));
});
operaciones.post("/services/:id/certificates", adminOAsesor, async (q, r) => {
  const idServicio = identificador(q.params.id);
  const v = z
    .object({
      systems: z
        .array(
          z.object({
            name: text(100).min(1),
            result: z.enum(["OK", "OBSERVADO", "NO_INSPECCIONADO"]),
            observation: text(500),
          }),
        )
        .min(1)
        .max(30),
      conclusion: text(2000).min(5),
      conditions: text(2000),
      responsible: text(160).min(2),
    })
    .parse(q.body);
  const idCertificado = await transaccion(async (c) => {
    const filas = await c.query(
      "SELECT * FROM service_records WHERE id=? FOR UPDATE",
      [idServicio],
    );
    if (!filas.length) fallar(404, "Servicio no encontrado");
    const s = filas[0];
    if (!["READY", "DELIVERED"].includes(s.status) || !s.verification)
      fallar(409, "Completa y verifica el servicio antes de certificar");
    if (v.systems.some((x) => x.result !== "OK"))
      fallar(
        400,
        "Un certificado de operatividad requiere sistemas inspeccionados conformes; registrar pendientes en el expediente",
      );
    const resultado = await c.query(
      "INSERT INTO certificates(service_id,snapshot,created_by) VALUES(?,?,?)",
      [
        idServicio,
        JSON.stringify({
          ...v,
          vehicle: parsearJson(s.snapshot),
          workshop: parsearJson(s.workshop_snapshot),
          verification: s.verification,
          issuedAt: new Date().toISOString(),
        }),
        q.user!.id,
      ],
    );
    await auditoria(
      c,
      q.user!.id,
      "CERTIFICATE_ISSUED",
      "certificate",
      resultado.insertId,
    );
    return resultado.insertId;
  });
  r.status(201).json({ id: idCertificado });
});
operaciones.post("/sales/:id/refunds", soloAdmin, async (q, r) => {
  const idPedido = identificador(q.params.id);
  const v = z
    .object({ amount: money, reference: text(200).min(3) })
    .parse(q.body);
  const importe = toCents(v.amount);
  if (!importe) fallar(400, "Reembolso positivo requerido");
  const clave = claveSolicitud(q);
  await transaccion(async (c) => {
    const filas = await c.query(
      "SELECT * FROM sales_orders WHERE id=? FOR UPDATE",
      [idPedido],
    );
    if (!filas.length) fallar(404, "Pedido inexistente");
    const anterior = await c.query(
      "SELECT * FROM refunds WHERE idempotency_key=?",
      [clave],
    );
    if (anterior.length) {
      if (
        anterior[0].order_id !== idPedido ||
        anterior[0].amount_cents !== importe ||
        anterior[0].reference !== v.reference
      )
        fallar(409, "Clave reutilizada");
      return;
    }
    if (filas[0].payment_cents < importe)
      fallar(400, "El reembolso supera el pago neto registrado");
    await c.query(
      "INSERT INTO refunds(order_id,amount_cents,reference,idempotency_key,created_by) VALUES(?,?,?,?,?)",
      [idPedido, importe, v.reference, clave, q.user!.id],
    );
    await c.query(
      "UPDATE sales_orders SET payment_cents=payment_cents-? WHERE id=?",
      [importe, idPedido],
    );
    await auditoria(c, q.user!.id, "REFUND_RECORDED", "sale", idPedido, {
      amount: importe,
      reference: v.reference,
    });
  });
  r.status(204).end();
});
operaciones.post("/sales/:id/returns", adminOAsesor, async (q, r) => {
  const idPedido = identificador(q.params.id);
  const v = z
    .object({
      lineId: z.number().int().positive(),
      warehouseId: z.number().int().positive(),
      quantity,
      restock: z.boolean(),
      reason: text(500).min(5),
    })
    .parse(q.body);
  const clave = claveSolicitud(q);
  const importe = toMilli(v.quantity);
  await transaccion(async (c) => {
    const pedidos = await c.query(
      "SELECT status FROM sales_orders WHERE id=? FOR UPDATE",
      [idPedido],
    );
    if (!pedidos.length || pedidos[0].status !== "DELIVERED")
      fallar(409, "Solo devoluciones de pedidos entregados");
    const anterior = await c.query(
      "SELECT * FROM sales_returns WHERE idempotency_key=?",
      [clave],
    );
    if (anterior.length) {
      if (
        anterior[0].order_id !== idPedido ||
        anterior[0].line_id !== v.lineId ||
        anterior[0].quantity_milli !== importe ||
        anterior[0].warehouse_id !== v.warehouseId ||
        Boolean(anterior[0].restock) !== v.restock ||
        anterior[0].reason !== v.reason
      )
        fallar(409, "Clave reutilizada");
      return;
    }
    const lineas = await c.query(
      "SELECT * FROM sales_lines WHERE order_id=? AND id=?",
      [idPedido, v.lineId],
    );
    if (!lineas.length) fallar(404, "Línea inexistente");
    const devuelto = await c.query(
      "SELECT COALESCE(SUM(quantity_milli),0) AS amount FROM sales_returns WHERE line_id=?",
      [v.lineId],
    );
    const instalado = await c.query(
      "SELECT COALESCE(SUM(quantity_milli),0) AS amount FROM service_sold_materials WHERE sales_line_id=?",
      [v.lineId],
    );
    if (
      importe + Number(devuelto[0].amount) + Number(instalado[0].amount) >
      lineas[0].quantity_milli
    )
      fallar(
        400,
        "La cantidad supera lo vendido libre de instalaciones y devoluciones previas",
      );
    const resultado = await c.query(
      "INSERT INTO sales_returns(order_id,line_id,warehouse_id,quantity_milli,restock,reason,idempotency_key,created_by) VALUES(?,?,?,?,?,?,?,?)",
      [
        idPedido,
        v.lineId,
        v.warehouseId,
        importe,
        v.restock,
        v.reason,
        clave,
        q.user!.id,
      ],
    );
    if (v.restock)
      await cambiarStock(
        c,
        lineas[0].product_id,
        v.warehouseId,
        importe,
        "Devolución inspeccionada: " + v.reason,
        "return:" + resultado.insertId,
        q.user!.id,
      );
    await auditoria(c, q.user!.id, "SALE_RETURNED", "sale", idPedido, {
      lineId: v.lineId,
      quantityMilli: importe,
      restock: v.restock,
    });
  });
  r.status(204).end();
});
operaciones.post("/services/:id/sold-materials", adminOAsesor, async (q, r) => {
  const idServicio = identificador(q.params.id);
  const v = z
    .object({ salesLineId: z.number().int().positive(), quantity })
    .parse(q.body);
  const importe = toMilli(v.quantity);
  await transaccion(async (c) => {
    const s = await c.query(
      "SELECT status FROM service_records WHERE id=? FOR UPDATE",
      [idServicio],
    );
    if (!s.length || ["DELIVERED", "CANCELLED"].includes(s[0].status))
      fallar(409, "Servicio no abierto");
    const lineas = await c.query(
      "SELECT l.*,o.status FROM sales_lines l JOIN sales_orders o ON o.id=l.order_id WHERE l.id=? FOR UPDATE",
      [v.salesLineId],
    );
    if (!lineas.length || lineas[0].status !== "DELIVERED")
      fallar(400, "La pieza debe pertenecer a una venta entregada");
    const yaVinculada = await c.query(
      "SELECT * FROM service_sold_materials WHERE service_id=? AND sales_line_id=?",
      [idServicio, v.salesLineId],
    );
    if (yaVinculada.length) {
      if (yaVinculada[0].quantity_milli !== importe)
        fallar(409, "Esta pieza ya fue vinculada con otra cantidad");
      return;
    }
    const usado = await c.query(
      "SELECT COALESCE(SUM(quantity_milli),0) AS amount FROM service_sold_materials WHERE sales_line_id=?",
      [v.salesLineId],
    );
    const devoluciones = await c.query(
      "SELECT COALESCE(SUM(quantity_milli),0) AS amount FROM sales_returns WHERE line_id=?",
      [v.salesLineId],
    );
    if (
      importe + Number(usado[0].amount) + Number(devoluciones[0].amount) >
      lineas[0].quantity_milli
    )
      fallar(400, "La cantidad ya está instalada o devuelta");
    await c.query(
      "INSERT INTO service_sold_materials(service_id,sales_line_id,quantity_milli,created_by) VALUES(?,?,?,?)",
      [idServicio, v.salesLineId, importe, q.user!.id],
    );
    await auditoria(
      c,
      q.user!.id,
      "SOLD_MATERIAL_LINKED",
      "service",
      idServicio,
      {
        salesLineId: v.salesLineId,
        quantityMilli: importe,
      },
    );
  });
  r.status(204).end();
});
operaciones.get("/services/:id/sold-materials", async (q, r) =>
  r.json(
    await baseDatos().query(
      "SELECT m.*,l.name,l.sku,l.unit,l.order_id,JSON_UNQUOTE(JSON_EXTRACT(o.settings_snapshot,'$.salePrefix')) AS sale_prefix FROM service_sold_materials m JOIN sales_lines l ON l.id=m.sales_line_id JOIN sales_orders o ON o.id=l.order_id WHERE m.service_id=?",
      [identificador(q.params.id)],
    ),
  ),
);
operaciones.get("/sales/:id/returns", adminOAsesor, async (q, r) =>
  r.json({
    returns: await baseDatos().query(
      "SELECT r.*,l.name FROM sales_returns r JOIN sales_lines l ON l.id=r.line_id WHERE r.order_id=? ORDER BY r.id",
      [identificador(q.params.id)],
    ),
    refunds: await baseDatos().query(
      "SELECT id,amount_cents,reference,created_at FROM refunds WHERE order_id=?",
      [identificador(q.params.id)],
    ),
  }),
);
operaciones.post("/users/:id/active", soloAdmin, async (q, r) => {
  const objetivo = identificador(q.params.id);
  const activo = z.boolean().parse(q.body.active);
  if (objetivo === q.user!.id)
    fallar(400, "No puedes desactivar tu propia sesión");
  await transaccion(async (c) => {
    const usuarios = await c.query(
      "SELECT id,role FROM users WHERE role='ADMIN' AND active=TRUE FOR UPDATE",
    );
    const filas = await c.query("SELECT role FROM users WHERE id=?", [
      objetivo,
    ]);
    if (!filas.length) fallar(404, "Usuario no encontrado");
    if (!activo && filas[0].role === "ADMIN" && usuarios.length < 2)
      fallar(409, "Conservar un administrador activo");
    await c.query("UPDATE users SET active=? WHERE id=?", [activo, objetivo]);
    if (!activo)
      await c.query("DELETE FROM sessions WHERE user_id=?", [objetivo]);
    await auditoria(c, q.user!.id, "USER_ACTIVE_CHANGED", "user", objetivo, {
      active: activo,
    });
  });
  r.status(204).end();
});
