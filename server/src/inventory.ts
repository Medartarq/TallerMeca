import type { PoolConnection } from "mariadb";
import { auditoria } from "./db.js";
import { fallar } from "./security.js";
export async function bloquearSaldo(
  c: PoolConnection,
  idProducto: number,
  idAlmacen: number,
) {
  const w = await c.query(
    "SELECT id FROM warehouses WHERE id=? AND active=TRUE",
    [idAlmacen],
  );
  if (!w.length) fallar(400, "Almacén inactivo o inexistente");
  await c.query(
    "INSERT IGNORE INTO stock_balances(product_id,warehouse_id) VALUES(?,?)",
    [idProducto, idAlmacen],
  );
  const filas = await c.query(
    "SELECT quantity_milli FROM stock_balances WHERE product_id=? AND warehouse_id=? FOR UPDATE",
    [idProducto, idAlmacen],
  );
  return filas[0].quantity_milli as number;
}
export async function disponible(
  c: PoolConnection,
  idProducto: number,
  idAlmacen: number,
  fisico: number,
) {
  const filas = await c.query(
    "SELECT COALESCE(SUM(quantity_milli),0) AS reserved FROM stock_reservations WHERE product_id=? AND warehouse_id=? AND status='ACTIVE' AND expires_at>UTC_TIMESTAMP()",
    [idProducto, idAlmacen],
  );
  return fisico - Number(filas[0].reserved);
}
export async function reservar(
  c: PoolConnection,
  idProducto: number,
  milesimasCantidad: number,
  origen: { orderId?: number; serviceId?: number },
  venceEn: Date,
) {
  const almacenes = await c.query(
    "SELECT id FROM warehouses WHERE active=TRUE AND (?=FALSE OR web_enabled=TRUE) ORDER BY id",
    [Boolean(origen.orderId)],
  );
  let restante = milesimasCantidad;
  for (const w of almacenes) {
    const fisico = await bloquearSaldo(c, idProducto, w.id);
    const libre = await disponible(c, idProducto, w.id, fisico);
    const tomar = Math.min(restante, libre);
    if (tomar > 0) {
      await c.query(
        "INSERT INTO stock_reservations(product_id,warehouse_id,order_id,service_id,quantity_milli,expires_at) VALUES(?,?,?,?,?,?)",
        [
          idProducto,
          w.id,
          origen.orderId ?? null,
          origen.serviceId ?? null,
          tomar,
          venceEn,
        ],
      );
      restante -= tomar;
    }
    if (!restante) break;
  }
  if (restante)
    fallar(
      409,
      "Existencias insuficientes. Actualiza la disponibilidad.",
      "INSUFFICIENT_STOCK",
    );
}
export async function cambiarStock(
  c: PoolConnection,
  idProducto: number,
  idAlmacen: number,
  delta: number,
  motivo: string,
  claveOrigen: string,
  idUsuario: number | null,
) {
  const fisico = await bloquearSaldo(c, idProducto, idAlmacen);
  if (
    delta < 0 &&
    (await disponible(c, idProducto, idAlmacen, fisico)) < -delta
  )
    fallar(409, "No hay stock libre suficiente");
  await c.query(
    "UPDATE stock_balances SET quantity_milli=quantity_milli+? WHERE product_id=? AND warehouse_id=?",
    [delta, idProducto, idAlmacen],
  );
  await c.query(
    "INSERT INTO stock_movements(product_id,warehouse_id,delta_milli,reason,origin_key,user_id) VALUES(?,?,?,?,?,?)",
    [idProducto, idAlmacen, delta, motivo, claveOrigen, idUsuario],
  );
  await auditoria(c, idUsuario, "STOCK_MOVEMENT", "product", idProducto, {
    warehouseId: idAlmacen,
    delta,
    reason: motivo,
  });
}
export async function consumirReservas(
  c: PoolConnection,
  origen: { orderId?: number; serviceId?: number },
  idUsuario: number,
) {
  const columna = origen.orderId ? "order_id" : "service_id";
  const idOrigen = origen.orderId ?? origen.serviceId!;
  const filas = await c.query(
    `SELECT *,expires_at<=UTC_TIMESTAMP() AS expired FROM stock_reservations WHERE ${columna}=? AND status='ACTIVE' ORDER BY product_id,warehouse_id,id FOR UPDATE`,
    [idOrigen],
  );
  if (filas.some((r: any) => r.expired))
    fallar(
      409,
      "Una reserva ha vencido. Cancela y vuelve a reservar los materiales.",
      "RESERVATION_EXPIRED",
    );
  for (const r of filas) {
    await bloquearSaldo(c, r.product_id, r.warehouse_id);
    await c.query(
      "UPDATE stock_reservations SET status='CONSUMED' WHERE id=?",
      [r.id],
    );
    await cambiarStock(
      c,
      r.product_id,
      r.warehouse_id,
      -r.quantity_milli,
      "Consumo " + columna + " " + idOrigen,
      "reservation:" + r.id,
      idUsuario,
    );
  }
  return filas.length;
}
export function validarPrecision(q: number, precision: number) {
  if (q % 10 ** (3 - precision) !== 0)
    fallar(400, "La cantidad no corresponde a la unidad de venta");
}
