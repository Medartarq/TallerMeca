import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { baseDatos, cerrarBaseDatos } from "./db.js";
import { defaultSettings } from "@taller/shared";
export async function migrar() {
  const c = await baseDatos().getConnection();
  try {
    const bloqueo = await c.query(
      "SELECT GET_LOCK(CONCAT(DATABASE(),':migrate'),30) AS acquired",
    );
    if (bloqueo[0].acquired !== 1)
      throw new Error("Otra migración está en curso");
    await c.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations(version VARCHAR(150) PRIMARY KEY, checksum CHAR(64) NOT NULL, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    );
    const directorio = fileURLToPath(
      new URL("../../database/migrations/", import.meta.url),
    );
    for (const nombre of (await readdir(directorio))
      .filter((n) => n.endsWith(".sql"))
      .sort()) {
      const sql = await readFile(directorio + nombre, "utf8");
      const sumaVerificacion = createHash("sha256").update(sql).digest("hex");
      const aplicadas = await c.query(
        "SELECT checksum FROM schema_migrations WHERE version=?",
        [nombre],
      );
      if (aplicadas.length) {
        if (aplicadas[0].checksum !== sumaVerificacion)
          throw new Error("Migración aplicada fue modificada: " + nombre);
        continue;
      }
      // Baseline recuperable: solo CREATE IF NOT EXISTS; DDL no es transaccional.
      for (const sentencia of sql
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean))
        await c.query(sentencia);
      await c.query(
        "INSERT INTO schema_migrations(version,checksum) VALUES(?,?)",
        [nombre, sumaVerificacion],
      );
      console.info("Migración aplicada:", nombre);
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
  migrar()
    .then(() => cerrarBaseDatos())
    .catch(async () => {
      console.error("No se pudo migrar. Verifica conexión y esquema.");
      await cerrarBaseDatos();
      process.exitCode = 1;
    });
