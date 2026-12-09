import dotenv from "dotenv";
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
dotenv.config({ path: new URL("../.env", import.meta.url) });
if (
  process.env.NODE_ENV === "production" ||
  !["127.0.0.1", "localhost"].includes(process.env.DB_HOST)
)
  throw new Error("Inicializador limitado a desarrollo local");
const base = "http://127.0.0.1:" + Number(process.env.PORT || 3000) + "/api/v1";
const status = await (await fetch(base + "/setup/status")).json();
if (status.initialized) {
  console.info("La instalación ya tiene administrador. No se cambió.");
  process.exit(0);
}
const email = "admin@taller.local";
const password = randomBytes(18).toString("base64url");
const response = await fetch(base + "/setup", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    token: process.env.BOOTSTRAP_TOKEN,
    name: "Administrador local",
    email,
    password,
  }),
});
if (!response.ok)
  throw new Error(
    "No se pudo inicializar el administrador: " + response.status,
  );
const path = new URL("../.env", import.meta.url);
let env = await readFile(path, "utf8");
env = env.replace(/^BOOTSTRAP_TOKEN=.*$/m, "BOOTSTRAP_TOKEN=");
env +=
  "\nLOCAL_ADMIN_EMAIL=" + email + "\nLOCAL_ADMIN_PASSWORD=" + password + "\n";
await writeFile(path, env);
console.info(
  "Administrador local creado. Acceso guardado en LOCAL_ADMIN_EMAIL y LOCAL_ADMIN_PASSWORD de .env. Token retirado del archivo; reiniciar API.",
);
