import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { database, closeDatabase } from "./db.js";
import { defaultSettings } from "@taller/shared";
export async function migrate() {
  const c = await database().getConnection();
  try {
    const lock = await c.query(
      "SELECT GET_LOCK(CONCAT(DATABASE(),':migrate'),30) AS acquired",
    );
    if (lock[0].acquired !== 1) throw new Error("Otra migración está en curso");
    await c.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations(version VARCHAR(150) PRIMARY KEY, checksum CHAR(64) NOT NULL, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    );
    const directory = fileURLToPath(
      new URL("../../database/migrations/", import.meta.url),
    );
    for (const name of (await readdir(directory))
      .filter((n) => n.endsWith(".sql"))
      .sort()) {
      const sql = await readFile(directory + name, "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const applied = await c.query(
        "SELECT checksum FROM schema_migrations WHERE version=?",
        [name],
      );
      if (applied.length) {
        if (applied[0].checksum !== checksum)
          throw new Error("Migración aplicada fue modificada: " + name);
        continue;
      }
      // Baseline recuperable: solo CREATE IF NOT EXISTS; DDL no es transaccional.
      for (const statement of sql
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean))
        await c.query(statement);
      await c.query(
        "INSERT INTO schema_migrations(version,checksum) VALUES(?,?)",
        [name, checksum],
      );
      console.info("Migración aplicada:", name);
    }
    await c.query("INSERT IGNORE INTO app_settings(id,payload) VALUES(1,?)", [
      JSON.stringify(defaultSettings),
    ]);
    await c.query(
      "INSERT IGNORE INTO warehouses(id,name,web_enabled) VALUES(1,'Almacén principal',TRUE)",
    );
  } finally {
    await c
      .query("SELECT RELEASE_LOCK(CONCAT(DATABASE(),':migrate'))")
      .catch(() => {});
    c.release();
  }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  migrate()
    .then(() => closeDatabase())
    .catch(async () => {
      console.error("No se pudo migrar. Verifica conexión y esquema.");
      await closeDatabase();
      process.exitCode = 1;
    });
