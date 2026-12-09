import dotenv from "dotenv";
import { spawn, spawnSync } from "node:child_process";
import { mkdir, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import mariadb from "mariadb";
dotenv.config({ path: new URL("../.env", import.meta.url) });
const root = fileURLToPath(new URL("../", import.meta.url));
const data = resolve(root, "data/mariadb");
const bin = process.env.MARIADB_BIN_DIR || "C:/Program Files/MariaDB 11.8/bin";
const port = Number(process.env.DB_PORT || 3307);
if (
  !["127.0.0.1", "localhost"].includes(process.env.DB_HOST) ||
  process.env.NODE_ENV === "production"
)
  throw new Error("Instancia exclusiva de desarrollo local");
async function connect() {
  return mariadb.createConnection({
    host: "127.0.0.1",
    port,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectTimeout: 1000,
  });
}
let c;
try {
  c = await connect();
} catch (e) {
  if (
    ![
      "ECONNREFUSED",
      "ER_CONNECTION_TIMEOUT",
      "ER_GET_CONNECTION_TIMEOUT",
    ].includes(e.code)
  )
    throw new Error(
      "No se inició otra instancia: revisar conexión/credenciales del servidor existente",
    );
  await mkdir(resolve(root, "data"), { recursive: true });
  try {
    await access(join(data, "my.ini"));
  } catch {
    const result = spawnSync(
      join(bin, "mariadb-install-db.exe"),
      [
        "--datadir=" + data,
        "--port=" + port,
        "--password=" + process.env.DB_PASSWORD,
        "--silent",
      ],
      { windowsHide: true, stdio: "pipe" },
    );
    if (result.status !== 0)
      throw new Error(
        "No se pudo inicializar MariaDB local; revisar instalación y permisos",
      );
  }
  const child = spawn(
    join(bin, "mariadbd.exe"),
    [
      "--defaults-file=" + join(data, "my.ini"),
      "--datadir=" + data,
      "--port=" + port,
      "--bind-address=127.0.0.1",
    ],
    { windowsHide: true, detached: true, stdio: "ignore" },
  );
  child.unref();
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      c = await connect();
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  if (!c)
    throw new Error("MariaDB no arrancó; revisar archivo .err de data/mariadb");
}
try {
  const rows = await c.query("SELECT VERSION() AS version");
  console.log("MariaDB local:", rows[0].version, "puerto", port);
  const name = process.env.DB_NAME;
  if (!name || !/^gestion_taller_[a-z0-9_]+$/.test(name))
    throw new Error("Usar nombre de base con prefijo gestion_taller_");
  await c.query(
    "CREATE DATABASE IF NOT EXISTS `" +
      name +
      "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci",
  );
  console.log("Base disponible:", name);
} finally {
  await c.end();
}
