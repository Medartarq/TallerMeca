import { z } from "zod";
export const text = (max = 200) => z.string().trim().max(max);
export const quantity = z
  .string()
  .regex(/^\d{1,9}(\.\d{1,3})?$/, "Cantidad con hasta 3 decimales")
  .refine((v) => Number(v) > 0, "La cantidad debe ser mayor a cero");
export const money = z
  .string()
  .regex(/^\d{1,9}(\.\d{1,2})?$/, "Importe con hasta 2 decimales");
export function scaled(value: string, digits: number): number {
  if (!new RegExp(`^\\d{1,9}(\\.\\d{1,${digits}})?$`).test(value))
    throw new Error("Formato decimal inválido");
  const [whole, part = ""] = value.split(".");
  const result =
    Number(whole) * 10 ** digits + Number(part.padEnd(digits, "0"));
  if (!Number.isSafeInteger(result)) throw new Error("Importe fuera de rango");
  return result;
}
export const toCents = (v: string) => scaled(v, 2);
export const toMilli = (v: string) => scaled(v, 3);
export const fromCents = (v: number) => (v / 100).toFixed(2);
export const fromMilli = (v: number) =>
  (v / 1000).toFixed(3).replace(/\.?0+$/, "") || "0";
export function lineTotal(priceCents: number, quantityMilli: number): number {
  const total = (BigInt(priceCents) * BigInt(quantityMilli) + 500n) / 1000n;
  if (total > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("Total fuera de rango");
  return Number(total);
}
export const roles = ["ADMIN", "ADVISOR", "TECHNICIAN"] as const;
export const inventoryDefaults = [
  "Documentos del vehículo",
  "Llaves / control",
  "Manual / libreta",
  "Luces / espejos",
  "Radio / pantalla",
  "Herramientas / gata",
  "Llanta de repuesto",
  "Botiquín / extintor",
  "Alfombras",
];
const imageUrl = z.union([
  z.literal(""),
  z
    .string()
    .max(2000)
    .url()
    .refine((v) => v.startsWith("https://"), "Usar HTTPS"),
  z.string().regex(/^\/api\/v1\/media\/\d+$/),
]);
export const productSchema = z.object({
  sku: text(60).min(1),
  slug: text(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: text(160).min(2),
  category: text(80).min(1),
  brand: text(80),
  description: text(5000),
  compatibility: text(1000),
  imageUrl,
  unit: text(30).min(1),
  precision: z.number().int().min(0).max(3),
  price: money,
  published: z.boolean(),
  featured: z.boolean(),
  active: z.boolean(),
});
export const settingsSchema = z.object({
  name: text(100).min(2),
  legalName: text(160),
  taxId: text(40),
  address: text(200),
  phone: text(40),
  email: text(150),
  headline: text(180),
  introduction: text(1000),
  about: text(5000),
  hours: text(300),
  logoUrl: imageUrl,
  inventoryItems: z
    .array(text(100).min(1))
    .min(1)
    .max(60)
    .default(inventoryDefaults),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  currency: z.enum(["PEN", "USD"]),
  authorizationText: text(3000),
  deliveryText: text(3000),
  orderPrefix: text(12).regex(/^[A-Z0-9-]+$/),
  salePrefix: text(12)
    .regex(/^[A-Z0-9-]+$/)
    .default("PV"),
});
export const settingsUpdateSchema = settingsSchema.refine(
  (v) =>
    new Set(v.inventoryItems.map((x) => x.toLowerCase())).size ===
    v.inventoryItems.length,
  { message: "No repetir elementos del inventario", path: ["inventoryItems"] },
);
export const defaultSettings = settingsSchema.parse({
  name: "Mi taller",
  legalName: "",
  taxId: "",
  address: "",
  phone: "",
  email: "",
  headline: "Tu vehículo, en buenas manos.",
  introduction: "Servicio automotriz y repuestos para seguir avanzando.",
  about:
    "Somos un taller dedicado al cuidado de tu vehículo. Conoce nuestros servicios y encuentra los repuestos que necesitas.",
  hours: "Lunes a sábado · Consultar horario",
  logoUrl: "",
  primaryColor: "#b85c38",
  currency: "PEN",
  authorizationText:
    "Autorizo únicamente los trabajos y materiales descritos en el alcance de este servicio.",
  deliveryText:
    "Se explicaron los trabajos realizados, las observaciones y el próximo servicio.",
  orderPrefix: "OT",
  salePrefix: "PV",
});
export const checkoutSchema = z
  .object({
    name: text(160).min(2),
    phone: text(40).min(6),
    email: z.union([z.literal(""), z.string().email().max(150)]),
    notes: text(1000),
    items: z
      .array(
        z.object({
          productId: z.number().int().positive(),
          quantity,
          expectedPriceCents: z.number().int().nonnegative().max(99999999999),
        }),
      )
      .min(1)
      .max(50),
  })
  .refine(
    (v) => new Set(v.items.map((i) => i.productId)).size === v.items.length,
    "No repetir productos",
  );
export const checklistItemSchema = z.object({
  name: text(100).min(1),
  answer: z.enum(["SI", "NO", "NA", "PENDIENTE"]),
  observation: text(300),
});
export const serviceSchema = z.object({
  customer: text(160).min(2),
  document: text(40),
  phone: text(40),
  email: text(150),
  plate: text(20).min(3),
  brand: text(80),
  model: text(100),
  year: text(4),
  color: text(60),
  engine: text(100),
  vin: text(40),
  mileage: z.number().int().nonnegative().max(9999999),
  fuel: z.enum(["VACIO", "1/4", "1/2", "3/4", "LLENO"]),
  kind: z.enum(["MP", "CORRECTIVO", "AMBOS", "DIAGNOSTICO"]),
  interval: text(60),
  request: text(3000).min(3),
  inventory: z.array(checklistItemSchema).max(100),
  damages: text(2000),
  tires: text(300),
  mats: text(500),
  valuables: text(500),
  authorizedBy: text(160).min(2),
  authorization: text(3000).min(3),
  estimatedAt: text(40),
});
export const serviceStates = [
  "RECEIVED",
  "EVALUATING",
  "WORKING",
  "VERIFYING",
  "READY",
  "DELIVERED",
  "CANCELLED",
] as const;
export const serviceTransitions: Record<string, readonly string[]> = {
  RECEIVED: ["EVALUATING", "WORKING", "CANCELLED"],
  EVALUATING: ["WORKING", "CANCELLED"],
  WORKING: ["VERIFYING", "CANCELLED"],
  VERIFYING: ["WORKING", "READY"],
  READY: ["WORKING", "DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};
export type Settings = z.infer<typeof settingsSchema>;
export type ProductInput = z.infer<typeof productSchema>;
