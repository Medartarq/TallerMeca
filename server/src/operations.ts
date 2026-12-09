import { Router } from "express";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import { resolve, join, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { text, money, quantity, toCents, toMilli } from "@taller/shared";
import { database, transaction, audit, parseJson } from "./db.js";
import {
  allow,
  id,
  fail,
  hashToken,
  hashPassword,
  verifyPassword,
  rateLimit,
} from "./security.js";
import { changeStock } from "./inventory.js";
const admin = allow("ADMIN"),
  operator = allow("ADMIN", "ADVISOR");
const requestKey = (q: any) =>
  z.string().uuid().parse(q.get("Idempotency-Key"));
export function storageRoot() {
  if (process.env.NODE_ENV === "production" && !process.env.UPLOAD_DIR)
    fail(
      503,
      "Configura UPLOAD_DIR fuera del despliegue antes de subir archivos",
    );
  if (
    process.env.NODE_ENV === "production" &&
    !isAbsolute(process.env.UPLOAD_DIR!)
  )
    fail(503, "UPLOAD_DIR debe ser una ruta absoluta persistente");
  return resolve(
    process.env.UPLOAD_DIR ||
      fileURLToPath(new URL("../../data/uploads/", import.meta.url)),
  );
}
export async function readAttachment(
  attachmentId: number,
  publicOnly: boolean,
) {
  const rows = await database().query(
    "SELECT * FROM attachments WHERE id=?" +
      (publicOnly ? " AND is_public=TRUE" : ""),
    [attachmentId],
  );
  if (!rows.length) fail(404, "Archivo no encontrado");
  const file = rows[0];
  const buffer = await readFile(join(storageRoot(), file.object_key));
  return { buffer, mime: file.mime };
}
export const operations = Router();
operations.get("/customers", operator, async (_q, r) =>
  r.json(
    await database().query(
      "SELECT id,name,document_number,phone,email FROM customers ORDER BY id DESC LIMIT 500",
    ),
  ),
);
operations.put("/customers/:id", operator, async (q, r) => {
  const customerId = id(q.params.id);
  const v = z
    .object({
      name: text(160).min(2),
      document: text(40),
      phone: text(40),
      email: text(150),
    })
    .parse(q.body);
  await transaction(async (c) => {
    const rows = await c.query(
      "SELECT id FROM customers WHERE id=? FOR UPDATE",
      [customerId],
    );
    if (!rows.length) fail(404, "Cliente inexistente");
    await c.query(
      "UPDATE customers SET name=?,document_number=?,phone=?,email=? WHERE id=?",
      [v.name, v.document, v.phone, v.email, customerId],
    );
    await audit(c, q.user!.id, "CUSTOMER_UPDATED", "customer", customerId);
  });
  r.status(204).end();
});
operations.get("/vehicles", operator, async (_q, r) => {
  const rows = await database().query(
    "SELECT id,plate,brand,model,payload FROM vehicles ORDER BY id DESC LIMIT 500",
  );
  r.json(
    rows.map((v: any) => {
      const p = parseJson(v.payload);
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
operations.put("/vehicles/:id", operator, async (q, r) => {
  const vehicleId = id(q.params.id);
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
  await transaction(async (c) => {
    const rows = await c.query(
      "SELECT id FROM vehicles WHERE id=? FOR UPDATE",
      [vehicleId],
    );
    if (!rows.length) fail(404, "Vehículo inexistente");
    await c.query(
      "UPDATE vehicles SET plate=?,brand=?,model=?,payload=? WHERE id=?",
      [v.plate.toUpperCase(), v.brand, v.model, JSON.stringify(v), vehicleId],
    );
    await audit(c, q.user!.id, "VEHICLE_UPDATED", "vehicle", vehicleId);
  });
  r.status(204).end();
});
operations.post("/auth/password", async (q, r) => {
  await rateLimit("password:" + q.user!.id, 10);
  const v = z
    .object({
      currentPassword: z.string().max(128),
      newPassword: z.string().min(12).max(128),
    })
    .parse(q.body);
  const rows = await database().query(
    "SELECT password_hash FROM users WHERE id=?",
    [q.user!.id],
  );
  if (!(await verifyPassword(v.currentPassword, rows[0].password_hash)))
    fail(400, "La contraseña actual es incorrecta");
  const encoded = await hashPassword(v.newPassword);
  await transaction(async (c) => {
    await c.query("UPDATE users SET password_hash=? WHERE id=?", [
      encoded,
      q.user!.id,
    ]);
    await c.query("DELETE FROM sessions WHERE user_id=?", [q.user!.id]);
    await audit(c, q.user!.id, "PASSWORD_CHANGED", "user", q.user!.id);
  });
  r.status(204).end();
});
operations.get("/attachments", async (q, r) => {
  const serviceId = id(q.query.serviceId);
  r.json(
    await database().query(
      "SELECT id,original_name,mime,byte_size,created_at FROM attachments WHERE service_id=? AND is_public=FALSE ORDER BY id",
      [serviceId],
    ),
  );
});
operations.get("/attachments/:id", async (q, r) => {
  const file = await readAttachment(id(q.params.id), false);
  r.setHeader("Content-Type", file.mime);
  r.setHeader("Cache-Control", "private, no-store");
  r.send(file.buffer);
});
operations.post("/attachments", async (q, r) => {
  const v = z
    .object({
      name: text(180).min(1),
      content: z.string().max(7000000),
      public: z.boolean(),
      serviceId: z.number().int().positive().optional(),
    })
    .parse(q.body);
  if (v.public && q.user!.role !== "ADMIN")
    fail(403, "Solo administración publica imágenes");
  if (!v.public && !v.serviceId)
    fail(400, "Asociar la evidencia a un expediente");
  const buffer = Buffer.from(v.content, "base64");
  if (buffer.length < 8 || buffer.length > 5 * 1024 * 1024)
    fail(400, "Imagen de hasta 5 MB");
  const png = buffer
    .subarray(0, 8)
    .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpg = buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255;
  if (!png && !jpg) fail(400, "Solo PNG o JPEG con firma válida");
  const key = randomUUID() + (png ? ".png" : ".jpg");
  const root = storageRoot();
  await mkdir(root, { recursive: true, mode: 0o700 });
  await writeFile(join(root, key), buffer, { flag: "wx", mode: 0o600 });
  try {
    const attachmentId = await transaction(async (c) => {
      if (v.serviceId) {
        const s = await c.query("SELECT id FROM service_records WHERE id=?", [
          v.serviceId,
        ]);
        if (!s.length) fail(404, "Expediente no encontrado");
      }
      const result = await c.query(
        "INSERT INTO attachments(service_id,original_name,object_key,mime,byte_size,sha256,is_public,created_by) VALUES(?,?,?,?,?,?,?,?)",
        [
          v.serviceId ?? null,
          v.name,
          key,
          png ? "image/png" : "image/jpeg",
          buffer.length,
          createHash("sha256").update(buffer).digest("hex"),
          v.public,
          q.user!.id,
        ],
      );
      await audit(
        c,
        q.user!.id,
        "ATTACHMENT_CREATED",
        "attachment",
        result.insertId,
        { public: v.public, serviceId: v.serviceId },
      );
      return result.insertId;
    });
    r.status(201).json({
      id: attachmentId,
      url: "/api/v1/" + (v.public ? "media/" : "attachments/") + attachmentId,
    });
  } catch (e) {
    await unlink(join(root, key)).catch(() => {});
    throw e;
  }
});
operations.get("/services/:id/certificates", async (q, r) => {
  const rows = await database().query(
    "SELECT * FROM certificates WHERE service_id=? ORDER BY id DESC",
    [id(q.params.id)],
  );
  r.json(rows.map((x: any) => ({ ...x, snapshot: parseJson(x.snapshot) })));
});
operations.post("/services/:id/certificates", operator, async (q, r) => {
  const serviceId = id(q.params.id);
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
  const certificateId = await transaction(async (c) => {
    const rows = await c.query(
      "SELECT * FROM service_records WHERE id=? FOR UPDATE",
      [serviceId],
    );
    if (!rows.length) fail(404, "Servicio no encontrado");
    const s = rows[0];
    if (!["READY", "DELIVERED"].includes(s.status) || !s.verification)
      fail(409, "Completa y verifica el servicio antes de certificar");
    if (v.systems.some((x) => x.result !== "OK"))
      fail(
        400,
        "Un certificado de operatividad requiere sistemas inspeccionados conformes; registrar pendientes en el expediente",
      );
    const result = await c.query(
      "INSERT INTO certificates(service_id,snapshot,created_by) VALUES(?,?,?)",
      [
        serviceId,
        JSON.stringify({
          ...v,
          vehicle: parseJson(s.snapshot),
          workshop: parseJson(s.workshop_snapshot),
          verification: s.verification,
          issuedAt: new Date().toISOString(),
        }),
        q.user!.id,
      ],
    );
    await audit(
      c,
      q.user!.id,
      "CERTIFICATE_ISSUED",
      "certificate",
      result.insertId,
    );
    return result.insertId;
  });
  r.status(201).json({ id: certificateId });
});
operations.post("/sales/:id/refunds", admin, async (q, r) => {
  const orderId = id(q.params.id);
  const v = z
    .object({ amount: money, reference: text(200).min(3) })
    .parse(q.body);
  const amount = toCents(v.amount);
  if (!amount) fail(400, "Reembolso positivo requerido");
  const key = requestKey(q);
  await transaction(async (c) => {
    const rows = await c.query(
      "SELECT * FROM sales_orders WHERE id=? FOR UPDATE",
      [orderId],
    );
    if (!rows.length) fail(404, "Pedido inexistente");
    const old = await c.query("SELECT * FROM refunds WHERE idempotency_key=?", [
      key,
    ]);
    if (old.length) {
      if (
        old[0].order_id !== orderId ||
        old[0].amount_cents !== amount ||
        old[0].reference !== v.reference
      )
        fail(409, "Clave reutilizada");
      return;
    }
    if (rows[0].payment_cents < amount)
      fail(400, "El reembolso supera el pago neto registrado");
    await c.query(
      "INSERT INTO refunds(order_id,amount_cents,reference,idempotency_key,created_by) VALUES(?,?,?,?,?)",
      [orderId, amount, v.reference, key, q.user!.id],
    );
    await c.query(
      "UPDATE sales_orders SET payment_cents=payment_cents-? WHERE id=?",
      [amount, orderId],
    );
    await audit(c, q.user!.id, "REFUND_RECORDED", "sale", orderId, {
      amount,
      reference: v.reference,
    });
  });
  r.status(204).end();
});
operations.post("/sales/:id/returns", operator, async (q, r) => {
  const orderId = id(q.params.id);
  const v = z
    .object({
      lineId: z.number().int().positive(),
      warehouseId: z.number().int().positive(),
      quantity,
      restock: z.boolean(),
      reason: text(500).min(5),
    })
    .parse(q.body);
  const key = requestKey(q);
  const amount = toMilli(v.quantity);
  await transaction(async (c) => {
    const orders = await c.query(
      "SELECT status FROM sales_orders WHERE id=? FOR UPDATE",
      [orderId],
    );
    if (!orders.length || orders[0].status !== "DELIVERED")
      fail(409, "Solo devoluciones de pedidos entregados");
    const old = await c.query(
      "SELECT * FROM sales_returns WHERE idempotency_key=?",
      [key],
    );
    if (old.length) {
      if (
        old[0].order_id !== orderId ||
        old[0].line_id !== v.lineId ||
        old[0].quantity_milli !== amount ||
        old[0].warehouse_id !== v.warehouseId ||
        Boolean(old[0].restock) !== v.restock ||
        old[0].reason !== v.reason
      )
        fail(409, "Clave reutilizada");
      return;
    }
    const lines = await c.query(
      "SELECT * FROM sales_lines WHERE order_id=? AND id=?",
      [orderId, v.lineId],
    );
    if (!lines.length) fail(404, "Línea inexistente");
    const returned = await c.query(
      "SELECT COALESCE(SUM(quantity_milli),0) AS amount FROM sales_returns WHERE line_id=?",
      [v.lineId],
    );
    const installed = await c.query(
      "SELECT COALESCE(SUM(quantity_milli),0) AS amount FROM service_sold_materials WHERE sales_line_id=?",
      [v.lineId],
    );
    if (
      amount + Number(returned[0].amount) + Number(installed[0].amount) >
      lines[0].quantity_milli
    )
      fail(
        400,
        "La cantidad supera lo vendido libre de instalaciones y devoluciones previas",
      );
    const result = await c.query(
      "INSERT INTO sales_returns(order_id,line_id,warehouse_id,quantity_milli,restock,reason,idempotency_key,created_by) VALUES(?,?,?,?,?,?,?,?)",
      [
        orderId,
        v.lineId,
        v.warehouseId,
        amount,
        v.restock,
        v.reason,
        key,
        q.user!.id,
      ],
    );
    if (v.restock)
      await changeStock(
        c,
        lines[0].product_id,
        v.warehouseId,
        amount,
        "Devolución inspeccionada: " + v.reason,
        "return:" + result.insertId,
        q.user!.id,
      );
    await audit(c, q.user!.id, "SALE_RETURNED", "sale", orderId, {
      lineId: v.lineId,
      quantityMilli: amount,
      restock: v.restock,
    });
  });
  r.status(204).end();
});
operations.post("/services/:id/sold-materials", operator, async (q, r) => {
  const serviceId = id(q.params.id);
  const v = z
    .object({ salesLineId: z.number().int().positive(), quantity })
    .parse(q.body);
  const amount = toMilli(v.quantity);
  await transaction(async (c) => {
    const s = await c.query(
      "SELECT status FROM service_records WHERE id=? FOR UPDATE",
      [serviceId],
    );
    if (!s.length || ["DELIVERED", "CANCELLED"].includes(s[0].status))
      fail(409, "Servicio no abierto");
    const lines = await c.query(
      "SELECT l.*,o.status FROM sales_lines l JOIN sales_orders o ON o.id=l.order_id WHERE l.id=? FOR UPDATE",
      [v.salesLineId],
    );
    if (!lines.length || lines[0].status !== "DELIVERED")
      fail(400, "La pieza debe pertenecer a una venta entregada");
    const already = await c.query(
      "SELECT * FROM service_sold_materials WHERE service_id=? AND sales_line_id=?",
      [serviceId, v.salesLineId],
    );
    if (already.length) {
      if (already[0].quantity_milli !== amount)
        fail(409, "Esta pieza ya fue vinculada con otra cantidad");
      return;
    }
    const used = await c.query(
      "SELECT COALESCE(SUM(quantity_milli),0) AS amount FROM service_sold_materials WHERE sales_line_id=?",
      [v.salesLineId],
    );
    const returns = await c.query(
      "SELECT COALESCE(SUM(quantity_milli),0) AS amount FROM sales_returns WHERE line_id=?",
      [v.salesLineId],
    );
    if (
      amount + Number(used[0].amount) + Number(returns[0].amount) >
      lines[0].quantity_milli
    )
      fail(400, "La cantidad ya está instalada o devuelta");
    await c.query(
      "INSERT INTO service_sold_materials(service_id,sales_line_id,quantity_milli,created_by) VALUES(?,?,?,?)",
      [serviceId, v.salesLineId, amount, q.user!.id],
    );
    await audit(c, q.user!.id, "SOLD_MATERIAL_LINKED", "service", serviceId, {
      salesLineId: v.salesLineId,
      quantityMilli: amount,
    });
  });
  r.status(204).end();
});
operations.get("/services/:id/sold-materials", async (q, r) =>
  r.json(
    await database().query(
      "SELECT m.*,l.name,l.sku,l.unit,l.order_id,JSON_UNQUOTE(JSON_EXTRACT(o.settings_snapshot,'$.salePrefix')) AS sale_prefix FROM service_sold_materials m JOIN sales_lines l ON l.id=m.sales_line_id JOIN sales_orders o ON o.id=l.order_id WHERE m.service_id=?",
      [id(q.params.id)],
    ),
  ),
);
operations.get("/sales/:id/returns", operator, async (q, r) =>
  r.json({
    returns: await database().query(
      "SELECT r.*,l.name FROM sales_returns r JOIN sales_lines l ON l.id=r.line_id WHERE r.order_id=? ORDER BY r.id",
      [id(q.params.id)],
    ),
    refunds: await database().query(
      "SELECT id,amount_cents,reference,created_at FROM refunds WHERE order_id=?",
      [id(q.params.id)],
    ),
  }),
);
operations.post("/users/:id/active", admin, async (q, r) => {
  const target = id(q.params.id);
  const active = z.boolean().parse(q.body.active);
  if (target === q.user!.id) fail(400, "No puedes desactivar tu propia sesión");
  await transaction(async (c) => {
    const users = await c.query(
      "SELECT id,role FROM users WHERE role='ADMIN' AND active=TRUE FOR UPDATE",
    );
    const rows = await c.query("SELECT role FROM users WHERE id=?", [target]);
    if (!rows.length) fail(404, "Usuario no encontrado");
    if (!active && rows[0].role === "ADMIN" && users.length < 2)
      fail(409, "Conservar un administrador activo");
    await c.query("UPDATE users SET active=? WHERE id=?", [active, target]);
    if (!active)
      await c.query("DELETE FROM sessions WHERE user_id=?", [target]);
    await audit(c, q.user!.id, "USER_ACTIVE_CHANGED", "user", target, {
      active,
    });
  });
  r.status(204).end();
});
