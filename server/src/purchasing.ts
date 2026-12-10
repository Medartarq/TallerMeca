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
import { baseDatos, transaccion, auditoria } from "./db.js";
import { permitir, identificador, fallar, hashToken } from "./security.js";
import { cambiarStock, validarPrecision } from "./inventory.js";
export const purchasing = Router();
const esquemaProveedor = z.object({
  name: text(160).min(2),
  taxId: text(40),
  phone: text(40),
  email: text(150),
  active: z.boolean(),
});
purchasing.get("/suppliers", permitir("ADMIN", "ADVISOR"), async (_q, r) =>
  r.json(
    await baseDatos().query(
      "SELECT id,name,tax_id AS taxId,phone,email,active FROM suppliers ORDER BY name",
    ),
  ),
);
purchasing.post("/suppliers", permitir("ADMIN"), async (q, r) => {
  const v = esquemaProveedor.parse(q.body);
  const idProveedor = await transaccion(async (c) => {
    const resultado = await c.query(
      "INSERT INTO suppliers(name,tax_id,phone,email,active) VALUES(?,?,?,?,?)",
      [v.name, v.taxId, v.phone, v.email, v.active],
    );
    await auditoria(
      c,
      q.user!.id,
      "SUPPLIER_CREATED",
      "supplier",
      resultado.insertId,
    );
    return resultado.insertId;
  });
  r.status(201).json({ id: idProveedor });
});
purchasing.put("/suppliers/:id", permitir("ADMIN"), async (q, r) => {
  const idProveedor = identificador(q.params.id);
  const v = esquemaProveedor.parse(q.body);
  await transaccion(async (c) => {
    const filas = await c.query(
      "SELECT id FROM suppliers WHERE id=? FOR UPDATE",
      [idProveedor],
    );
    if (!filas.length) fallar(404, "Proveedor inexistente");
    await c.query(
      "UPDATE suppliers SET name=?,tax_id=?,phone=?,email=?,active=? WHERE id=?",
      [v.name, v.taxId, v.phone, v.email, v.active, idProveedor],
    );
    await auditoria(c, q.user!.id, "SUPPLIER_UPDATED", "supplier", idProveedor);
  });
  r.status(204).end();
});
purchasing.get("/inventory/receipts", permitir("ADMIN"), async (_q, r) =>
  r.json(
    await baseDatos().query(
      "SELECT r.*,s.name AS supplier,w.name AS warehouse FROM goods_receipts r JOIN suppliers s ON s.id=r.supplier_id JOIN warehouses w ON w.id=r.warehouse_id ORDER BY r.id DESC LIMIT 100",
    ),
  ),
);
purchasing.post("/inventory/receipts", permitir("ADMIN"), async (q, r) => {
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
  const clave = z.string().uuid().parse(q.get("Idempotency-Key"));
  const hash = hashToken(JSON.stringify(v));
  const idRecepcion = await transaccion(async (c) => {
    const proveedores = await c.query(
      "SELECT id FROM suppliers WHERE id=? AND active=TRUE FOR UPDATE",
      [v.supplierId],
    );
    if (!proveedores.length) fallar(400, "Proveedor inactivo");
    const anterior = await c.query(
      "SELECT id,request_hash FROM goods_receipts WHERE idempotency_key=?",
      [clave],
    );
    if (anterior.length) {
      if (anterior[0].request_hash !== hash) fallar(409, "Clave reutilizada");
      return anterior[0].id;
    }
    const elementos = [];
    let total = 0;
    for (const i of [...v.items].sort((a, b) => a.productId - b.productId)) {
      const productos = await c.query(
        "SELECT quantity_precision FROM products WHERE id=? AND active=TRUE FOR UPDATE",
        [i.productId],
      );
      if (!productos.length) fallar(400, "Producto inactivo");
      const cantidad = toMilli(i.quantity),
        costo = toCents(i.unitCost);
      validarPrecision(cantidad, productos[0].quantity_precision);
      total += lineTotal(costo, cantidad);
      elementos.push({ ...i, qty: cantidad, cost: costo });
    }
    if (!Number.isSafeInteger(total)) fallar(400, "Importe fuera de rango");
    const resultado = await c.query(
      "INSERT INTO goods_receipts(supplier_id,warehouse_id,document_reference,idempotency_key,request_hash,total_cost_cents,created_by) VALUES(?,?,?,?,?,?,?)",
      [
        v.supplierId,
        v.warehouseId,
        v.documentReference,
        clave,
        hash,
        total,
        q.user!.id,
      ],
    );
    for (const i of elementos) {
      await c.query(
        "INSERT INTO goods_receipt_lines(receipt_id,product_id,quantity_milli,unit_cost_cents) VALUES(?,?,?,?)",
        [resultado.insertId, i.productId, i.qty, i.cost],
      );
      await cambiarStock(
        c,
        i.productId,
        v.warehouseId,
        i.qty,
        "Ingreso " + v.documentReference,
        "receipt:" + resultado.insertId + ":" + i.productId,
        q.user!.id,
      );
    }
    await auditoria(
      c,
      q.user!.id,
      "GOODS_RECEIVED",
      "receipt",
      resultado.insertId,
      {
        supplierId: v.supplierId,
      },
    );
    return resultado.insertId;
  });
  r.status(201).json({ id: idRecepcion });
});
