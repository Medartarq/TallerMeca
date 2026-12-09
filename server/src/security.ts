import {
  randomBytes,
  createHash,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import type { Request, Response, NextFunction } from "express";
import { database } from "./db.js";
import { config } from "./config.js";
const scrypt = promisify(scryptCallback);
export type User = {
  id: number;
  name: string;
  email: string;
  role: "ADMIN" | "ADVISOR" | "TECHNICIAN";
};
declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}
export const hashToken = (v: string) =>
  createHash("sha256").update(v).digest("hex");
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt:${salt}:${derived.toString("hex")}`;
}
export async function verifyPassword(password: string, encoded: string) {
  const [scheme, salt, digest] = encoded.split(":");
  if (scheme !== "scrypt" || !salt || !digest) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(digest, "hex");
  return (
    expected.length === derived.length && timingSafeEqual(derived, expected)
  );
}
export function fail(
  status: number,
  message: string,
  code = "VALIDATION_ERROR",
): never {
  throw Object.assign(new Error(message), { status, code });
}
export async function requireUser(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const cookie = req.headers.cookie
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(config.cookie + "="))
    ?.slice(config.cookie.length + 1);
  if (!cookie) fail(401, "Inicia sesión para continuar", "UNAUTHENTICATED");
  const users = await database().query(
    "SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() AND u.active=TRUE",
    [hashToken(cookie)],
  );
  if (!users.length) fail(401, "La sesión expiró", "UNAUTHENTICATED");
  req.user = users[0];
  next();
}
export const allow =
  (...roles: string[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role))
      fail(403, "No tienes permiso para esta operación");
    next();
  };
export const id = (v: any) => {
  const value = Number(v);
  if (!Number.isSafeInteger(value) || value < 1)
    fail(400, "Identificador inválido");
  return value;
};
export async function rateLimit(key: string, max: number) {
  const hash = hashToken(key);
  await database().query(
    "INSERT INTO auth_attempts(key_hash) VALUES(?) ON DUPLICATE KEY UPDATE attempts=IF(window_start<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 MINUTE),1,attempts+1), window_start=IF(window_start<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 MINUTE),UTC_TIMESTAMP(),window_start)",
    [hash],
  );
  const rows = await database().query(
    "SELECT attempts FROM auth_attempts WHERE key_hash=?",
    [hash],
  );
  if (rows[0].attempts > max)
    fail(429, "Demasiados intentos. Espera diez minutos.", "RATE_LIMIT");
}
