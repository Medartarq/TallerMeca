import type { PoolConnection } from "mariadb";
import { audit } from "./db.js";
import { fail } from "./security.js";
export async function lockBalance(
  c: PoolConnection,
  productId: number,
  warehouseId: number,
) {
  const w = await c.query(
    "SELECT id FROM warehouses WHERE id=? AND active=TRUE",
    [warehouseId],
  );
  if (!w.length) fail(400, "Almacén inactivo o inexistente");
  await c.query(
    "INSERT IGNORE INTO stock_balances(product_id,warehouse_id) VALUES(?,?)",
    [productId, warehouseId],
  );
  const rows = await c.query(
    "SELECT quantity_milli FROM stock_balances WHERE product_id=? AND warehouse_id=? FOR UPDATE",
    [productId, warehouseId],
  );
  return rows[0].quantity_milli as number;
}
export async function available(
  c: PoolConnection,
  productId: number,
  warehouseId: number,
  physical: number,
) {
  const rows = await c.query(
    "SELECT COALESCE(SUM(quantity_milli),0) AS reserved FROM stock_reservations WHERE product_id=? AND warehouse_id=? AND status='ACTIVE' AND expires_at>UTC_TIMESTAMP()",
    [productId, warehouseId],
  );
  return physical - Number(rows[0].reserved);
}
export async function reserve(
  c: PoolConnection,
  productId: number,
  quantityMilli: number,
  origin: { orderId?: number; serviceId?: number },
  expiresAt: Date,
) {
  const warehouses = await c.query(
    "SELECT id FROM warehouses WHERE active=TRUE AND (?=FALSE OR web_enabled=TRUE) ORDER BY id",
    [Boolean(origin.orderId)],
  );
  let remaining = quantityMilli;
  for (const w of warehouses) {
    const physical = await lockBalance(c, productId, w.id);
    const free = await available(c, productId, w.id, physical);
    const take = Math.min(remaining, free);
    if (take > 0) {
      await c.query(
        "INSERT INTO stock_reservations(product_id,warehouse_id,order_id,service_id,quantity_milli,expires_at) VALUES(?,?,?,?,?,?)",
        [
          productId,
          w.id,
          origin.orderId ?? null,
          origin.serviceId ?? null,
          take,
          expiresAt,
        ],
      );
      remaining -= take;
    }
    if (!remaining) break;
  }
  if (remaining)
    fail(
      409,
      "Existencias insuficientes. Actualiza la disponibilidad.",
      "INSUFFICIENT_STOCK",
    );
}
export async function changeStock(
  c: PoolConnection,
  productId: number,
  warehouseId: number,
  delta: number,
  reason: string,
  originKey: string,
  userId: number | null,
) {
  const physical = await lockBalance(c, productId, warehouseId);
  if (
    delta < 0 &&
    (await available(c, productId, warehouseId, physical)) < -delta
  )
    fail(409, "No hay stock libre suficiente");
  await c.query(
    "UPDATE stock_balances SET quantity_milli=quantity_milli+? WHERE product_id=? AND warehouse_id=?",
    [delta, productId, warehouseId],
  );
  await c.query(
    "INSERT INTO stock_movements(product_id,warehouse_id,delta_milli,reason,origin_key,user_id) VALUES(?,?,?,?,?,?)",
    [productId, warehouseId, delta, reason, originKey, userId],
  );
  await audit(c, userId, "STOCK_MOVEMENT", "product", productId, {
    warehouseId,
    delta,
    reason,
  });
}
export async function consumeReservations(
  c: PoolConnection,
  origin: { orderId?: number; serviceId?: number },
  userId: number,
) {
  const column = origin.orderId ? "order_id" : "service_id";
  const originId = origin.orderId ?? origin.serviceId!;
  const rows = await c.query(
    `SELECT *,expires_at<=UTC_TIMESTAMP() AS expired FROM stock_reservations WHERE ${column}=? AND status='ACTIVE' ORDER BY product_id,warehouse_id,id FOR UPDATE`,
    [originId],
  );
  if (rows.some((r: any) => r.expired))
    fail(
      409,
      "Una reserva ha vencido. Cancela y vuelve a reservar los materiales.",
      "RESERVATION_EXPIRED",
    );
  for (const r of rows) {
    await lockBalance(c, r.product_id, r.warehouse_id);
    await c.query(
      "UPDATE stock_reservations SET status='CONSUMED' WHERE id=?",
      [r.id],
    );
    await changeStock(
      c,
      r.product_id,
      r.warehouse_id,
      -r.quantity_milli,
      "Consumo " + column + " " + originId,
      "reservation:" + r.id,
      userId,
    );
  }
  return rows.length;
}
export function validatePrecision(q: number, precision: number) {
  if (q % 10 ** (3 - precision) !== 0)
    fail(400, "La cantidad no corresponde a la unidad de venta");
}
