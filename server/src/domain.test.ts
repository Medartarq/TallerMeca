import { test } from "node:test";
import assert from "node:assert/strict";
import {
  toCents,
  toMilli,
  lineTotal,
  fromMilli,
  checkoutSchema,
  serviceTransitions,
} from "@taller/shared";
import { hashContrasena, verificarContrasena } from "./security.js";
test("Cantidades e importes se calculan como enteros, incluyendo fluidos", () => {
  assert.equal(toCents("19.90"), 1990);
  assert.equal(toMilli("0.125"), 125);
  assert.equal(lineTotal(1990, 125), 249);
  assert.equal(fromMilli(1000000), "1000");
  assert.throws(() => toCents("-1"));
  assert.throws(() => toMilli("1.0001"));
});
test("Checkout rechaza productos repetidos y cantidades no válidas", () => {
  const item = { productId: 1, quantity: "1", expectedPriceCents: 1200 };
  assert.equal(
    checkoutSchema.safeParse({
      name: "Cliente",
      phone: "999999999",
      email: "",
      notes: "",
      items: [item, item],
    }).success,
    false,
  );
  assert.equal(
    checkoutSchema.safeParse({
      name: "Cliente",
      phone: "999999999",
      email: "",
      notes: "",
      items: [{ ...item, quantity: "0" }],
    }).success,
    false,
  );
});
test("El servicio no pasa de recepción directamente a entrega", () => {
  assert(!serviceTransitions.RECEIVED.includes("DELIVERED"));
  assert(serviceTransitions.READY.includes("DELIVERED"));
  assert.equal(serviceTransitions.DELIVERED.length, 0);
});
test("Contraseñas con salt y verificación resistente a comparación temporal", async () => {
  const a = await hashContrasena("Synthetic-Password-2026");
  const b = await hashContrasena("Synthetic-Password-2026");
  assert.notEqual(a, b);
  assert.equal(await verificarContrasena("Synthetic-Password-2026", a), true);
  assert.equal(await verificarContrasena("Incorrect", a), false);
});
