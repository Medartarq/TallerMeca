import mariadb, { type PoolConnection, type Pool } from "mariadb";
import "./config.js";
let pool: Pool | undefined;
export function database() {
  if (!process.env.DB_NAME || !process.env.DB_USER || !process.env.DB_PASSWORD)
    throw Object.assign(new Error("Configurar la conexión a MariaDB en .env"), {
      status: 503,
    });
  return (pool ??= mariadb.createPool({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 5),
    timezone: "Z",
    initSql: "SET time_zone = '+00:00'",
    bigIntAsNumber: true,
    insertIdAsNumber: true,
    decimalAsNumber: false,
  }));
}
export async function transaction<T>(
  run: (c: PoolConnection) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const c = await database().getConnection();
    try {
      // El saldo se bloquea por fila. Las reservas deben leerse después de ese
      // bloqueo con una vista actual, no con el snapshot previo de REPEATABLE READ.
      await c.query("SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
      await c.beginTransaction();
      const result = await run(c);
      await c.commit();
      return result;
    } catch (e: any) {
      await c.rollback();
      if (
        attempt < 2 &&
        ["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(e.code)
      ) {
        await new Promise((resolve) => setTimeout(resolve, 30 * (attempt + 1)));
        continue;
      }
      throw e;
    } finally {
      c.release();
    }
  }
  throw new Error("No se pudo completar la transacción");
}
export const parseJson = (v: any) =>
  typeof v === "string" ? JSON.parse(v) : v;
export async function closeDatabase() {
  await pool?.end();
  pool = undefined;
}
export async function audit(
  c: any,
  userId: number | null,
  action: string,
  entity: string,
  id: number | null,
  details: any = {},
) {
  await c.query(
    "INSERT INTO audit_events(user_id,action,entity,entity_id,details) VALUES(?,?,?,?,?)",
    [userId, action, entity, id, JSON.stringify(details)],
  );
}
