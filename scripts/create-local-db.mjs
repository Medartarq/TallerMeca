import mariadb from "mariadb";
import dotenv from "dotenv";
dotenv.config({ path: new URL("../.env", import.meta.url) });
const name = process.env.DB_NAME;
if (!name || !/^gestion_taller_[a-z0-9_]+$/.test(name))
  throw new Error(
    "Solo se permite crear una base nueva con prefijo gestion_taller_",
  );
const host = process.env.DB_HOST;
if (!["127.0.0.1", "localhost"].includes(host))
  throw new Error("Este script es solo local");
let c;
try {
  c = await mariadb.createConnection({
    host,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectTimeout: 5000,
  });
  const version = await c.query("SELECT VERSION() AS version");
  console.log("MariaDB:", version[0].version);
  const rows = await c.query(
    "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?",
    [name],
  );
  if (rows.length)
    throw new Error(
      "La base ya existe. No se modificó. Elegir un nombre nuevo.",
    );
  await c.query(
    "CREATE DATABASE `" +
      name +
      "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci",
  );
  console.log("Base vacía creada:", name);
} catch (e) {
  console.error("No se pudo crear la base:", e.code || e.message);
  process.exitCode = 1;
} finally {
  await c?.end();
}
