import { Router } from "express";
import { z } from "zod";
import {
  text,
  quantity,
  money,
  toMilli,
  toCents,
  lineTotal,
} from "@taller/shared";
import { database, transaction, audit } from "./db.js";
import { allow, id, fail, hashToken } from "./security.js";
import { changeStock, validatePrecision } from "./inventory.js";
export const purchasing = Router();
const supplierSchema = z.object({
  name: text(160).min(2),
  taxId: text(40),
  phone: text(40),
  email: text(150),
  active: z.boolean(),
});
purchasing.get("/suppliers", allow("ADMIN", "ADVISOR"), async (_q, r) =>
  r.json(
    await database().query(
      "SELECT id,name,tax_id AS taxId,phone,email,active FROM suppliers ORDER BY name",
    ),
  ),
);
purchasing.post("/suppliers", allow("ADMIN"), async (q, r) => {
  const v = supplierSchema.parse(q.body);
  const supplierId = await transaction(async (c) => {
    const result = await c.query(
      "INSERT INTO suppliers(name,tax_id,phone,email,active) VALUES(?,?,?,?,?)",
      [v.name, v.taxId, v.phone, v.email, v.active],
    );
    await audit(c, q.user!.id, "SUPPLIER_CREATED", "supplier", result.insertId);
    return result.insertId;
  });
  r.status(201).json({ id: supplierId });
});
purchasing.put("/suppliers/:id", allow("ADMIN"), async (q, r) => {
  const supplierId = id(q.params.id);
  const v = supplierSchema.parse(q.body);
  await transaction(async (c) => {
    const rows = await c.query(
      "SELECT id FROM suppliers WHERE id=? FOR UPDATE",
      [supplierId],
    );
    if (!rows.length) fail(404, "Proveedor inexistente");
    await c.query(
      "UPDATE suppliers SET name=?,tax_id=?,phone=?,email=?,active=? WHERE id=?",
      [v.name, v.taxId, v.phone, v.email, v.active, supplierId],
    );
    await audit(c, q.user!.id, "SUPPLIER_UPDATED", "supplier", supplierId);
  });
  r.status(204).end();
});
purchasing.get("/inventory/receipts", allow("ADMIN"), async (_q, r) =>
  r.json(
    await database().query(
      "SELECT r.*,s.name AS supplier,w.name AS warehouse FROM goods_receipts r JOIN suppliers s ON s.id=r.supplier_id JOIN warehouses w ON w.id=r.warehouse_id ORDER BY r.id DESC LIMIT 100",
    ),
  ),
);
purchasing.post("/inventory/receipts", allow("ADMIN"), async (q, r) => {
  const v = z
    .object({
      supplierId: z.number().int().positive(),
      warehouseId: z.number().int().positive(),
      documentReference: text(160).min(2),
      items: z
        .array(
          z.object({
            productId: z.number().int().positive(),
            quantity,
            unitCost: money,
          }),
        )
        .min(1)
        .max(50),
    })
    .refine(
      (x) => new Set(x.items.map((i) => i.productId)).size === x.items.length,
      "No repetir SKU",
    )
    .parse(q.body);
  const key = z.string().uuid().parse(q.get("Idempotency-Key"));
  const hash = hashToken(JSON.stringify(v));
  const receiptId = await transaction(async (c) => {
    const suppliers = await c.query(
      "SELECT id FROM suppliers WHERE id=? AND active=TRUE FOR UPDATE",
      [v.supplierId],
    );
    if (!suppliers.length) fail(400, "Proveedor inactivo");
    const old = await c.query(
      "SELECT id,request_hash FROM goods_receipts WHERE idempotency_key=?",
      [key],
    );
    if (old.length) {
      if (old[0].request_hash !== hash) fail(409, "Clave reutilizada");
      return old[0].id;
    }
    const items = [];
    let total = 0;
    for (const i of [...v.items].sort((a, b) => a.productId - b.productId)) {
      const products = await c.query(
        "SELECT quantity_precision FROM products WHERE id=? AND active=TRUE FOR UPDATE",
        [i.productId],
      );
      if (!products.length) fail(400, "Producto inactivo");
      const qty = toMilli(i.quantity),
        cost = toCents(i.unitCost);
      validatePrecision(qty, products[0].quantity_precision);
      total += lineTotal(cost, qty);
      items.push({ ...i, qty, cost });
    }
    if (!Number.isSafeInteger(total)) fail(400, "Importe fuera de rango");
    const result = await c.query(
      "INSERT INTO goods_receipts(supplier_id,warehouse_id,document_reference,idempotency_key,request_hash,total_cost_cents,created_by) VALUES(?,?,?,?,?,?,?)",
      [
        v.supplierId,
        v.warehouseId,
        v.documentReference,
        key,
        hash,
        total,
        q.user!.id,
      ],
    );
    for (const i of items) {
      await c.query(
        "INSERT INTO goods_receipt_lines(receipt_id,product_id,quantity_milli,unit_cost_cents) VALUES(?,?,?,?)",
        [result.insertId, i.productId, i.qty, i.cost],
      );
      await changeStock(
        c,
        i.productId,
        v.warehouseId,
        i.qty,
        "Ingreso " + v.documentReference,
        "receipt:" + result.insertId + ":" + i.productId,
        q.user!.id,
      );
    }
    await audit(c, q.user!.id, "GOODS_RECEIVED", "receipt", result.insertId, {
      supplierId: v.supplierId,
    });
    return result.insertId;
  });
  r.status(201).json({ id: receiptId });
});
