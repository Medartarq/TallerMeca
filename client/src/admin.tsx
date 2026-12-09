import { useEffect, useState } from "react";
import { ImageUpload, SaleExtras, ServiceExtras } from "./extensions";
import { Account } from "./account";
import { Directory } from "./directory";
import { Suppliers, ReceiptForm } from "./purchasing";
import {
  LayoutDashboard,
  Package,
  Warehouse,
  ClipboardList,
  ShoppingBag,
  Settings,
  Users,
  ScrollText,
  LogOut,
  ArrowUpRight,
  Plus,
  ArrowLeft,
  Save,
  Check,
  Printer,
  X,
  PanelLeft,
  ArrowRight,
} from "lucide-react";
import {
  fromCents,
  fromMilli,
  inventoryDefaults,
  serviceTransitions,
  type Settings as SiteSettings,
} from "@taller/shared";
import {
  api,
  send,
  useApp,
  useData,
  Link,
  Field,
  Alert,
  Empty,
  Loading,
  Badge,
  money,
  date,
  labels,
  type Product,
  type User,
} from "./lib";

export function Access() {
  const { user, setUser, navigate, settings } = useApp();
  const { data, error } = useData<{ initialized: boolean }>("/setup/status");
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (user) navigate("/app");
  }, [user]);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (data?.initialized) {
        const u = await send("/auth/login", fields);
        setUser(u);
        navigate("/app");
      } else {
        await send("/setup", fields);
        setMessage(
          "Administrador creado. Recarga para iniciar sesión. Retira BOOTSTRAP_TOKEN del entorno.",
        );
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="access">
      <div className="access-story">
        <Link to="/" className="brand light-brand">
          <span className="brand-mark">T</span>
          {settings.name}
        </Link>
        <span className="eyebrow">EL NEGOCIO, CONECTADO.</span>
        <h1>
          Una sola visión.
          <br />
          Todo tu taller.
        </h1>
        <p>
          Servicios, repuestos, almacenes y pedidos en un mismo espacio de
          trabajo.
        </p>
        <Link to="/">
          Volver al sitio <ArrowUpRight size={17} />
        </Link>
      </div>
      <div className="access-form">
        <span className="eyebrow">PANEL DE GESTIÓN</span>
        <h2>
          {data?.initialized
            ? "Bienvenido de nuevo."
            : "Configura tu instalación."}
        </h2>
        <p>
          {data?.initialized
            ? "Ingresa con tu cuenta del taller."
            : "Crea el primer administrador con el token configurado en el servidor."}
        </p>
        <Alert message={error || message} />
        {data && (
          <form onSubmit={submit}>
            {!data.initialized && (
              <>
                <Field label="Token de inicialización">
                  <input name="token" type="password" required minLength={32} />
                </Field>
                <Field label="Nombre">
                  <input name="name" required />
                </Field>
              </>
            )}
            <Field label="Correo electrónico">
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </Field>
            <Field label="Contraseña">
              <input
                name="password"
                type="password"
                autoComplete={
                  data.initialized ? "current-password" : "new-password"
                }
                minLength={data.initialized ? 1 : 12}
                required
              />
            </Field>
            <button className="btn primary" disabled={busy}>
              {busy
                ? "Procesando…"
                : data.initialized
                  ? "Iniciar sesión"
                  : "Crear administrador"}{" "}
              <ArrowRight size={18} />
            </button>
          </form>
        )}
        <small>Acceso exclusivo para personal autorizado.</small>
      </div>
    </div>
  );
}
const nav = [
  ["", "Resumen", LayoutDashboard],
  ["services", "Taller", ClipboardList],
  ["customers", "Clientes", Users],
  ["vehicles", "Vehículos", ClipboardList],
  ["products", "Productos", Package],
  ["inventory", "Almacenes", Warehouse],
  ["suppliers", "Proveedores", Users],
  ["sales", "Pedidos", ShoppingBag],
  ["settings", "Configuración", Settings],
  ["users", "Usuarios", Users],
  ["audit", "Auditoría", ScrollText],
  ["account", "Mi cuenta", Users],
] as const;
export function Admin() {
  const { user, path, navigate, settings, setUser, settingsReady } = useApp();
  const [checking, setChecking] = useState(true),
    [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    api<User>("/auth/me")
      .then(setUser)
      .catch(() => navigate("/acceso"))
      .finally(() => setChecking(false));
  }, []);
  if (checking || !user || !settingsReady) return <Loading />;
  const page = path.replace(/^\/app\/?/, "").split("/")[0];
  const items = nav.filter(
    ([key]) =>
      user.role === "ADMIN" ||
      (!["settings", "users", "audit"].includes(key) &&
        !(
          user.role === "TECHNICIAN" &&
          ["inventory", "sales", "customers", "vehicles", "suppliers"].includes(
            key,
          )
        )),
  );
  return (
    <div className="admin-shell">
      <aside className={"sidebar " + (menu ? "expanded" : "")}>
        <Link to="/app" className="brand">
          {settings.logoUrl ? (
            <img src={settings.logoUrl} alt={settings.name} />
          ) : (
            <span className="brand-mark">{settings.name.slice(0, 1)}</span>
          )}
          <span>
            {settings.name}
            <small>ESPACIO DE TRABAJO</small>
          </span>
        </Link>
        <span className="nav-label">GESTIÓN DEL NEGOCIO</span>
        <nav>
          {items.map(([key, title, Icon]) => (
            <Link
              key={key}
              to={"/app" + (key ? "/" + key : "")}
              className={page === key ? "active" : ""}
            >
              <Icon size={18} />
              {title}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Link to="/">
            Visitar sitio web <ArrowUpRight size={17} />
          </Link>
          <div className="user-block">
            <span className="avatar">{user.name.slice(0, 1)}</span>
            <span>
              <b>{user.name}</b>
              <small>{labels[user.role]}</small>
            </span>
            <button
              className="icon"
              aria-label="Cerrar sesión"
              onClick={async () => {
                await send("/auth/logout", {});
                setUser(null);
                navigate("/acceso");
              }}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <div className="admin-body">
        <header className="admin-top">
          <button
            className="icon mobile"
            aria-label="Navegación"
            onClick={() => setMenu(!menu)}
          >
            <PanelLeft />
          </button>
          <span>
            Tu negocio /{" "}
            <b>{nav.find((x) => x[0] === page)?.[1] || "Detalle"}</b>
          </span>
          <span className="connection-dot">Espacio privado</span>
        </header>
        <main className="admin-main">
          {page === "" ? (
            <Dashboard />
          ) : page === "products" ? (
            <Products />
          ) : page === "inventory" ? (
            <Inventory />
          ) : page === "suppliers" ? (
            <Suppliers />
          ) : page === "services" ? (
            <Services />
          ) : page === "sales" ? (
            <Sales />
          ) : page === "settings" ? (
            <SettingsPage />
          ) : page === "users" ? (
            <UsersPage />
          ) : page === "audit" ? (
            <Audit />
          ) : page === "account" ? (
            <Account />
          ) : page === "customers" || page === "vehicles" ? (
            <Directory key={page} kind={page} />
          ) : (
            <Empty
              title="Página no encontrada"
              description="Selecciona una opción del menú."
            />
          )}
        </main>
        <footer className="admin-footer">
          {settings.name}
          <span>Taller · Repuestos · Comercio</span>
        </footer>
      </div>
    </div>
  );
}
function Heading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}
function Dashboard() {
  const { user, settings } = useApp();
  const { data, error, loading } = useData<any>("/dashboard");
  const { data: services } = useData<any[]>("/services");
  const canSeeSales = user!.role !== "TECHNICIAN";
  const metrics: [string, any, any][] = [
    ["Servicios abiertos", data?.services, ClipboardList],
    ["Productos en catálogo", data?.products, Package],
  ];
  if (canSeeSales)
    metrics.push(
      ["Pedidos activos / entregados", data?.orders, ShoppingBag],
      [
        "Importe de pedidos",
        data ? money(data.amount, settings.currency) : "—",
        ArrowUpRight,
      ],
    );
  return (
    <>
      <Heading
        eyebrow="VISTA GENERAL"
        title={"Buen día, " + user!.name.split(" ")[0] + "."}
        description="El pulso de tu taller, en un solo lugar."
      >
        <span className="today">
          {new Date().toLocaleDateString("es-PE", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </span>
      </Heading>
      <Alert message={error} />
      <div className="metrics">
        {metrics.map(([title, value, Icon]) => (
          <article className="metric" key={title}>
            <span>
              {title}
              <Icon size={19} />
            </span>
            <strong>{loading ? "—" : (value ?? "—")}</strong>
            <small>Datos de esta instalación</small>
          </article>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Actividad del taller</h2>
            <Link to="/app/services">
              Ver expedientes <ArrowUpRight size={16} />
            </Link>
          </div>
          {services?.length ? (
            <table>
              <thead>
                <tr>
                  <th>Expediente</th>
                  <th>Vehículo</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {services.slice(0, 6).map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Link to={"/app/services/" + s.id}>
                        {s.order_prefix || settings.orderPrefix}-
                        {String(s.id).padStart(6, "0")}
                      </Link>
                      <small>{s.customer}</small>
                    </td>
                    <td>
                      <span className="plate">{s.plate}</span>
                    </td>
                    <td>
                      <Badge value={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty
              title="El próximo servicio empieza aquí"
              description="Crea un checklist para registrar la recepción de un vehículo."
            />
          )}
        </section>
        <section className="quick-start">
          <span className="eyebrow">TODO CONECTADO</span>
          <h2>
            Del ingreso
            <br />a la entrega.
          </h2>
          <p>
            Un expediente mantiene juntos los datos del vehículo, el trabajo y
            los materiales.
          </p>
          <Link to="/app/services" className="btn light">
            Abrir el taller <ArrowRight size={17} />
          </Link>
          <div>
            <span>01 Recepción</span>
            <span>02 Trabajo</span>
            <span>03 Entrega</span>
          </div>
        </section>
      </div>
      <section className="shortcuts">
        <Link to="/app/products">
          <Package />
          <span>
            <b>Tu catálogo, en línea</b>
            <small>Configura y publica repuestos</small>
          </span>
          <ArrowUpRight />
        </Link>
        <Link to="/app/inventory">
          <Warehouse />
          <span>
            <b>Cada pieza cuenta</b>
            <small>Revisa existencias y movimientos</small>
          </span>
          <ArrowUpRight />
        </Link>
      </section>
    </>
  );
}
const blankProduct = {
  sku: "",
  slug: "",
  name: "",
  category: "",
  brand: "",
  description: "",
  compatibility: "",
  imageUrl: "",
  unit: "unidad",
  precision: 0,
  price: "0.00",
  published: false,
  featured: false,
  active: true,
};
function Products() {
  const { user, settings } = useApp();
  const [rev, setRev] = useState(0),
    [edit, setEdit] = useState<any>(null),
    [message, setMessage] = useState(""),
    [saving, setSaving] = useState(false),
    [search, setSearch] = useState("");
  const { data, error, loading } = useData<Product[]>("/products", rev);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const { id, priceCents, availableMilli, ...input } = edit;
      await send(
        "/products" + (id ? "/" + id : ""),
        input,
        id ? "PUT" : "POST",
      );
      setEdit(null);
      setRev(rev + 1);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow="CATÁLOGO Y PUBLICACIÓN"
        title="Repuestos que conectan."
        description="Un solo catálogo para la tienda y el taller."
      >
        {user!.role === "ADMIN" && (
          <button
            className="btn primary"
            onClick={() => {
              setMessage("");
              setEdit({ ...blankProduct });
            }}
          >
            <Plus size={18} /> Nuevo producto
          </button>
        )}
      </Heading>
      <Alert message={error} />
      <div className="panel">
        <div className="panel-head">
          <h2>
            Productos <span className="count">{data?.length || 0}</span>
          </h2>
          <input
            aria-label="Buscar productos"
            placeholder="Buscar nombre o SKU…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {loading ? (
          <Loading />
        ) : data?.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Producto / SKU</th>
                  <th>Categoría</th>
                  <th>Precio</th>
                  <th>Stock web libre</th>
                  <th>Publicación</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data
                  .filter((p) =>
                    (p.name + " " + p.sku)
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((p) => (
                    <tr key={p.id}>
                      <td>
                        <b>{p.name}</b>
                        <small>
                          {p.sku} · {p.brand}
                        </small>
                      </td>
                      <td>{p.category}</td>
                      <td>{money(p.priceCents, settings.currency)}</td>
                      <td>
                        {fromMilli(p.availableMilli)} {p.unit}
                      </td>
                      <td>
                        <Badge
                          value={
                            !p.active
                              ? "Inactivo"
                              : p.published
                                ? "Publicado"
                                : "Borrador"
                          }
                        />
                      </td>
                      <td>
                        {user!.role === "ADMIN" && (
                          <button
                            className="text-link"
                            onClick={() => {
                              setMessage("");
                              setEdit({ ...p, price: fromCents(p.priceCents) });
                            }}
                          >
                            Editar
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="Tu catálogo empieza con una pieza"
            description="Crea productos, registra su ingreso al almacén y publícalos cuando estén listos."
          />
        )}
      </div>
      {edit && (
        <div className="modal-backdrop">
          <section className="modal">
            <div className="panel-head">
              <h2>{edit.id ? "Editar producto" : "Nuevo producto"}</h2>
              <button
                className="icon"
                aria-label="Cerrar"
                onClick={() => setEdit(null)}
              >
                <X />
              </button>
            </div>
            <Alert message={message} />
            <form className="form-grid" onSubmit={save}>
              {[
                ["name", "Nombre"],
                ["sku", "SKU único"],
                ["slug", "URL (ej. filtro-aceite)"],
                ["category", "Categoría"],
                ["brand", "Marca"],
                ["unit", "Unidad"],
                ["price", "Precio de venta"],
                ["imageUrl", "Imagen pública (HTTPS)"],
              ].map(([key, title]) => (
                <Field key={key} label={title}>
                  <input
                    required={[
                      "name",
                      "sku",
                      "slug",
                      "category",
                      "unit",
                      "price",
                    ].includes(key)}
                    value={edit[key]}
                    onChange={(e) =>
                      setEdit({ ...edit, [key]: e.target.value })
                    }
                  />
                </Field>
              ))}
              <ImageUpload
                onUploaded={(url) => setEdit({ ...edit, imageUrl: url })}
              />
              <Field label="Decimales de cantidad">
                <select
                  value={edit.precision}
                  onChange={(e) =>
                    setEdit({ ...edit, precision: Number(e.target.value) })
                  }
                >
                  {[0, 1, 2, 3].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label="Descripción">
                <textarea
                  value={edit.description}
                  onChange={(e) =>
                    setEdit({ ...edit, description: e.target.value })
                  }
                />
              </Field>
              <Field label="Compatibilidad declarada">
                <textarea
                  value={edit.compatibility}
                  onChange={(e) =>
                    setEdit({ ...edit, compatibility: e.target.value })
                  }
                />
              </Field>
              <div className="check-row">
                {[
                  ["active", "Activo"],
                  ["published", "Publicado en la web"],
                  ["featured", "Destacado"],
                ].map(([key, title]) => (
                  <label key={key}>
                    <input
                      type="checkbox"
                      checked={edit[key]}
                      onChange={(e) =>
                        setEdit({ ...edit, [key]: e.target.checked })
                      }
                    />
                    {title}
                  </label>
                ))}
              </div>
              <div className="form-end">
                <p>
                  La unidad y precisión se conservan una vez que hay
                  movimientos.
                </p>
                <button className="btn primary" disabled={saving}>
                  <Save size={17} />
                  {saving ? "Guardando…" : "Guardar producto"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
function Inventory() {
  const { user } = useApp();
  const [rev, setRev] = useState(0),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const { data, error } = useData<any>("/inventory", rev);
  const { data: products } = useData<Product[]>("/products", rev);
  const { data: warehouses } = useData<any[]>("/warehouses", rev);
  const [kind, setKind] = useState("IN");
  const [warehouseForm, setWarehouseForm] = useState<{
    id?: number;
    name: string;
    webEnabled: boolean;
    active: boolean;
  } | null>(null);
  async function move(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setBusy(true);
    setMessage("");
    try {
      await send(
        "/inventory/movements",
        {
          ...fields,
          kind,
          productId: Number(fields.productId),
          warehouseId: Number(fields.warehouseId),
          ...(fields.targetWarehouseId
            ? { targetWarehouseId: Number(fields.targetWarehouseId) }
            : {}),
        },
        "POST",
        crypto.randomUUID(),
      );
      setRev(rev + 1);
      form.reset();
      setMessage("Movimiento registrado correctamente.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function saveWarehouse(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!warehouseForm) return;
    setBusy(true);
    setMessage("");
    try {
      if (warehouseForm.id)
        await send(
          "/warehouses/" + warehouseForm.id,
          {
            name: warehouseForm.name,
            webEnabled: warehouseForm.webEnabled,
            active: warehouseForm.active,
          },
          "PUT",
        );
      else
        await send("/warehouses", {
          name: warehouseForm.name,
          webEnabled: warehouseForm.webEnabled,
        });
      setRev(rev + 1);
      setWarehouseForm(null);
      setMessage(warehouseForm.id ? "Almacén actualizado." : "Almacén creado.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function toggleWarehouse(w: any) {
    setBusy(true);
    setMessage("");
    try {
      await send(
        "/warehouses/" + w.id,
        {
          name: w.name,
          webEnabled: Boolean(w.web_enabled),
          active: !w.active,
        },
        "PUT",
      );
      setRev(rev + 1);
      setMessage(w.active ? "Almacén desactivado." : "Almacén activado.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow="CONTROL DE EXISTENCIAS"
        title="Cada repuesto, en su lugar."
        description="Disponibilidad compartida entre pedidos y trabajos del taller."
      />
      {user!.role === "ADMIN" && (
        <ReceiptForm refresh={() => setRev(rev + 1)} />
      )}
      <Alert message={error || message} />
      {user!.role === "ADMIN" && (
        <section className="panel">
          <div className="panel-head">
            <h2>Almacenes</h2>
            <button
              className="text-link"
              onClick={() =>
                setWarehouseForm({
                  name: "",
                  webEnabled: true,
                  active: true,
                })
              }
            >
              <Plus size={16} /> Nuevo almacén
            </button>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Pedidos web</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {warehouses?.map((w) => (
                  <tr key={w.id}>
                    <td>{w.name}</td>
                    <td>{w.web_enabled ? "Sí" : "No"}</td>
                    <td>
                      <span className={"badge " + (w.active ? "green" : "red")}>
                        {w.active ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td>
                      <div className="action-row">
                        <button
                          className="text-link"
                          onClick={() =>
                            setWarehouseForm({
                              id: w.id,
                              name: w.name,
                              webEnabled: Boolean(w.web_enabled),
                              active: Boolean(w.active),
                            })
                          }
                        >
                          Editar
                        </button>
                        <button
                          className="text-link"
                          disabled={busy}
                          onClick={() => toggleWarehouse(w)}
                        >
                          {w.active ? "Desactivar" : "Activar"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {warehouseForm && (
            <form onSubmit={saveWarehouse} className="form-grid stock-form">
              <Field label="Nombre del almacén">
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={warehouseForm.name}
                  onChange={(e) =>
                    setWarehouseForm({
                      ...warehouseForm,
                      name: e.target.value,
                    })
                  }
                />
              </Field>
              <div className="check-row">
                <label>
                  <input
                    type="checkbox"
                    checked={warehouseForm.webEnabled}
                    onChange={(e) =>
                      setWarehouseForm({
                        ...warehouseForm,
                        webEnabled: e.target.checked,
                      })
                    }
                  />
                  Atiende pedidos web
                </label>
                {warehouseForm.id && (
                  <label>
                    <input
                      type="checkbox"
                      checked={warehouseForm.active}
                      onChange={(e) =>
                        setWarehouseForm({
                          ...warehouseForm,
                          active: e.target.checked,
                        })
                      }
                    />
                    Almacén activo
                  </label>
                )}
              </div>
              <div className="action-row">
                <button className="btn primary" disabled={busy}>
                  {warehouseForm.id ? "Guardar almacén" : "Crear almacén"}
                </button>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setWarehouseForm(null)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </section>
      )}
      {user!.role === "ADMIN" && (
        <section className="panel">
          <div className="panel-head">
            <h2>Registrar movimiento</h2>
          </div>
          <form onSubmit={move} className="form-grid stock-form">
            <Field label="Producto">
              <select required name="productId">
                <option value="">Selecciona un SKU</option>
                {products
                  ?.filter((p) => p.active)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} · {p.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Operación">
              <select value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="IN">Ingreso</option>
                <option value="OUT">Salida / ajuste</option>
                <option value="TRANSFER">Transferencia</option>
              </select>
            </Field>
            <Field label="Almacén de origen / ingreso">
              <select required name="warehouseId">
                {warehouses
                  ?.filter((w) => w.active)
                  .map((w) => (
                    <option value={w.id} key={w.id}>
                      {w.name}
                    </option>
                  ))}
              </select>
            </Field>
            {kind === "TRANSFER" && (
              <Field label="Almacén destino">
                <select required name="targetWarehouseId">
                  {warehouses
                    ?.filter((w) => w.active)
                    .map((w) => (
                      <option value={w.id} key={w.id}>
                        {w.name}
                      </option>
                    ))}
                </select>
              </Field>
            )}
            <Field label="Cantidad">
              <input
                name="quantity"
                required
                type="number"
                min="0.001"
                step="0.001"
              />
            </Field>
            <Field label="Motivo / proveedor / documento de entrada">
              <input name="reason" required minLength={3} />
            </Field>
            <button className="btn primary" disabled={busy}>
              {busy ? "Registrando…" : "Registrar movimiento"}
            </button>
          </form>
        </section>
      )}
      <section className="panel">
        <div className="panel-head">
          <h2>Existencias por almacén</h2>
          <span>Físico − reservado = disponible</span>
        </div>
        {data?.balances.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Almacén</th>
                  <th>Físico</th>
                  <th>Reservado</th>
                  <th>Disponible</th>
                </tr>
              </thead>
              <tbody>
                {data.balances.map((x: any) => (
                  <tr key={x.product_id + "-" + x.warehouse_id}>
                    <td>
                      <b>{x.name}</b>
                      <small>{x.sku}</small>
                    </td>
                    <td>{x.warehouse}</td>
                    <td>{fromMilli(x.quantity_milli)}</td>
                    <td>{fromMilli(Number(x.reserved_milli))}</td>
                    <td>
                      <b>
                        {fromMilli(x.quantity_milli - Number(x.reserved_milli))}
                      </b>{" "}
                      {x.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="Aún no hay existencias registradas"
            description="Registra un ingreso para habilitar stock en un almacén."
          />
        )}
      </section>
      <section className="panel">
        <div className="panel-head">
          <h2>Últimos movimientos</h2>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Producto</th>
                <th>Almacén</th>
                <th>Cantidad</th>
                <th>Motivo</th>
              </tr>
            </thead>
            <tbody>
              {data?.movements.map((x: any) => (
                <tr key={x.id}>
                  <td>{date(x.created_at)}</td>
                  <td>{x.name}</td>
                  <td>{x.warehouse}</td>
                  <td>
                    {x.delta_milli > 0 ? "+" : ""}
                    {fromMilli(x.delta_milli)}
                  </td>
                  <td>{x.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
function SettingsPage() {
  const { setSettings } = useApp();
  const { data, error } = useData<SiteSettings>("/settings");
  const [form, setForm] = useState<any>(null),
    [inventoryText, setInventoryText] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data) {
      setForm(data);
      setInventoryText((data.inventoryItems || inventoryDefaults).join("\n"));
    }
  }, [data]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const inventoryItems = inventoryText
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (!inventoryItems.length) {
      setMessage("El inventario debe tener al menos un elemento.");
      return;
    }
    if (inventoryItems.length > 60) {
      setMessage("El inventario admite hasta 60 elementos.");
      return;
    }
    const seen = new Set<string>();
    const duplicated = inventoryItems.find((x) => {
      const key = x.toLowerCase();
      if (seen.has(key)) return true;
      seen.add(key);
      return false;
    });
    if (duplicated) {
      setMessage(`El elemento "${duplicated}" está repetido en el inventario.`);
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const s = await send("/settings", { ...form, inventoryItems }, "PUT");
      setSettings(s);
      setInventoryText(s.inventoryItems.join("\n"));
      setMessage(
        "Configuración actualizada. El sitio y el panel usan la misma identidad.",
      );
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow="IDENTIDAD Y CONTENIDO"
        title="Hazlo tuyo."
        description="Personaliza el negocio, el sitio público y los documentos desde un solo lugar."
      />
      <Alert message={error || message} />
      {form && (
        <form className="panel form-grid" onSubmit={submit}>
          {[
            ["name", "Nombre comercial"],
            ["legalName", "Razón social"],
            ["taxId", "Identificación fiscal"],
            ["address", "Dirección"],
            ["phone", "Teléfono"],
            ["email", "Correo"],
            ["hours", "Horario"],
            ["logoUrl", "Logo (URL HTTPS)"],
            ["primaryColor", "Color principal"],
            ["orderPrefix", "Prefijo de órdenes de servicio"],
            ["salePrefix", "Prefijo de pedidos de venta"],
          ].map(([key, title]) => (
            <Field key={key} label={title}>
              <input
                required={["name", "orderPrefix", "salePrefix"].includes(key)}
                type={key === "primaryColor" ? "color" : "text"}
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </Field>
          ))}
          <Field label="Moneda">
            <select
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
            >
              <option>PEN</option>
              <option>USD</option>
            </select>
          </Field>
          {[
            ["headline", "Titular de Inicio"],
            ["introduction", "Introducción"],
            ["about", "Texto de Nosotros"],
            ["authorizationText", "Texto de autorización"],
            ["deliveryText", "Texto de entrega"],
          ].map(([key, title]) => (
            <Field key={key} label={title}>
              <textarea
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </Field>
          ))}
          <ImageUpload
            onUploaded={(url) => setForm({ ...form, logoUrl: url })}
          />
          <Field label="Inventario de recepción (un elemento por línea)">
            <textarea
              value={inventoryText}
              onChange={(e) => setInventoryText(e.target.value)}
            />
          </Field>
          <div className="form-end">
            <p>La identidad de los documentos anteriores se conserva.</p>
            <button className="btn primary" disabled={busy}>
              <Save size={17} />
              {busy ? "Guardando…" : "Guardar configuración"}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
function UsersPage() {
  const [rev, setRev] = useState(0),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const { data, error } = useData<any[]>("/users", rev);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    setBusy(true);
    try {
      await send("/users", Object.fromEntries(new FormData(f)));
      setRev(rev + 1);
      f.reset();
      setMessage("Usuario creado.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function toggle(u: any) {
    setBusy(true);
    setMessage("");
    try {
      await send("/users/" + u.id + "/active", { active: !u.active });
      setRev(rev + 1);
      setMessage(u.active ? "Usuario desactivado." : "Usuario activado.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow="EQUIPO"
        title="Las personas detrás del servicio."
        description="Acceso por roles, verificado también en el servidor."
      />
      <Alert message={error || message} />
      <form className="panel form-grid" onSubmit={submit}>
        <Field label="Nombre">
          <input name="name" required />
        </Field>
        <Field label="Correo">
          <input name="email" type="email" required />
        </Field>
        <Field label="Contraseña inicial (mínimo 12 caracteres)">
          <input name="password" type="password" required minLength={12} />
        </Field>
        <Field label="Rol">
          <select name="role">
            <option value="ADVISOR">Asesor</option>
            <option value="TECHNICIAN">Técnico</option>
            <option value="ADMIN">Administrador</option>
          </select>
        </Field>
        <button className="btn primary" disabled={busy}>
          Crear usuario
        </button>
      </form>
      <div className="panel">
        <table>
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Correo</th>
              <th>Rol</th>
              <th>Estado</th>
              <th>Acceso</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>{labels[u.role]}</td>
                <td>
                  <span className={"badge " + (u.active ? "green" : "red")}>
                    {u.active ? "Activo" : "Inactivo"}
                  </span>
                </td>
                <td>
                  <button
                    className="text-link"
                    disabled={busy}
                    onClick={() => toggle(u)}
                  >
                    {u.active ? "Desactivar" : "Activar"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
function Audit() {
  const { data, error } = useData<any[]>("/audit");
  return (
    <>
      <Heading
        eyebrow="TRAZABILIDAD"
        title="Cada cambio tiene una historia."
        description="Últimos 200 eventos operativos de la instalación."
      />
      <Alert message={error} />
      <div className="panel table-scroll">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Responsable</th>
              <th>Acción</th>
              <th>Referencia</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((x) => (
              <tr key={x.id}>
                <td>{date(x.created_at)}</td>
                <td>{x.user_name || "Web pública"}</td>
                <td>{x.action}</td>
                <td>
                  {x.entity} #{x.entity_id}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
function Sales() {
  const { path, navigate, settings } = useApp();
  const orderId = path.split("/")[3];
  const [rev, setRev] = useState(0),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const { data, error } = useData<any>(
    orderId ? "/sales/" + orderId : "/sales",
    rev,
  );
  async function action(status: string) {
    setBusy(true);
    setMessage("");
    try {
      await send("/sales/" + orderId + "/status", { status });
      setRev(rev + 1);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function pay(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await send(
        "/sales/" + orderId + "/payments",
        Object.fromEntries(new FormData(e.currentTarget)),
        "POST",
        crypto.randomUUID(),
      );
      setRev(rev + 1);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow="VENTAS Y PEDIDOS"
        title={
          orderId
            ? "Pedido " +
              (data?.sale_prefix || "PV") +
              "-" +
              String(orderId).padStart(6, "0")
            : "Del catálogo a tus manos."
        }
        description="Confirmación, pago manual y retiro en tienda."
      />
      <Alert message={error || message} />
      {orderId ? (
        <>
          <Link to="/app/sales" className="text-link">
            <ArrowLeft size={16} /> Todos los pedidos
          </Link>
          {data && (
            <>
              <section className="panel">
                <div className="panel-head">
                  <h2>{data.customer_name}</h2>
                  <Badge value={data.status} />
                </div>
                <p>
                  {data.phone} · {data.email}
                </p>
                <p>{data.notes}</p>
                <p>Reserva hasta {date(data.expires_at)} · Retiro en tienda</p>
                <table>
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th>Cantidad</th>
                      <th>Precio</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.lines.map((x: any) => (
                      <tr key={x.id}>
                        <td>
                          {x.name}
                          <small>{x.sku}</small>
                        </td>
                        <td>
                          {fromMilli(x.quantity_milli)} {x.unit}
                        </td>
                        <td>{money(x.price_cents, data.currency)}</td>
                        <td>{money(x.total_cents, data.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="totals">
                  <b>Total {money(data.total_cents, data.currency)}</b>
                  <span>Pagado {money(data.payment_cents, data.currency)}</span>
                </div>
                <div className="action-row">
                  {data.status === "PENDING" && (
                    <button
                      className="btn primary"
                      disabled={busy}
                      onClick={() => action("CONFIRMED")}
                    >
                      Confirmar pedido
                    </button>
                  )}
                  {data.status === "CONFIRMED" && (
                    <button
                      className="btn primary"
                      disabled={busy}
                      onClick={() => action("READY")}
                    >
                      Listo para retiro
                    </button>
                  )}
                  {data.status === "READY" && (
                    <button
                      className="btn primary"
                      disabled={busy}
                      onClick={() => action("DELIVERED")}
                    >
                      Entregar y descontar stock
                    </button>
                  )}
                  {!["DELIVERED", "CANCELLED", "EXPIRED"].includes(
                    data.status,
                  ) && (
                    <button
                      className="btn secondary"
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm("¿Cancelar el pedido y liberar sus reservas?")
                        )
                          void action("CANCELLED");
                      }}
                    >
                      Cancelar pedido
                    </button>
                  )}
                </div>
              </section>
              {["CONFIRMED", "READY"].includes(data.status) &&
                data.payment_cents < data.total_cents && (
                  <form className="panel form-grid" onSubmit={pay}>
                    <h2 className="wide">Registrar pago manual</h2>
                    <Field label="Monto">
                      <input
                        name="amount"
                        required
                        type="number"
                        step="0.01"
                        min="0.01"
                        defaultValue={fromCents(
                          data.total_cents - data.payment_cents,
                        )}
                      />
                    </Field>
                    <Field label="Referencia / medio de pago">
                      <input name="reference" required minLength={3} />
                    </Field>
                    <button className="btn primary" disabled={busy}>
                      Registrar pago
                    </button>
                  </form>
                )}
              <div className="panel">
                <h2>Pagos registrados</h2>
                {data.payments.map((p: any) => (
                  <p key={p.id}>
                    {date(p.created_at)} · {p.reference} ·{" "}
                    {money(p.amount_cents, data.currency)}
                  </p>
                ))}
              </div>
              <SaleExtras order={data} refresh={() => setRev(rev + 1)} />
            </>
          )}
        </>
      ) : (
        <section className="panel">
          {data?.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Pedido / cliente</th>
                    <th>Fecha</th>
                    <th>Total</th>
                    <th>Pago</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((o: any) => (
                    <tr
                      key={o.id}
                      className="clickable"
                      onClick={() => navigate("/app/sales/" + o.id)}
                    >
                      <td>
                        <b>
                          {o.sale_prefix || "PV"}-
                          {String(o.id).padStart(6, "0")}
                        </b>
                        <small>{o.customer_name}</small>
                      </td>
                      <td>{date(o.created_at)}</td>
                      <td>
                        {money(o.total_cents, o.currency || settings.currency)}
                      </td>
                      <td>{money(o.payment_cents, o.currency)}</td>
                      <td>
                        <Badge value={o.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title="El próximo pedido llegará aquí"
              description="Publica repuestos con stock disponible para comenzar a recibir pedidos desde la web."
            />
          )}
        </section>
      )}
    </>
  );
}

const serviceBlank = {
  customer: "",
  document: "",
  phone: "",
  email: "",
  plate: "",
  brand: "",
  model: "",
  year: "",
  color: "",
  engine: "",
  vin: "",
  mileage: 0,
  fuel: "1/2",
  kind: "MP",
  interval: "",
  request: "",
  inventory: inventoryDefaults.map((name) => ({
    name,
    answer: "PENDIENTE",
    observation: "",
  })),
  damages: "",
  tires: "",
  mats: "",
  valuables: "",
  authorizedBy: "",
  authorization: "",
  estimatedAt: "",
};
function Services() {
  const { path, navigate, user, settings } = useApp();
  const segment = path.split("/")[3];
  const [rev, setRev] = useState(0),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const { data, error } = useData<any>(
    segment && segment !== "new" ? "/services/" + segment : "/services",
    rev,
  );
  const [form, setForm] = useState<any>(() => {
    try {
      return (
        JSON.parse(
          sessionStorage.getItem("taller-service-draft") || "null",
        ) || {
          ...serviceBlank,
          inventory: (settings.inventoryItems || inventoryDefaults).map(
            (name) => ({ name, answer: "PENDIENTE", observation: "" }),
          ),
          authorization: settings.authorizationText,
        }
      );
    } catch {
      return {
        ...serviceBlank,
        inventory: (settings.inventoryItems || inventoryDefaults).map(
          (name) => ({ name, answer: "PENDIENTE", observation: "" }),
        ),
        authorization: settings.authorizationText,
      };
    }
  });
  const [work, setWork] = useState<any>(null);
  const { data: products } = useData<Product[]>("/products");
  useEffect(() => {
    if (data?.snapshot)
      setWork({
        status: data.status,
        workNotes: data.work_notes,
        verification: data.verification,
        deliveryNotes: data.delivery_notes,
        deliveredTo: data.delivered_to,
      });
  }, [data]);
  useEffect(() => {
    if (segment === "new")
      sessionStorage.setItem("taller-service-draft", JSON.stringify(form));
  }, [form, segment]);
  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await send("/services", form);
      sessionStorage.removeItem("taller-service-draft");
      setRev(rev + 1);
      navigate("/app/services/" + result.id);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await send("/services/" + segment, work, "PUT");
      setRev(rev + 1);
      setMessage("Expediente actualizado.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function material(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    try {
      await send(
        "/services/" + segment + "/materials",
        {
          ...f,
          productId: Number(f.productId),
          action: "RESERVE",
        },
        "POST",
        crypto.randomUUID(),
      );
      setRev(rev + 1);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function materialsAction(action: string) {
    setBusy(true);
    try {
      await send("/services/" + segment + "/materials", { action });
      setRev(rev + 1);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow="TALLER / EXPEDIENTES"
        title={
          segment === "new"
            ? "Todo empieza con el checklist."
            : segment
              ? "Expediente " +
                (data?.workshop?.orderPrefix || settings.orderPrefix) +
                "-" +
                String(segment).padStart(6, "0")
              : "Cada vehículo, su historia."
        }
        description="Recepción, trabajo, materiales y entrega vinculados al mismo expediente."
      >
        {!segment && user!.role !== "TECHNICIAN" && (
          <Link className="btn primary" to="/app/services/new">
            <Plus size={18} /> Nuevo checklist
          </Link>
        )}
      </Heading>
      <Alert message={error || message} />
      {segment === "new" ? (
        <>
          <Link className="text-link" to="/app/services">
            <ArrowLeft size={16} /> Volver
          </Link>
          <form onSubmit={create} className="panel form-grid">
            <h2 className="wide">01 / Cliente y vehículo</h2>
            {[
              ["customer", "Cliente / solicitante"],
              ["document", "Documento"],
              ["phone", "Teléfono"],
              ["email", "Correo"],
              ["plate", "Placa"],
              ["brand", "Marca"],
              ["model", "Modelo"],
              ["year", "Año"],
              ["color", "Color"],
              ["engine", "Motor"],
              ["vin", "VIN / chasis"],
            ].map(([key, title]) => (
              <Field key={key} label={title}>
                <input
                  required={["customer", "plate"].includes(key)}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </Field>
            ))}
            <Field label="Odómetro de ingreso (km)">
              <input
                type="number"
                required
                min="0"
                value={form.mileage}
                onChange={(e) =>
                  setForm({ ...form, mileage: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="Combustible">
              <select
                value={form.fuel}
                onChange={(e) => setForm({ ...form, fuel: e.target.value })}
              >
                {["VACIO", "1/4", "1/2", "3/4", "LLENO"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
            <h2 className="wide">02 / Solicitud y estado de ingreso</h2>
            <Field label="Tipo de atención">
              <select
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value })}
              >
                <option value="MP">Mantenimiento preventivo</option>
                <option value="CORRECTIVO">Correctivo</option>
                <option value="AMBOS">MP y correctivo</option>
                <option value="DIAGNOSTICO">Diagnóstico</option>
              </select>
            </Field>
            <Field label="Intervalo / plan aplicable">
              <input
                value={form.interval}
                onChange={(e) => setForm({ ...form, interval: e.target.value })}
              />
            </Field>
            <Field label="Entrega estimada">
              <input
                type="datetime-local"
                value={form.estimatedAt}
                onChange={(e) =>
                  setForm({ ...form, estimatedAt: e.target.value })
                }
              />
            </Field>
            {[
              ["request", "Requerimientos / síntomas"],
              ["damages", "Daños: zona y marca A / X / O / F"],
              ["tires", "Profundidad de neumáticos por posición (mm)"],
              ["mats", "Estado y sujeción de alfombras"],
              ["valuables", "Objetos declarados"],
            ].map(([key, title]) => (
              <Field key={key} label={title}>
                <textarea
                  required={key === "request"}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </Field>
            ))}
            <h2 className="wide">03 / Inventario recibido</h2>
            <div className="wide inventory-checks">
              {form.inventory.map((item: any, index: number) => (
                <div key={index}>
                  <b>{item.name}</b>
                  <select
                    aria-label={item.name}
                    value={item.answer}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        inventory: form.inventory.map((x: any, i: number) =>
                          i === index ? { ...x, answer: e.target.value } : x,
                        ),
                      })
                    }
                  >
                    <option value="PENDIENTE">Sin revisar</option>
                    <option value="SI">Sí</option>
                    <option value="NO">No</option>
                    <option value="NA">No aplica</option>
                  </select>
                  <input
                    aria-label={"Observación " + item.name}
                    placeholder="Observaciones"
                    value={item.observation}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        inventory: form.inventory.map((x: any, i: number) =>
                          i === index
                            ? { ...x, observation: e.target.value }
                            : x,
                        ),
                      })
                    }
                  />
                </div>
              ))}
            </div>
            <h2 className="wide">04 / Autorización</h2>
            <Field label="Persona que autoriza">
              <input
                required
                value={form.authorizedBy}
                onChange={(e) =>
                  setForm({ ...form, authorizedBy: e.target.value })
                }
              />
            </Field>
            <Field label="Alcance autorizado / evidencia">
              <textarea
                required
                value={form.authorization}
                onChange={(e) =>
                  setForm({ ...form, authorization: e.target.value })
                }
              />
            </Field>
            <div className="form-end">
              <p>
                Se conserva un snapshot de estos datos al confirmar. El borrador
                queda en esta pestaña hasta crear el servicio.
              </p>
              <button className="btn primary" disabled={busy}>
                {busy ? "Creando…" : "Confirmar recepción"} <Check size={17} />
              </button>
            </div>
          </form>
        </>
      ) : segment && data?.snapshot ? (
        <>
          <Link to="/app/services" className="text-link">
            <ArrowLeft size={16} /> Todos los expedientes
          </Link>
          <div className="panel">
            <div className="panel-head">
              <h2>
                <span className="plate">{data.snapshot.plate}</span>{" "}
                {data.snapshot.customer}
              </h2>
              <div className="action-row">
                <Badge value={data.status} />
                <button
                  className="btn secondary"
                  onClick={() => window.print()}
                >
                  <Printer size={16} /> Imprimir A4
                </button>
              </div>
            </div>
            <div className="service-summary">
              <p>
                <b>Vehículo</b>
                {data.snapshot.brand} {data.snapshot.model} ·{" "}
                {data.snapshot.mileage} km
              </p>
              <p>
                <b>Contacto</b>
                {data.snapshot.phone} {data.snapshot.email}
              </p>
              <p>
                <b>Atención</b>
                {data.snapshot.kind} · {data.snapshot.interval}
              </p>
              <p>
                <b>Ingreso</b>
                {date(data.created_at)}
              </p>
            </div>
            <p>
              <b>Solicitud:</b> {data.snapshot.request}
            </p>
            <p>
              <b>Autoriza:</b> {data.snapshot.authorizedBy} ·{" "}
              {data.snapshot.authorization}
            </p>
          </div>
          {work && !["DELIVERED", "CANCELLED"].includes(data.status) && (
            <form className="panel form-grid" onSubmit={save}>
              <h2 className="wide">Trabajo y verificación</h2>
              <Field label="Estado">
                <select
                  value={work.status}
                  onChange={(e) => setWork({ ...work, status: e.target.value })}
                >
                  {[
                    data.status,
                    ...(serviceTransitions[data.status] || []),
                  ].map((s) => (
                    <option key={s} value={s}>
                      {labels[s]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Trabajo / evaluación de correctivos / autorización adicional">
                <textarea
                  value={work.workNotes}
                  onChange={(e) =>
                    setWork({ ...work, workNotes: e.target.value })
                  }
                />
              </Field>
              <Field label="Verificación técnica">
                <textarea
                  value={work.verification}
                  onChange={(e) =>
                    setWork({ ...work, verification: e.target.value })
                  }
                />
              </Field>
              <Field label="Condiciones de entrega / conformidad / pendientes">
                <textarea
                  value={work.deliveryNotes}
                  onChange={(e) =>
                    setWork({ ...work, deliveryNotes: e.target.value })
                  }
                />
              </Field>
              <Field label="Persona que retira">
                <input
                  value={work.deliveredTo}
                  onChange={(e) =>
                    setWork({ ...work, deliveredTo: e.target.value })
                  }
                />
              </Field>
              <button className="btn primary" disabled={busy}>
                <Save size={17} /> Guardar avance
              </button>
            </form>
          )}
          <section className="panel">
            <div className="panel-head">
              <h2>Materiales del servicio</h2>
              <small>Reservas compartidas con la tienda</small>
            </div>
            {user!.role !== "TECHNICIAN" &&
              !["DELIVERED", "CANCELLED"].includes(data.status) && (
                <>
                  <form className="form-grid" onSubmit={material}>
                    <Field label="Repuesto">
                      <select name="productId" required>
                        {products
                          ?.filter((p) => p.active)
                          .map((p) => (
                            <option value={p.id} key={p.id}>
                              {p.sku} · {p.name}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <Field label="Cantidad autorizada">
                      <input
                        name="quantity"
                        required
                        type="number"
                        min="0.001"
                        step="0.001"
                      />
                    </Field>
                    <button className="btn secondary" disabled={busy}>
                      Reservar material
                    </button>
                  </form>
                  <div className="action-row">
                    <button
                      className="btn primary"
                      disabled={busy}
                      onClick={() => materialsAction("CONSUME")}
                    >
                      Consumir reservas
                    </button>
                    <button
                      className="btn secondary"
                      disabled={busy}
                      onClick={() => materialsAction("RELEASE")}
                    >
                      Liberar reservas
                    </button>
                  </div>
                </>
              )}
            <table>
              <thead>
                <tr>
                  <th>Material</th>
                  <th>Cantidad</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {data.materials.map((m: any) => (
                  <tr key={m.id}>
                    <td>{m.name}</td>
                    <td>
                      {fromMilli(m.quantity_milli)} {m.unit}
                    </td>
                    <td>
                      <Badge value={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <ServiceExtras service={data} refresh={() => setRev(rev + 1)} />
          <PrintChecklist service={data} />
        </>
      ) : (
        <section className="panel">
          {data?.length ? (
            <table>
              <thead>
                <tr>
                  <th>Orden / cliente</th>
                  <th>Vehículo</th>
                  <th>Atención</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {data.map((s: any) => (
                  <tr
                    key={s.id}
                    className="clickable"
                    onClick={() => navigate("/app/services/" + s.id)}
                  >
                    <td>
                      <b>
                        {s.order_prefix || settings.orderPrefix}-
                        {String(s.id).padStart(6, "0")}
                      </b>
                      <small>{s.customer}</small>
                    </td>
                    <td>
                      <span className="plate">{s.plate}</span>
                    </td>
                    <td>{s.kind}</td>
                    <td>
                      <Badge value={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty
              title="Todo comienza con una recepción"
              description="Crea el primer checklist para conectar los datos del vehículo con los trabajos y materiales."
            />
          )}
        </section>
      )}
    </>
  );
}
function PrintChecklist({ service: s }: { service: any }) {
  const { settings } = useApp();
  const v = s.snapshot,
    w = s.workshop;
  return (
    <article className="print-sheet">
      <header>
        {w.logoUrl && <img src={w.logoUrl} alt="" />}
        <div>
          <h1>{w.name}</h1>
          <p>
            {w.address} · {w.phone}
          </p>
        </div>
        <div>
          <b>CHECKLIST / ORDEN DE SERVICIO</b>
          <p>
            {w.orderPrefix || settings.orderPrefix}-
            {String(s.id).padStart(6, "0")} · {v.plate}
          </p>
        </div>
      </header>
      <section className="print-grid">
        <div>
          <b>Cliente:</b> {v.customer}
          <br />
          <b>Documento:</b> {v.document}
          <br />
          <b>Contacto:</b> {v.phone} {v.email}
        </div>
        <div>
          <b>Vehículo:</b> {v.brand} {v.model} {v.year}
          <br />
          <b>Motor / VIN:</b> {v.engine} / {v.vin}
          <br />
          <b>Odómetro:</b> {v.mileage} km · Combustible {v.fuel}
        </div>
        <div>
          <b>Recepción:</b> {date(s.created_at)}
          <br />
          <b>Atención:</b> {v.kind} / {v.interval}
          <br />
          <b>Entrega estimada:</b> {v.estimatedAt}
        </div>
      </section>
      <h2>Solicitud y autorización</h2>
      <p>{v.request}</p>
      <p>
        Autoriza {v.authorizedBy}: {v.authorization}
      </p>
      <div className="print-grid two">
        <div>
          <h2>Inventario recibido</h2>
          <table>
            <tbody>
              {v.inventory.map((x: any, i: number) => (
                <tr key={i}>
                  <td>{x.name}</td>
                  <td>{x.answer}</td>
                  <td>{x.observation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h2>Estado de ingreso</h2>
          <p>
            Daños (A arañado / X dañado / O doblado / F faltante): {v.damages}
          </p>
          <p>Neumáticos: {v.tires}</p>
          <p>Alfombras: {v.mats}</p>
          <p>Objetos declarados: {v.valuables}</p>
        </div>
      </div>
      <h2>Trabajo, correctivos y materiales</h2>
      <p>{s.work_notes || "Sin registro"}</p>
      <table>
        <tbody>
          {s.materials.map((m: any) => (
            <tr key={m.id}>
              <td>
                {m.sku} · {m.name}
              </td>
              <td>
                {fromMilli(m.quantity_milli)} {m.unit}
              </td>
              <td>{labels[m.status]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Verificación y entrega</h2>
      <p>{s.verification || "Pendiente"}</p>
      <p>
        {s.delivery_notes || "Entrega pendiente"} · Retira:{" "}
        {s.delivered_to || "—"}
      </p>
      <footer>
        <span>Firma de recepción: __________________</span>
        <span>Firma de entrega: __________________</span>
      </footer>
      <small>
        Estado: {labels[s.status]} ·{" "}
        {s.delivered_at ? date(s.delivered_at) : "Sin entrega registrada"}. Si
        el contenido excede una página, conservar todas las páginas con esta
        referencia.
      </small>
    </article>
  );
}
