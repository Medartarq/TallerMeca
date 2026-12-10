import {
  randomBytes,
  createHash,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import type { Request, Response, NextFunction } from "express";
import { baseDatos } from "./db.js";
import { configuracion } from "./config.js";
const scrypt = promisify(scryptCallback);
export type Usuario = {
  id: number;
  name: string;
  email: string;
  role: "ADMIN" | "ADVISOR" | "TECHNICIAN";
};
declare global {
  namespace Express {
    interface Request {
      user?: Usuario;
    }
  }
}
export const hashToken = (v: string) =>
  createHash("sha256").update(v).digest("hex");
export async function hashContrasena(contrasena: string) {
  const sal = randomBytes(16).toString("hex");
  const derivada = (await scrypt(contrasena, sal, 64)) as Buffer;
  return `scrypt:${sal}:${derivada.toString("hex")}`;
}
export async function verificarContrasena(
  contrasena: string,
  codificado: string,
) {
  const [scheme, sal, digest] = codificado.split(":");
  if (scheme !== "scrypt" || !sal || !digest) return false;
  const derivada = (await scrypt(contrasena, sal, 64)) as Buffer;
  const esperado = Buffer.from(digest, "hex");
  return (
    esperado.length === derivada.length && timingSafeEqual(derivada, esperado)
  );
}
export function fallar(
  estado: number,
  mensaje: string,
  codigo = "VALIDATION_ERROR",
): never {
  throw Object.assign(new Error(mensaje), { status: estado, code: codigo });
}
export async function requerirUsuario(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const cookie = req.headers.cookie
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(configuracion.cookie + "="))
    ?.slice(configuracion.cookie.length + 1);
  if (!cookie) fallar(401, "Inicia sesión para continuar", "UNAUTHENTICATED");
  const usuarios = await baseDatos().query(
    "SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() AND u.active=TRUE",
    [hashToken(cookie)],
  );
  if (!usuarios.length) fallar(401, "La sesión expiró", "UNAUTHENTICATED");
  req.user = usuarios[0];
  next();
}
export const permitir =
  (...roles: string[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role))
      fallar(403, "No tienes permiso para esta operación");
    next();
  };
export const identificador = (v: any) => {
  const valor = Number(v);
  if (!Number.isSafeInteger(valor) || valor < 1)
    fallar(400, "Identificador inválido");
  return valor;
};
export async function limitarIntentos(clave: string, maximo: number) {
  const hash = hashToken(clave);
  await baseDatos().query(
    "INSERT INTO auth_attempts(key_hash) VALUES(?) ON DUPLICATE KEY UPDATE attempts=IF(window_start<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 MINUTE),1,attempts+1), window_start=IF(window_start<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 MINUTE),UTC_TIMESTAMP(),window_start)",
    [hash],
  );
  const filas = await baseDatos().query(
    "SELECT attempts FROM auth_attempts WHERE key_hash=?",
    [hash],
  );
  if (filas[0].attempts > maximo)
    fallar(429, "Demasiados intentos. Espera diez minutos.", "RATE_LIMIT");
}
