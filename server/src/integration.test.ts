import { test } from "node:test";
import assert from "node:assert/strict";
import mariadb from "mariadb";
import { randomUUID } from "node:crypto";
import "./config.js";
import { crearAplicacion } from "./app.js";
import { baseDatos, cerrarBaseDatos } from "./db.js";
import { migrar } from "./migrate.js";
import { once } from "node:events";
import { inventoryDefaults } from "@taller/shared";
import { mantenimiento } from "./maintenance.js";
import { resolve } from "node:path";

test(
  "MariaDB: tienda, permisos, concurrencia de stock y servicio completo",
  { skip: process.env.TEST_DATABASE_ENABLED !== "true" },
  async (t) => {
    const testName = "gestion_taller_test_" + randomUUID().replaceAll("-", "");
    if (!["localhost", "127.0.0.1"].includes(process.env.DB_HOST || ""))
      throw new Error("Integración limitada a MariaDB local");
    const admin = await mariadb.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
    });
    await admin.query(
      "CREATE DATABASE `" + testName + "` CHARACTER SET utf8mb4",
    );
    process.env.DB_NAME = testName;
    process.env.BOOTSTRAP_TOKEN = randomUUID() + randomUUID();
    process.env.UPLOAD_DIR = resolve("tmp", testName);
    const server = crearAplicacion().listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address() as { port: number };
    const base = "http://127.0.0.1:" + address.port + "/api/v1";
    t.after(async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await cerrarBaseDatos();
      if (!/^gestion_taller_test_[a-f0-9]{32}$/.test(testName))
        throw new Error("Nombre de pruebas inválido");
      await admin.query("DROP DATABASE `" + testName + "`");
      await admin.end();
    });
    let cookie = "";
    async function request(
      path: string,
      body?: any,
      options: {
        method?: string;
        guest?: boolean;
        key?: string;
        origin?: string;
      } = {},
    ) {
      const response = await fetch(base + path, {
        method: options.method || (body ? "POST" : "GET"),
        headers: {
          "Content-Type": "application/json",
          ...(!options.guest && cookie ? { Cookie: cookie } : {}),
          ...(options.key ? { "Idempotency-Key": options.key } : {}),
          ...(options.origin ? { Origin: options.origin } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const raw = await response.text();
      return {
        status: response.status,
        data: raw ? JSON.parse(raw) : null,
        cookie: response.headers.get("set-cookie"),
      };
    }
    const product = {
      sku: "TEST-1",
      slug: "repuesto-prueba",
      name: "Repuesto de prueba",
      category: "Filtros",
      brand: "Prueba",
      description: "Descripción",
      compatibility: "",
      imageUrl: "",
      unit: "unidad",
      precision: 0,
      price: "20.50",
      published: false,
      featured: false,
      active: true,
    };
    let productId = 0,
      orderId = 0,
      serviceId = 0;
    await t.test(
      "Migraciones recuperables e inicialización sin datos comerciales",
      async () => {
        await migrar();
        await migrar();
        const version = await baseDatos().query("SELECT VERSION() AS v");
        assert.match(version[0].v, /11\.8\.9/);
        const status = await request("/setup/status");
        assert.equal(status.data.initialized, false);
        const setup = await request("/setup", {
          token: process.env.BOOTSTRAP_TOKEN,
          name: "Administrador de pruebas",
          email: "admin@test.invalid",
          password: "Synthetic-Password-2026",
        });
        assert.equal(setup.status, 201);
        assert.equal(
          (
            await request("/setup", {
              token: process.env.BOOTSTRAP_TOKEN,
              name: "Otro",
              email: "other@test.invalid",
              password: "Synthetic-Password-2026",
            })
          ).status,
          409,
        );
      },
    );
    await t.test("Acceso, cookies y protección de origen", async () => {
      assert.equal(
        (await request("/products", undefined, { guest: true })).status,
        401,
      );
      const login = await request("/auth/login", {
        email: "admin@test.invalid",
        password: "Synthetic-Password-2026",
      });
      assert.equal(login.status, 200);
      assert.match(login.cookie || "", /HttpOnly/i);
      cookie = login.cookie!.split(";")[0];
      assert.equal(
        (
          await request("/products", product, {
            origin: "https://evil.invalid",
          })
        ).status,
        403,
      );
    });
    await t.test(
      "Producto en borrador, publicación e ingreso de stock",
      async () => {
        const created = await request("/products", product);
        assert.equal(created.status, 201);
        productId = created.data.id;
        assert.equal(
          (await request("/public/products", undefined, { guest: true })).data
            .items.length,
          0,
        );
        assert.equal(
          (
            await request(
              "/products/" + productId,
              { ...product, published: true },
              { method: "PUT" },
            )
          ).status,
          204,
        );
        const key = randomUUID();
        const input = {
          productId,
          warehouseId: 1,
          quantity: "5",
          kind: "IN",
          reason: "Ingreso sintético",
        };
        assert.equal(
          (await request("/inventory/movements", input, { key })).status,
          204,
        );
        assert.equal(
          (await request("/inventory/movements", input, { key })).status,
          204,
        );
        const item = (
          await request("/public/products", undefined, { guest: true })
        ).data.items[0];
        assert.equal(item.availableMilli, 5000);
        assert(!("password_hash" in item));
        assert(!("cost" in item));
      },
    );
    await t.test(
      "Precio revalidado, reservas y checkout idempotente",
      async () => {
        const input = {
          name: "Comprador de prueba",
          phone: "999999999",
          email: "",
          notes: "",
          items: [{ productId, quantity: "2", expectedPriceCents: 1 }],
        };
        assert.equal(
          (
            await request("/public/checkout", input, {
              guest: true,
              key: randomUUID(),
            })
          ).status,
          409,
        );
        input.items[0].expectedPriceCents = 2050;
        const key = randomUUID();
        const first = await request("/public/checkout", input, {
          guest: true,
          key,
        });
        assert.equal(first.status, 201);
        assert.equal(first.data.totalCents, 4100);
        const second = await request("/public/checkout", input, {
          guest: true,
          key,
        });
        assert.equal(second.data.number, first.data.number);
        orderId = Number(first.data.number.slice(3));
        const item = (await request("/public/products")).data.items[0];
        assert.equal(item.availableMilli, 3000);
      },
    );
    await t.test(
      "Últimas unidades: solo uno de dos pedidos concurrentes reserva stock",
      async () => {
        const input = {
          name: "Comprador concurrente",
          phone: "999999999",
          email: "",
          notes: "",
          items: [{ productId, quantity: "3", expectedPriceCents: 2050 }],
        };
        const responses = await Promise.all([
          request("/public/checkout", input, {
            guest: true,
            key: randomUUID(),
          }),
          request("/public/checkout", input, {
            guest: true,
            key: randomUUID(),
          }),
        ]);
        assert.deepEqual(responses.map((x) => x.status).sort(), [201, 409]);
        const winner = responses.find((x) => x.status === 201)!;
        assert.equal(
          (
            await request(
              "/sales/" + Number(winner.data.number.slice(3)) + "/status",
              { status: "CANCELLED" },
            )
          ).status,
          204,
        );
      },
    );
    await t.test(
      "Confirmación, pago y entrega descuentan una sola vez",
      async () => {
        assert.equal(
          (
            await request("/sales/" + orderId + "/status", {
              status: "CONFIRMED",
            })
          ).status,
          204,
        );
        assert.equal(
          (await request("/sales/" + orderId + "/status", { status: "READY" }))
            .status,
          204,
        );
        assert.equal(
          (
            await request("/sales/" + orderId + "/status", {
              status: "DELIVERED",
            })
          ).status,
          409,
        );
        const paymentKey = randomUUID();
        assert.equal(
          (
            await request(
              "/sales/" + orderId + "/payments",
              { amount: "41.00", reference: "Pago sintético" },
              { key: paymentKey },
            )
          ).status,
          204,
        );
        assert.equal(
          (
            await request(
              "/sales/" + orderId + "/payments",
              { amount: "41.00", reference: "Pago sintético" },
              { key: paymentKey },
            )
          ).status,
          204,
        );
        assert.equal(
          (
            await request("/sales/" + orderId + "/status", {
              status: "DELIVERED",
            })
          ).status,
          204,
        );
        assert.equal(
          (
            await request("/sales/" + orderId + "/status", {
              status: "DELIVERED",
            })
          ).status,
          204,
        );
        const rows = await baseDatos().query(
          "SELECT quantity_milli FROM stock_balances WHERE product_id=?",
          [productId],
        );
        assert.equal(rows[0].quantity_milli, 3000);
      },
    );
    await t.test(
      "Checklist, consumo, verificación y entrega del taller",
      async () => {
        const input = {
          customer: "Cliente prueba",
          document: "",
          phone: "999999999",
          email: "",
          plate: "TST-123",
          brand: "Marca",
          model: "Modelo",
          year: "2026",
          color: "Blanco",
          engine: "",
          vin: "",
          mileage: 5000,
          fuel: "1/2",
          kind: "MP",
          interval: "5000 km",
          request: "Mantenimiento preventivo",
          inventory: inventoryDefaults.map((name) => ({
            name,
            answer: "SI",
            observation: "",
          })),
          damages: "Sin daños declarados",
          tires: "6 mm",
          mats: "Sujetas",
          valuables: "Ninguno",
          authorizedBy: "Cliente prueba",
          authorization: "Autorizo mantenimiento y un filtro de prueba",
          estimatedAt: "",
        };
        const created = await request("/services", input);
        assert.equal(created.status, 201);
        serviceId = created.data.id;
        assert.equal(
          (
            await request(
              "/services/" + serviceId + "/materials",
              {
                productId,
                quantity: "1",
                action: "RESERVE",
              },
              { key: randomUUID() },
            )
          ).status,
          204,
        );
        assert.equal(
          (
            await request("/services/" + serviceId + "/materials", {
              action: "CONSUME",
            })
          ).status,
          204,
        );
        const repeatedConsume = await request(
          "/services/" + serviceId + "/materials",
          { action: "CONSUME" },
        );
        assert.equal(repeatedConsume.status, 409);
        assert.equal(repeatedConsume.data.code, "NO_ACTIVE_RESERVATIONS");
        let work = {
          status: "WORKING",
          workNotes: "MP ejecutado",
          verification: "",
          deliveryNotes: "",
          deliveredTo: "",
        };
        assert.equal(
          (await request("/services/" + serviceId, work, { method: "PUT" }))
            .status,
          204,
        );
        work.status = "VERIFYING";
        assert.equal(
          (await request("/services/" + serviceId, work, { method: "PUT" }))
            .status,
          204,
        );
        work.status = "READY";
        assert.equal(
          (await request("/services/" + serviceId, work, { method: "PUT" }))
            .status,
          400,
        );
        work.verification = "Prueba satisfactoria";
        assert.equal(
          (await request("/services/" + serviceId, work, { method: "PUT" }))
            .status,
          204,
        );
        work = {
          ...work,
          status: "DELIVERED",
          deliveryNotes: "Recibido conforme",
          deliveredTo: "Cliente prueba",
        };
        assert.equal(
          (await request("/services/" + serviceId, work, { method: "PUT" }))
            .status,
          204,
        );
        const rows = await baseDatos().query(
          "SELECT quantity_milli FROM stock_balances WHERE product_id=?",
          [productId],
        );
        assert.equal(rows[0].quantity_milli, 2000);
      },
    );
    await t.test(
      "Devolución, reembolso y pieza instalada no repiten salidas",
      async () => {
        const order = (await request("/sales/" + orderId)).data;
        const line = order.lines[0];
        const v = {
          lineId: line.id,
          warehouseId: 1,
          quantity: "1",
          restock: true,
          reason: "Producto sin uso e inspeccionado",
        };
        const key = randomUUID();
        assert.equal(
          (await request("/sales/" + orderId + "/returns", v, { key })).status,
          204,
        );
        assert.equal(
          (await request("/sales/" + orderId + "/returns", v, { key })).status,
          204,
        );
        assert.equal(
          (
            await request(
              "/sales/" + orderId + "/refunds",
              { amount: "20.50", reference: "Reembolso sintético" },
              { key: randomUUID() },
            )
          ).status,
          204,
        );
        const old = (await request("/services/" + serviceId)).data.snapshot;
        const next = await request("/services", { ...old, plate: "TST-124" });
        assert.equal(next.status, 201);
        assert.equal(
          (
            await request("/services/" + next.data.id + "/sold-materials", {
              salesLineId: line.id,
              quantity: "1",
            })
          ).status,
          204,
        );
        assert.equal(
          (
            await request("/services/" + next.data.id + "/sold-materials", {
              salesLineId: line.id,
              quantity: "1",
            })
          ).status,
          204,
        );
        const sold = (
          await request("/services/" + next.data.id + "/sold-materials")
        ).data;
        assert.equal(sold[0].sale_prefix, "PV");
        assert.equal(
          (
            await request("/sales/" + orderId + "/returns", v, {
              key: randomUUID(),
            })
          ).status,
          400,
        );
        const balance = await baseDatos().query(
          "SELECT quantity_milli FROM stock_balances WHERE product_id=?",
          [productId],
        );
        assert.equal(balance[0].quantity_milli, 3000);
      },
    );
    await t.test(
      "Certificación exige conformidad explícita y conserva snapshot",
      async () => {
        const body = {
          systems: [
            { name: "Motor", result: "NO_INSPECCIONADO", observation: "" },
          ],
          conclusion: "Unidad revisada conforme",
          conditions: "Condiciones de prueba",
          responsible: "Técnico de pruebas",
        };
        assert.equal(
          (await request("/services/" + serviceId + "/certificates", body))
            .status,
          400,
        );
        body.systems[0].result = "OK";
        assert.equal(
          (await request("/services/" + serviceId + "/certificates", body))
            .status,
          201,
        );
        const settings = (await request("/settings")).data;
        assert.equal(
          (
            await request(
              "/settings",
              { ...settings, salePrefix: "PX", name: "Marca cambiada" },
              { method: "PUT" },
            )
          ).status,
          200,
        );
        assert.equal((await request("/settings")).data.salePrefix, "PX");
        const cert = (await request("/services/" + serviceId + "/certificates"))
          .data[0];
        assert.equal(cert.snapshot.workshop.name, "Mi taller");
        assert.equal(
          (
            await request(
              "/settings",
              {
                ...settings,
                inventoryItems: ["Elemento", "elemento"],
              },
              { method: "PUT" },
            )
          ).status,
          400,
        );
        assert.equal(
          (
            await request(
              "/settings",
              { ...settings, inventoryItems: ["Elemento", ""] },
              { method: "PUT" },
            )
          ).status,
          400,
        );
      },
    );
    await t.test(
      "Permisos de técnico impiden precios, pagos y configuración",
      async () => {
        assert.equal(
          (
            await request("/users", {
              name: "Técnico prueba",
              email: "tech@test.invalid",
              password: "Synthetic-Password-2026",
              role: "TECHNICIAN",
            })
          ).status,
          201,
        );
        const adminCookie = cookie;
        const login = await request("/auth/login", {
          email: "tech@test.invalid",
          password: "Synthetic-Password-2026",
        });
        cookie = login.cookie!.split(";")[0];
        const publicSite = await request("/public/site", undefined, {
          guest: true,
        });
        assert.equal(publicSite.status, 200);
        assert.equal(publicSite.data.taxId, undefined);
        assert.equal(publicSite.data.inventoryItems, undefined);
        const staffSettings = await request("/staff/settings");
        assert.equal(staffSettings.status, 200);
        assert.ok(Array.isArray(staffSettings.data.inventoryItems));
        assert.equal(staffSettings.data.taxId, undefined);
        const technicianDashboard = await request("/dashboard");
        assert.equal(technicianDashboard.status, 200);
        assert.equal(technicianDashboard.data.amount, undefined);
        assert.equal(technicianDashboard.data.orders, undefined);
        assert.equal((await request("/settings")).status, 403);
        assert.equal((await request("/products", product)).status, 403);
        assert.equal((await request("/sales")).status, 403);
        assert.equal((await request("/services")).status, 200);
        cookie = adminCookie;
        const adminDashboard = await request("/dashboard");
        assert.equal(adminDashboard.status, 200);
        assert.equal(typeof adminDashboard.data.amount, "number");
        const me = (await request("/auth/me")).data;
        assert.equal(
          (await request("/users/" + me.id + "/active", { active: false }))
            .status,
          400,
        );
        const team = (await request("/users")).data;
        const technician = team.find(
          (u: any) => u.email === "tech@test.invalid",
        );
        assert.equal(
          (
            await request("/users/" + technician.id + "/active", {
              active: false,
            })
          ).status,
          204,
        );
        assert.equal(
          (
            await request("/auth/login", {
              email: "tech@test.invalid",
              password: "Synthetic-Password-2026",
            })
          ).status,
          401,
        );
        assert.equal(
          (
            await request("/users/" + technician.id + "/active", {
              active: true,
            })
          ).status,
          204,
        );
        assert.equal(
          (
            await request("/auth/login", {
              email: "tech@test.invalid",
              password: "Synthetic-Password-2026",
            })
          ).status,
          200,
        );
      },
    );
    await t.test(
      "Transferencias, vencimiento y limpieza idempotente",
      async () => {
        const p = await request("/products", {
          ...product,
          sku: "TEST-2",
          slug: "repuesto-dos",
          published: true,
        });
        assert.equal(p.status, 201);
        const pid = p.data.id;
        const w = await request("/warehouses", {
          name: "Secundario prueba",
          webEnabled: true,
        });
        assert.equal(w.status, 201);
        const warehouseId = w.data.id;
        assert.equal(
          (
            await request(
              "/warehouses/" + warehouseId,
              {
                name: "Secundario renombrado",
                webEnabled: true,
                active: true,
              },
              { method: "PUT" },
            )
          ).status,
          204,
        );
        const listed = (await request("/warehouses")).data.find(
          (x: any) => x.id === warehouseId,
        );
        assert.equal(listed.name, "Secundario renombrado");
        assert.equal(listed.web_enabled, 1);
        assert.equal(listed.active, 1);
        assert.equal(
          (
            await request(
              "/inventory/movements",
              {
                productId: pid,
                warehouseId: 1,
                quantity: "2",
                kind: "IN",
                reason: "Ingreso prueba",
              },
              { key: randomUUID() },
            )
          ).status,
          204,
        );
        assert.equal(
          (
            await request(
              "/inventory/movements",
              {
                productId: pid,
                warehouseId: 1,
                targetWarehouseId: w.data.id,
                quantity: "1",
                kind: "TRANSFER",
                reason: "Traslado prueba",
              },
              { key: randomUUID() },
            )
          ).status,
          204,
        );
        const key = randomUUID();
        const input = {
          name: "Prueba expiración",
          phone: "999999999",
          email: "",
          notes: "",
          items: [{ productId: pid, quantity: "2", expectedPriceCents: 2050 }],
        };
        const o = await request("/public/checkout", input, {
          guest: true,
          key,
        });
        assert.equal(o.status, 201);
        assert.match(o.data.number, /^PX-\d{6}$/);
        const oid = Number(o.data.number.slice(3));
        await baseDatos().query(
          "UPDATE sales_orders SET expires_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE) WHERE id=?",
          [oid],
        );
        await baseDatos().query(
          "UPDATE stock_reservations SET expires_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE) WHERE order_id=?",
          [oid],
        );
        const catalog = (await request("/public/products")).data.items.find(
          (x: any) => x.id === pid,
        );
        assert.equal(catalog.availableMilli, 2000);
        await baseDatos().query(
          "INSERT INTO audit_events(action,entity,created_at) VALUES('OLD_EVENT','test',DATE_SUB(UTC_TIMESTAMP(),INTERVAL 400 DAY))",
        );
        await baseDatos().query(
          "INSERT INTO checkout_requests(idempotency_key,request_hash,created_at) VALUES('old-request',?,DATE_SUB(UTC_TIMESTAMP(),INTERVAL 60 DAY))",
          ["a".repeat(64)],
        );
        const firstRun = await mantenimiento();
        assert.equal(firstRun.expiredOrders, 1);
        assert.ok(firstRun.auditDeleted >= 1);
        assert.ok(firstRun.requestsDeleted >= 1);
        assert.equal(
          (
            await baseDatos().query(
              "SELECT COUNT(*) AS total FROM audit_events WHERE action='OLD_EVENT'",
            )
          )[0].total,
          0,
        );
        assert.equal(
          (
            await baseDatos().query(
              "SELECT COUNT(*) AS total FROM checkout_requests WHERE idempotency_key='old-request'",
            )
          )[0].total,
          0,
        );
        assert.equal((await mantenimiento()).expiredOrders, 0);
        assert.equal((await request("/sales/" + oid)).data.status, "EXPIRED");
        assert.equal(
          (
            await request(
              "/warehouses/" + warehouseId,
              {
                name: "Secundario renombrado",
                webEnabled: true,
                active: false,
              },
              { method: "PUT" },
            )
          ).status,
          204,
        );
        assert.equal(
          (
            await request(
              "/inventory/movements",
              {
                productId: pid,
                warehouseId,
                quantity: "1",
                kind: "IN",
                reason: "Ingreso a almacén inactivo",
              },
              { key: randomUUID() },
            )
          ).status,
          409,
        );
      },
    );
    await t.test(
      "Evidencias privadas y medios públicos tienen acceso diferente",
      async () => {
        const content =
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRZ0AAAAASUVORK5CYII=";
        const privateFile = await request("/attachments", {
          name: "evidencia.png",
          content,
          public: false,
          serviceId,
        });
        assert.equal(privateFile.status, 201);
        const publicRead = await fetch(base + "/media/" + privateFile.data.id);
        assert.equal(publicRead.status, 404);
        const publicFile = await request("/attachments", {
          name: "producto.png",
          content,
          public: true,
        });
        assert.equal(publicFile.status, 201);
        assert.equal(
          (await fetch(base + "/media/" + publicFile.data.id)).status,
          200,
        );
        assert.equal(
          (
            await request("/attachments", {
              name: "falso.png",
              content: Buffer.from("No es PNG").toString("base64"),
              public: true,
            })
          ).status,
          400,
        );
      },
    );
    await t.test(
      "Proveedor e ingreso con documento actualizan stock una sola vez",
      async () => {
        const supplier = await request("/suppliers", {
          name: "Proveedor sintético",
          taxId: "PRUEBA",
          phone: "",
          email: "",
          active: true,
        });
        assert.equal(supplier.status, 201);
        const p = await request("/products", {
          ...product,
          sku: "TEST-RECEIPT",
          slug: "repuesto-ingreso",
        });
        assert.equal(p.status, 201);
        const key = randomUUID();
        const body = {
          supplierId: supplier.data.id,
          warehouseId: 1,
          documentReference: "DOC-PRUEBA-01",
          items: [{ productId: p.data.id, quantity: "3", unitCost: "10.25" }],
        };
        const first = await request("/inventory/receipts", body, { key });
        assert.equal(first.status, 201);
        const second = await request("/inventory/receipts", body, { key });
        assert.equal(first.data.id, second.data.id);
        const rows = await baseDatos().query(
          "SELECT quantity_milli FROM stock_balances WHERE product_id=?",
          [p.data.id],
        );
        assert.equal(rows[0].quantity_milli, 3000);
        assert.equal(
          (await request("/inventory/receipts")).data[0].total_cost_cents,
          3075,
        );
      },
    );
    await t.test(
      "API desconocida responde JSON y logout revoca sesión",
      async () => {
        const missing = await request("/no-existe");
        assert.equal(missing.status, 404);
        assert.equal((await request("/auth/logout", {})).status, 204);
        assert.equal((await request("/auth/me")).status, 401);
      },
    );
  },
);
