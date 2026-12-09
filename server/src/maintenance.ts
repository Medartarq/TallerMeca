import { fileURLToPath } from "node:url";
import { database, transaction, closeDatabase, audit } from "./db.js";
export async function maintenance() {
  const rows = await database().query(
    "SELECT id FROM sales_orders WHERE status IN ('PENDING','CONFIRMED','READY') AND expires_at<=UTC_TIMESTAMP() AND payment_cents=0 ORDER BY id LIMIT 500",
  );
  let expired = 0;
  for (const row of rows)
    await transaction(async (c) => {
      const current = await c.query(
        "SELECT * FROM sales_orders WHERE id=? AND expires_at<=UTC_TIMESTAMP() FOR UPDATE",
        [row.id],
      );
      const o = current[0];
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
      await audit(c, null, "ORDER_EXPIRED", "sale", o.id);
      expired++;
    });
  await database().query(
    "UPDATE stock_reservations SET status='RELEASED' WHERE service_id IS NOT NULL AND status='ACTIVE' AND expires_at<=UTC_TIMESTAMP()",
  );
  await database().query(
    "DELETE FROM sessions WHERE expires_at<=UTC_TIMESTAMP()",
  );
  await database().query(
    "DELETE FROM auth_attempts WHERE window_start<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY)",
  );
  return { expiredOrders: expired };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  maintenance()
    .then((result) => {
      console.info(result);
      return closeDatabase();
    })
    .catch(async () => {
      console.error("Fallo de mantenimiento; revisar conexión y configuración");
      await closeDatabase();
      process.exitCode = 1;
    });
