import { fileURLToPath } from "node:url";
import { baseDatos, transaccion, cerrarBaseDatos, auditoria } from "./db.js";
import { configuracion } from "./config.js";
export async function mantenimiento() {
  const filas = await baseDatos().query(
    "SELECT id FROM sales_orders WHERE status IN ('PENDING','CONFIRMED','READY') AND expires_at<=UTC_TIMESTAMP() AND payment_cents=0 ORDER BY id LIMIT 500",
  );
  let vencidos = 0;
  for (const fila of filas)
    await transaccion(async (c) => {
      const actual = await c.query(
        "SELECT * FROM sales_orders WHERE id=? AND expires_at<=UTC_TIMESTAMP() FOR UPDATE",
        [fila.id],
      );
      const o = actual[0];
      if (
        !o ||
        o.payment_cents ||
        !["PENDING", "CONFIRMED", "READY"].includes(o.status)
      )
        return;
      await c.query(
        "UPDATE stock_reservations SET status='RELEASED' WHERE order_id=? AND status='ACTIVE'",
        [o.id],
      );
      await c.query("UPDATE sales_orders SET status='EXPIRED' WHERE id=?", [
        o.id,
      ]);
      await auditoria(c, null, "ORDER_EXPIRED", "sale", o.id);
      vencidos++;
    });
  await baseDatos().query(
    "UPDATE stock_reservations SET status='RELEASED' WHERE service_id IS NOT NULL AND status='ACTIVE' AND expires_at<=UTC_TIMESTAMP()",
  );
  await baseDatos().query(
    "DELETE FROM sessions WHERE expires_at<=UTC_TIMESTAMP()",
  );
  await baseDatos().query(
    "DELETE FROM auth_attempts WHERE window_start<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY)",
  );
  const resultadoAuditoria = await baseDatos().query(
    `DELETE FROM audit_events WHERE created_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL ${configuracion.auditRetentionDays} DAY) LIMIT 5000`,
  );
  const resultadoCheckout = await baseDatos().query(
    `DELETE FROM checkout_requests WHERE created_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL ${configuracion.requestRetentionDays} DAY) LIMIT 5000`,
  );
  const resultadoOperacion = await baseDatos().query(
    `DELETE FROM operation_requests WHERE created_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL ${configuracion.requestRetentionDays} DAY) LIMIT 5000`,
  );
  return {
    expiredOrders: vencidos,
    auditDeleted: resultadoAuditoria.affectedRows,
    requestsDeleted:
      resultadoCheckout.affectedRows + resultadoOperacion.affectedRows,
  };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  mantenimiento()
    .then((resultado) => {
      console.info(resultado);
      return cerrarBaseDatos();
    })
    .catch(async () => {
      console.error("Fallo de mantenimiento; revisar conexión y configuración");
      await cerrarBaseDatos();
      process.exitCode = 1;
    });
