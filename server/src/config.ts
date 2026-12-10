import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { z } from "zod";
dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });
export const configuracion = {
  production: process.env.NODE_ENV === "production",
  port: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .parse(process.env.PORT || 3000),
  origin: z
    .string()
    .url()
    .parse(process.env.APP_ORIGIN || "http://localhost:5173")
    .replace(/\/$/, ""),
  cookie: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,100}$/)
    .parse(process.env.SESSION_COOKIE_NAME || "gestion_taller_session"),
  reservationHours: z.coerce
    .number()
    .int()
    .min(1)
    .max(720)
    .parse(process.env.RESERVATION_HOURS || 24),
  serviceReservationHours: z.coerce
    .number()
    .int()
    .min(1)
    .max(8760)
    .parse(process.env.SERVICE_RESERVATION_HOURS || 168),
  auditRetentionDays: z.coerce
    .number()
    .int()
    .min(1)
    .max(3650)
    .parse(process.env.AUDIT_RETENTION_DAYS || 365),
  requestRetentionDays: z.coerce
    .number()
    .int()
    .min(1)
    .max(3650)
    .parse(process.env.REQUEST_RETENTION_DAYS || 30),
  trustProxy: (() => {
    const crudo = (process.env.TRUST_PROXY ?? "1").trim().toLowerCase();
    if (["", "0", "false", "off"].includes(crudo)) return false;
    if (crudo === "true") return true;
    if (/^\d+$/.test(crudo)) return Number(crudo);
    return crudo;
  })(),
};
