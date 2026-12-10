import { useEffect, useState } from "react";
import { SubirImagen, ExtrasVenta, ExtrasServicio } from "./extensions";
import { Cuenta } from "./account";
import { Directorio } from "./directory";
import { Proveedores, FormularioIngreso } from "./purchasing";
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
  enviar,
  useAplicacion,
  useDatos,
  Enlace,
  Campo,
  Aviso,
  Vacio,
  Cargando,
  Insignia,
  dinero,
  fecha,
  etiquetas,
  type Producto,
  type Usuario,
} from "./lib";

export function Acceso() {
  const { usuario, setUsuario, navegar, configuracion } = useAplicacion();
  const { datos, error } = useDatos<{ initialized: boolean }>("/setup/status");
  const [mensaje, setMensaje] = useState(""),
    [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (usuario) navegar("/app");
  }, [usuario]);
  async function enviarFormulario(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true);
    setMensaje("");
    const campos = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (datos?.initialized) {
        const u = await enviar("/auth/login", campos);
        setUsuario(u);
        navegar("/app");
      } else {
        await enviar("/setup", campos);
        setMensaje(
          "Administrador creado. Recarga para iniciar sesión. Retira BOOTSTRAP_TOKEN del entorno.",
        );
      }
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="access">
      <div className="access-story">
        <Enlace destino="/" className="brand light-brand">
          <span className="brand-mark">T</span>
          {configuracion.name}
        </Enlace>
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
        <Enlace destino="/">
          Volver al sitio <ArrowUpRight size={17} />
        </Enlace>
      </div>
      <div className="access-form">
        <span className="eyebrow">PANEL DE GESTIÓN</span>
        <h2>
          {datos?.initialized
            ? "Bienvenido de nuevo."
            : "Configura tu instalación."}
        </h2>
        <p>
          {datos?.initialized
            ? "Ingresa con tu cuenta del taller."
            : "Crea el primer administrador con el token configurado en el servidor."}
        </p>
        <Aviso mensaje={error || mensaje} />
        {datos && (
          <form onSubmit={enviarFormulario}>
            {!datos.initialized && (
              <>
                <Campo etiqueta="Token de inicialización">
                  <input name="token" type="password" required minLength={32} />
                </Campo>
                <Campo etiqueta="Nombre">
                  <input name="name" required />
                </Campo>
              </>
            )}
            <Campo etiqueta="Correo electrónico">
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </Campo>
            <Campo etiqueta="Contraseña">
              <input
                name="password"
                type="password"
                autoComplete={
                  datos.initialized ? "current-password" : "new-password"
                }
                minLength={datos.initialized ? 1 : 12}
                required
              />
            </Campo>
            <button className="btn primary" disabled={ocupado}>
              {ocupado
                ? "Procesando…"
                : datos.initialized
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
const navegacion = [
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
export function Panel() {
  const {
    usuario,
    ruta,
    navegar,
    configuracion,
    setUsuario,
    configuracionLista,
  } = useAplicacion();
  const [verificando, setVerificando] = useState(true),
    [menuAbierto, setMenuAbierto] = useState(false);
  useEffect(() => setMenuAbierto(false), [ruta]);
  useEffect(() => {
    api<Usuario>("/auth/me")
      .then(setUsuario)
      .catch(() => navegar("/acceso"))
      .finally(() => setVerificando(false));
  }, []);
  if (verificando || !usuario || !configuracionLista) return <Cargando />;
  const pagina = ruta.replace(/^\/app\/?/, "").split("/")[0];
  const elementos = navegacion.filter(
    ([clave]) =>
      usuario.role === "ADMIN" ||
      (!["settings", "users", "audit"].includes(clave) &&
        !(
          usuario.role === "TECHNICIAN" &&
          ["inventory", "sales", "customers", "vehicles", "suppliers"].includes(
            clave,
          )
        )),
  );
  return (
    <div className="admin-shell">
      <aside className={"sidebar " + (menuAbierto ? "expanded" : "")}>
        <Enlace destino="/app" className="brand">
          {configuracion.logoUrl ? (
            <img src={configuracion.logoUrl} alt={configuracion.name} />
          ) : (
            <span className="brand-mark">{configuracion.name.slice(0, 1)}</span>
          )}
          <span>
            {configuracion.name}
            <small>ESPACIO DE TRABAJO</small>
          </span>
        </Enlace>
        <span className="nav-label">GESTIÓN DEL NEGOCIO</span>
        <nav>
          {elementos.map(([clave, titulo, Icon]) => (
            <Enlace
              key={clave}
              destino={"/app" + (clave ? "/" + clave : "")}
              className={pagina === clave ? "active" : ""}
            >
              <Icon size={18} />
              {titulo}
            </Enlace>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Enlace destino="/">
            Visitar sitio web <ArrowUpRight size={17} />
          </Enlace>
          <div className="user-block">
            <span className="avatar">{usuario.name.slice(0, 1)}</span>
            <span>
              <b>{usuario.name}</b>
              <small>{etiquetas[usuario.role]}</small>
            </span>
            <button
              className="icon"
              aria-label="Cerrar sesión"
              onClick={async () => {
                await enviar("/auth/logout", {});
                setUsuario(null);
                navegar("/acceso");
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
            onClick={() => setMenuAbierto(!menuAbierto)}
          >
            <PanelLeft />
          </button>
          <span>
            Tu negocio /{" "}
            <b>{navegacion.find((x) => x[0] === pagina)?.[1] || "Detalle"}</b>
          </span>
          <span className="connection-dot">Espacio privado</span>
        </header>
        <main className="admin-main">
          {pagina === "" ? (
            <Resumen />
          ) : pagina === "products" ? (
            <Productos />
          ) : pagina === "inventory" ? (
            <Inventario />
          ) : pagina === "suppliers" ? (
            <Proveedores />
          ) : pagina === "services" ? (
            <Servicios />
          ) : pagina === "sales" ? (
            <Ventas />
          ) : pagina === "settings" ? (
            <Configuracion />
          ) : pagina === "users" ? (
            <Usuarios />
          ) : pagina === "audit" ? (
            <Auditoria />
          ) : pagina === "account" ? (
            <Cuenta />
          ) : pagina === "customers" || pagina === "vehicles" ? (
            <Directorio key={pagina} kind={pagina} />
          ) : (
            <Vacio
              titulo="Página no encontrada"
              descripcion="Selecciona una opción del menú."
            />
          )}
        </main>
        <footer className="admin-footer">
          {configuracion.name}
          <span>Taller · Repuestos · Comercio</span>
        </footer>
      </div>
    </div>
  );
}
function Encabezado({
  sobretitulo: eyebrow,
  titulo,
  descripcion,
  children,
}: {
  sobretitulo: string;
  titulo: string;
  descripcion: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{titulo}</h1>
        <p>{descripcion}</p>
      </div>
      {children}
    </div>
  );
}
function Resumen() {
  const { usuario, configuracion } = useAplicacion();
  const { datos, error, cargando } = useDatos<any>("/dashboard");
  const { datos: servicios } = useDatos<any[]>("/services");
  const puedeVerVentas = usuario!.role !== "TECHNICIAN";
  const indicadores: [string, any, any][] = [
    ["Servicios abiertos", datos?.services, ClipboardList],
    ["Productos en catálogo", datos?.products, Package],
  ];
  if (puedeVerVentas)
    indicadores.push(
      ["Pedidos activos / entregados", datos?.orders, ShoppingBag],
      [
        "Importe de pedidos",
        datos ? dinero(datos.amount, configuracion.currency) : "—",
        ArrowUpRight,
      ],
    );
  return (
    <>
      <Encabezado
        sobretitulo="VISTA GENERAL"
        titulo={"Buen día, " + usuario!.name.split(" ")[0] + "."}
        descripcion="El pulso de tu taller, en un solo lugar."
      >
        <span className="today">
          {new Date().toLocaleDateString("es-PE", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </span>
      </Encabezado>
      <Aviso mensaje={error} />
      <div className="metrics">
        {indicadores.map(([titulo, valor, Icon]) => (
          <article className="metric" key={titulo}>
            <span>
              {titulo}
              <Icon size={19} />
            </span>
            <strong>{cargando ? "—" : (valor ?? "—")}</strong>
            <small>Datos de esta instalación</small>
          </article>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Actividad del taller</h2>
            <Enlace destino="/app/services">
              Ver expedientes <ArrowUpRight size={16} />
            </Enlace>
          </div>
          {servicios?.length ? (
            <table>
              <thead>
                <tr>
                  <th>Expediente</th>
                  <th>Vehículo</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {servicios.slice(0, 6).map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Enlace destino={"/app/services/" + s.id}>
                        {s.order_prefix || configuracion.orderPrefix}-
                        {String(s.id).padStart(6, "0")}
                      </Enlace>
                      <small>{s.customer}</small>
                    </td>
                    <td>
                      <span className="plate">{s.plate}</span>
                    </td>
                    <td>
                      <Insignia valor={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Vacio
              titulo="El próximo servicio empieza aquí"
              descripcion="Crea un checklist para registrar la recepción de un vehículo."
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
          <Enlace destino="/app/services" className="btn light">
            Abrir el taller <ArrowRight size={17} />
          </Enlace>
          <div>
            <span>01 Recepción</span>
            <span>02 Trabajo</span>
            <span>03 Entrega</span>
          </div>
        </section>
      </div>
      <section className="shortcuts">
        <Enlace destino="/app/products">
          <Package />
          <span>
            <b>Tu catálogo, en línea</b>
            <small>Configura y publica repuestos</small>
          </span>
          <ArrowUpRight />
        </Enlace>
        <Enlace destino="/app/inventory">
          <Warehouse />
          <span>
            <b>Cada pieza cuenta</b>
            <small>Revisa existencias y movimientos</small>
          </span>
          <ArrowUpRight />
        </Enlace>
      </section>
    </>
  );
}
const productoVacio = {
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
function Productos() {
  const { usuario, configuracion } = useAplicacion();
  const [revision, setRevision] = useState(0),
    [edicion, setEdicion] = useState<any>(null),
    [mensaje, setMensaje] = useState(""),
    [guardando, setGuardando] = useState(false),
    [busqueda, setBusqueda] = useState("");
  const { datos, error, cargando } = useDatos<Producto[]>(
    "/products",
    revision,
  );
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setMensaje("");
    try {
      const { id, priceCents, availableMilli, ...input } = edicion;
      await enviar(
        "/products" + (id ? "/" + id : ""),
        input,
        id ? "PUT" : "POST",
      );
      setEdicion(null);
      setRevision(revision + 1);
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }
  return (
    <>
      <Encabezado
        sobretitulo="CATÁLOGO Y PUBLICACIÓN"
        titulo="Repuestos que conectan."
        descripcion="Un solo catálogo para la tienda y el taller."
      >
        {usuario!.role === "ADMIN" && (
          <button
            className="btn primary"
            onClick={() => {
              setMensaje("");
              setEdicion({ ...productoVacio });
            }}
          >
            <Plus size={18} /> Nuevo producto
          </button>
        )}
      </Encabezado>
      <Aviso mensaje={error} />
      <div className="panel">
        <div className="panel-head">
          <h2>
            Productos <span className="count">{datos?.length || 0}</span>
          </h2>
          <input
            aria-label="Buscar productos"
            placeholder="Buscar nombre o SKU…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        {cargando ? (
          <Cargando />
        ) : datos?.length ? (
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
                {datos
                  .filter((p) =>
                    (p.name + " " + p.sku)
                      .toLowerCase()
                      .includes(busqueda.toLowerCase()),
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
                      <td>{dinero(p.priceCents, configuracion.currency)}</td>
                      <td>
                        {fromMilli(p.availableMilli)} {p.unit}
                      </td>
                      <td>
                        <Insignia
                          valor={
                            !p.active
                              ? "Inactivo"
                              : p.published
                                ? "Publicado"
                                : "Borrador"
                          }
                        />
                      </td>
                      <td>
                        {usuario!.role === "ADMIN" && (
                          <button
                            className="text-link"
                            onClick={() => {
                              setMensaje("");
                              setEdicion({
                                ...p,
                                price: fromCents(p.priceCents),
                              });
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
          <Vacio
            titulo="Tu catálogo empieza con una pieza"
            descripcion="Crea productos, registra su ingreso al almacén y publícalos cuando estén listos."
          />
        )}
      </div>
      {edicion && (
        <div className="modal-backdrop">
          <section className="modal">
            <div className="panel-head">
              <h2>{edicion.id ? "Editar producto" : "Nuevo producto"}</h2>
              <button
                className="icon"
                aria-label="Cerrar"
                onClick={() => setEdicion(null)}
              >
                <X />
              </button>
            </div>
            <Aviso mensaje={mensaje} />
            <form className="form-grid" onSubmit={guardar}>
              {[
                ["name", "Nombre"],
                ["sku", "SKU único"],
                ["slug", "URL (ej. filtro-aceite)"],
                ["category", "Categoría"],
                ["brand", "Marca"],
                ["unit", "Unidad"],
                ["price", "Precio de venta"],
                ["imageUrl", "Imagen pública (HTTPS)"],
              ].map(([clave, titulo]) => (
                <Campo key={clave} etiqueta={titulo}>
                  <input
                    required={[
                      "name",
                      "sku",
                      "slug",
                      "category",
                      "unit",
                      "price",
                    ].includes(clave)}
                    value={edicion[clave]}
                    onChange={(e) =>
                      setEdicion({ ...edicion, [clave]: e.target.value })
                    }
                  />
                </Campo>
              ))}
              <SubirImagen
                alSubir={(url) => setEdicion({ ...edicion, imageUrl: url })}
              />
              <Campo etiqueta="Decimales de cantidad">
                <select
                  value={edicion.precision}
                  onChange={(e) =>
                    setEdicion({
                      ...edicion,
                      precision: Number(e.target.value),
                    })
                  }
                >
                  {[0, 1, 2, 3].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Descripción">
                <textarea
                  value={edicion.description}
                  onChange={(e) =>
                    setEdicion({ ...edicion, description: e.target.value })
                  }
                />
              </Campo>
              <Campo etiqueta="Compatibilidad declarada">
                <textarea
                  value={edicion.compatibility}
                  onChange={(e) =>
                    setEdicion({ ...edicion, compatibility: e.target.value })
                  }
                />
              </Campo>
              <div className="check-row">
                {[
                  ["active", "Activo"],
                  ["published", "Publicado en la web"],
                  ["featured", "Destacado"],
                ].map(([clave, titulo]) => (
                  <label key={clave}>
                    <input
                      type="checkbox"
                      checked={edicion[clave]}
                      onChange={(e) =>
                        setEdicion({ ...edicion, [clave]: e.target.checked })
                      }
                    />
                    {titulo}
                  </label>
                ))}
              </div>
              <div className="form-end">
                <p>
                  La unidad y precisión se conservan una vez que hay
                  movimientos.
                </p>
                <button className="btn primary" disabled={guardando}>
                  <Save size={17} />
                  {guardando ? "Guardando…" : "Guardar producto"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
function Inventario() {
  const { usuario } = useAplicacion();
  const [revision, setRevision] = useState(0),
    [mensaje, setMensaje] = useState(""),
    [ocupado, setOcupado] = useState(false);
  const { datos, error } = useDatos<any>("/inventory", revision);
  const { datos: productos } = useDatos<Producto[]>("/products", revision);
  const { datos: almacenes } = useDatos<any[]>("/warehouses", revision);
  const [tipo, setTipo] = useState("IN");
  const [formularioAlmacen, setFormularioAlmacen] = useState<{
    id?: number;
    name: string;
    webEnabled: boolean;
    active: boolean;
  } | null>(null);
  async function mover(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = e.currentTarget;
    const campos = Object.fromEntries(new FormData(formulario));
    setOcupado(true);
    setMensaje("");
    try {
      await enviar(
        "/inventory/movements",
        {
          ...campos,
          kind: tipo,
          productId: Number(campos.productId),
          warehouseId: Number(campos.warehouseId),
          ...(campos.targetWarehouseId
            ? { targetWarehouseId: Number(campos.targetWarehouseId) }
            : {}),
        },
        "POST",
        crypto.randomUUID(),
      );
      setRevision(revision + 1);
      formulario.reset();
      setMensaje("Movimiento registrado correctamente.");
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  async function guardarAlmacen(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!formularioAlmacen) return;
    setOcupado(true);
    setMensaje("");
    try {
      if (formularioAlmacen.id)
        await enviar(
          "/warehouses/" + formularioAlmacen.id,
          {
            name: formularioAlmacen.name,
            webEnabled: formularioAlmacen.webEnabled,
            active: formularioAlmacen.active,
          },
          "PUT",
        );
      else
        await enviar("/warehouses", {
          name: formularioAlmacen.name,
          webEnabled: formularioAlmacen.webEnabled,
        });
      setRevision(revision + 1);
      setFormularioAlmacen(null);
      setMensaje(
        formularioAlmacen.id ? "Almacén actualizado." : "Almacén creado.",
      );
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  async function alternarAlmacen(w: any) {
    setOcupado(true);
    setMensaje("");
    try {
      await enviar(
        "/warehouses/" + w.id,
        {
          name: w.name,
          webEnabled: Boolean(w.web_enabled),
          active: !w.active,
        },
        "PUT",
      );
      setRevision(revision + 1);
      setMensaje(w.active ? "Almacén desactivado." : "Almacén activado.");
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <>
      <Encabezado
        sobretitulo="CONTROL DE EXISTENCIAS"
        titulo="Cada repuesto, en su lugar."
        descripcion="Disponibilidad compartida entre pedidos y trabajos del taller."
      />
      {usuario!.role === "ADMIN" && (
        <FormularioIngreso recargar={() => setRevision(revision + 1)} />
      )}
      <Aviso mensaje={error || mensaje} />
      {usuario!.role === "ADMIN" && (
        <section className="panel">
          <div className="panel-head">
            <h2>Almacenes</h2>
            <button
              className="text-link"
              onClick={() =>
                setFormularioAlmacen({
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
                {almacenes?.map((w) => (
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
                            setFormularioAlmacen({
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
                          disabled={ocupado}
                          onClick={() => alternarAlmacen(w)}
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
          {formularioAlmacen && (
            <form onSubmit={guardarAlmacen} className="form-grid stock-form">
              <Campo etiqueta="Nombre del almacén">
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={formularioAlmacen.name}
                  onChange={(e) =>
                    setFormularioAlmacen({
                      ...formularioAlmacen,
                      name: e.target.value,
                    })
                  }
                />
              </Campo>
              <div className="check-row">
                <label>
                  <input
                    type="checkbox"
                    checked={formularioAlmacen.webEnabled}
                    onChange={(e) =>
                      setFormularioAlmacen({
                        ...formularioAlmacen,
                        webEnabled: e.target.checked,
                      })
                    }
                  />
                  Atiende pedidos web
                </label>
                {formularioAlmacen.id && (
                  <label>
                    <input
                      type="checkbox"
                      checked={formularioAlmacen.active}
                      onChange={(e) =>
                        setFormularioAlmacen({
                          ...formularioAlmacen,
                          active: e.target.checked,
                        })
                      }
                    />
                    Almacén activo
                  </label>
                )}
              </div>
              <div className="action-row">
                <button className="btn primary" disabled={ocupado}>
                  {formularioAlmacen.id ? "Guardar almacén" : "Crear almacén"}
                </button>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setFormularioAlmacen(null)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </section>
      )}
      {usuario!.role === "ADMIN" && (
        <section className="panel">
          <div className="panel-head">
            <h2>Registrar movimiento</h2>
          </div>
          <form onSubmit={mover} className="form-grid stock-form">
            <Campo etiqueta="Producto">
              <select required name="productId">
                <option value="">Selecciona un SKU</option>
                {productos
                  ?.filter((p) => p.active)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} · {p.name}
                    </option>
                  ))}
              </select>
            </Campo>
            <Campo etiqueta="Operación">
              <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
                <option value="IN">Ingreso</option>
                <option value="OUT">Salida / ajuste</option>
                <option value="TRANSFER">Transferencia</option>
              </select>
            </Campo>
            <Campo etiqueta="Almacén de origen / ingreso">
              <select required name="warehouseId">
                {almacenes
                  ?.filter((w) => w.active)
                  .map((w) => (
                    <option value={w.id} key={w.id}>
                      {w.name}
                    </option>
                  ))}
              </select>
            </Campo>
            {tipo === "TRANSFER" && (
              <Campo etiqueta="Almacén destino">
                <select required name="targetWarehouseId">
                  {almacenes
                    ?.filter((w) => w.active)
                    .map((w) => (
                      <option value={w.id} key={w.id}>
                        {w.name}
                      </option>
                    ))}
                </select>
              </Campo>
            )}
            <Campo etiqueta="Cantidad">
              <input
                name="quantity"
                required
                type="number"
                min="0.001"
                step="0.001"
              />
            </Campo>
            <Campo etiqueta="Motivo / proveedor / documento de entrada">
              <input name="reason" required minLength={3} />
            </Campo>
            <button className="btn primary" disabled={ocupado}>
              {ocupado ? "Registrando…" : "Registrar movimiento"}
            </button>
          </form>
        </section>
      )}
      <section className="panel">
        <div className="panel-head">
          <h2>Existencias por almacén</h2>
          <span>Físico − reservado = disponible</span>
        </div>
        {datos?.balances.length ? (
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
                {datos.balances.map((x: any) => (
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
          <Vacio
            titulo="Aún no hay existencias registradas"
            descripcion="Registra un ingreso para habilitar stock en un almacén."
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
              {datos?.movements.map((x: any) => (
                <tr key={x.id}>
                  <td>{fecha(x.created_at)}</td>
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
function Configuracion() {
  const { setConfiguracion } = useAplicacion();
  const { datos, error } = useDatos<SiteSettings>("/settings");
  const [formulario, setFormulario] = useState<any>(null),
    [textoInventario, setTextoInventario] = useState(""),
    [mensaje, setMensaje] = useState(""),
    [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (datos) {
      setFormulario(datos);
      setTextoInventario(
        (datos.inventoryItems || inventoryDefaults).join("\n"),
      );
    }
  }, [datos]);
  async function enviarFormulario(e: React.FormEvent) {
    e.preventDefault();
    const articulosInventario = textoInventario
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (!articulosInventario.length) {
      setMensaje("El inventario debe tener al menos un elemento.");
      return;
    }
    if (articulosInventario.length > 60) {
      setMensaje("El inventario admite hasta 60 elementos.");
      return;
    }
    const vistos = new Set<string>();
    const duplicados = articulosInventario.find((x) => {
      const clave = x.toLowerCase();
      if (vistos.has(clave)) return true;
      vistos.add(clave);
      return false;
    });
    if (duplicados) {
      setMensaje(`El elemento "${duplicados}" está repetido en el inventario.`);
      return;
    }
    setOcupado(true);
    setMensaje("");
    try {
      const s = await enviar(
        "/settings",
        { ...formulario, inventoryItems: articulosInventario },
        "PUT",
      );
      setConfiguracion(s);
      setTextoInventario(s.inventoryItems.join("\n"));
      setMensaje(
        "Configuración actualizada. El sitio y el panel usan la misma identidad.",
      );
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <>
      <Encabezado
        sobretitulo="IDENTIDAD Y CONTENIDO"
        titulo="Hazlo tuyo."
        descripcion="Personaliza el negocio, el sitio público y los documentos desde un solo lugar."
      />
      <Aviso mensaje={error || mensaje} />
      {formulario && (
        <form className="panel form-grid" onSubmit={enviarFormulario}>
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
          ].map(([clave, titulo]) => (
            <Campo key={clave} etiqueta={titulo}>
              <input
                required={["name", "orderPrefix", "salePrefix"].includes(clave)}
                type={clave === "primaryColor" ? "color" : "text"}
                value={formulario[clave]}
                onChange={(e) =>
                  setFormulario({ ...formulario, [clave]: e.target.value })
                }
              />
            </Campo>
          ))}
          <Campo etiqueta="Moneda">
            <select
              value={formulario.currency}
              onChange={(e) =>
                setFormulario({ ...formulario, currency: e.target.value })
              }
            >
              <option>PEN</option>
              <option>USD</option>
            </select>
          </Campo>
          {[
            ["headline", "Titular de Inicio"],
            ["introduction", "Introducción"],
            ["about", "Texto de Nosotros"],
            ["authorizationText", "Texto de autorización"],
            ["deliveryText", "Texto de entrega"],
          ].map(([clave, titulo]) => (
            <Campo key={clave} etiqueta={titulo}>
              <textarea
                value={formulario[clave]}
                onChange={(e) =>
                  setFormulario({ ...formulario, [clave]: e.target.value })
                }
              />
            </Campo>
          ))}
          <SubirImagen
            alSubir={(url) => setFormulario({ ...formulario, logoUrl: url })}
          />
          <Campo etiqueta="Inventario de recepción (un elemento por línea)">
            <textarea
              value={textoInventario}
              onChange={(e) => setTextoInventario(e.target.value)}
            />
          </Campo>
          <div className="form-end">
            <p>La identidad de los documentos anteriores se conserva.</p>
            <button className="btn primary" disabled={ocupado}>
              <Save size={17} />
              {ocupado ? "Guardando…" : "Guardar configuración"}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
function Usuarios() {
  const [revision, setRevision] = useState(0),
    [mensaje, setMensaje] = useState(""),
    [ocupado, setOcupado] = useState(false);
  const { datos, error } = useDatos<any[]>("/users", revision);
  async function enviarFormulario(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    setOcupado(true);
    try {
      await enviar("/users", Object.fromEntries(new FormData(f)));
      setRevision(revision + 1);
      f.reset();
      setMensaje("Usuario creado.");
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  async function alternar(u: any) {
    setOcupado(true);
    setMensaje("");
    try {
      await enviar("/users/" + u.id + "/active", { active: !u.active });
      setRevision(revision + 1);
      setMensaje(u.active ? "Usuario desactivado." : "Usuario activado.");
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <>
      <Encabezado
        sobretitulo="EQUIPO"
        titulo="Las personas detrás del servicio."
        descripcion="Acceso por roles, verificado también en el servidor."
      />
      <Aviso mensaje={error || mensaje} />
      <form className="panel form-grid" onSubmit={enviarFormulario}>
        <Campo etiqueta="Nombre">
          <input name="name" required />
        </Campo>
        <Campo etiqueta="Correo">
          <input name="email" type="email" required />
        </Campo>
        <Campo etiqueta="Contraseña inicial (mínimo 12 caracteres)">
          <input name="password" type="password" required minLength={12} />
        </Campo>
        <Campo etiqueta="Rol">
          <select name="role">
            <option value="ADVISOR">Asesor</option>
            <option value="TECHNICIAN">Técnico</option>
            <option value="ADMIN">Administrador</option>
          </select>
        </Campo>
        <button className="btn primary" disabled={ocupado}>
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
            {datos?.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>{etiquetas[u.role]}</td>
                <td>
                  <span className={"badge " + (u.active ? "green" : "red")}>
                    {u.active ? "Activo" : "Inactivo"}
                  </span>
                </td>
                <td>
                  <button
                    className="text-link"
                    disabled={ocupado}
                    onClick={() => alternar(u)}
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
function Auditoria() {
  const { datos, error } = useDatos<any[]>("/audit");
  return (
    <>
      <Encabezado
        sobretitulo="TRAZABILIDAD"
        titulo="Cada cambio tiene una historia."
        descripcion="Últimos 200 eventos operativos de la instalación."
      />
      <Aviso mensaje={error} />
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
            {datos?.map((x) => (
              <tr key={x.id}>
                <td>{fecha(x.created_at)}</td>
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
function Ventas() {
  const { ruta, navegar, configuracion } = useAplicacion();
  const idPedido = ruta.split("/")[3];
  const [revision, setRevision] = useState(0),
    [mensaje, setMensaje] = useState(""),
    [ocupado, setOcupado] = useState(false);
  const { datos, error } = useDatos<any>(
    idPedido ? "/sales/" + idPedido : "/sales",
    revision,
  );
  async function accion(estado: string) {
    setOcupado(true);
    setMensaje("");
    try {
      await enviar("/sales/" + idPedido + "/status", { status: estado });
      setRevision(revision + 1);
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  async function pagar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true);
    setMensaje("");
    try {
      await enviar(
        "/sales/" + idPedido + "/payments",
        Object.fromEntries(new FormData(e.currentTarget)),
        "POST",
        crypto.randomUUID(),
      );
      setRevision(revision + 1);
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <>
      <Encabezado
        sobretitulo="VENTAS Y PEDIDOS"
        titulo={
          idPedido
            ? "Pedido " +
              (datos?.sale_prefix || "PV") +
              "-" +
              String(idPedido).padStart(6, "0")
            : "Del catálogo a tus manos."
        }
        descripcion="Confirmación, pago manual y retiro en tienda."
      />
      <Aviso mensaje={error || mensaje} />
      {idPedido ? (
        <>
          <Enlace destino="/app/sales" className="text-link">
            <ArrowLeft size={16} /> Todos los pedidos
          </Enlace>
          {datos && (
            <>
              <section className="panel">
                <div className="panel-head">
                  <h2>{datos.customer_name}</h2>
                  <Insignia valor={datos.status} />
                </div>
                <p>
                  {datos.phone} · {datos.email}
                </p>
                <p>{datos.notes}</p>
                <p>
                  Reserva hasta {fecha(datos.expires_at)} · Retiro en tienda
                </p>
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
                    {datos.lines.map((x: any) => (
                      <tr key={x.id}>
                        <td>
                          {x.name}
                          <small>{x.sku}</small>
                        </td>
                        <td>
                          {fromMilli(x.quantity_milli)} {x.unit}
                        </td>
                        <td>{dinero(x.price_cents, datos.currency)}</td>
                        <td>{dinero(x.total_cents, datos.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="totals">
                  <b>Total {dinero(datos.total_cents, datos.currency)}</b>
                  <span>
                    Pagado {dinero(datos.payment_cents, datos.currency)}
                  </span>
                </div>
                <div className="action-row">
                  {datos.status === "PENDING" && (
                    <button
                      className="btn primary"
                      disabled={ocupado}
                      onClick={() => accion("CONFIRMED")}
                    >
                      Confirmar pedido
                    </button>
                  )}
                  {datos.status === "CONFIRMED" && (
                    <button
                      className="btn primary"
                      disabled={ocupado}
                      onClick={() => accion("READY")}
                    >
                      Listo para retiro
                    </button>
                  )}
                  {datos.status === "READY" && (
                    <button
                      className="btn primary"
                      disabled={ocupado}
                      onClick={() => accion("DELIVERED")}
                    >
                      Entregar y descontar stock
                    </button>
                  )}
                  {!["DELIVERED", "CANCELLED", "EXPIRED"].includes(
                    datos.status,
                  ) && (
                    <button
                      className="btn secondary"
                      disabled={ocupado}
                      onClick={() => {
                        if (
                          confirm("¿Cancelar el pedido y liberar sus reservas?")
                        )
                          void accion("CANCELLED");
                      }}
                    >
                      Cancelar pedido
                    </button>
                  )}
                </div>
              </section>
              {["CONFIRMED", "READY"].includes(datos.status) &&
                datos.payment_cents < datos.total_cents && (
                  <form className="panel form-grid" onSubmit={pagar}>
                    <h2 className="wide">Registrar pago manual</h2>
                    <Campo etiqueta="Monto">
                      <input
                        name="amount"
                        required
                        type="number"
                        step="0.01"
                        min="0.01"
                        defaultValue={fromCents(
                          datos.total_cents - datos.payment_cents,
                        )}
                      />
                    </Campo>
                    <Campo etiqueta="Referencia / medio de pago">
                      <input name="reference" required minLength={3} />
                    </Campo>
                    <button className="btn primary" disabled={ocupado}>
                      Registrar pago
                    </button>
                  </form>
                )}
              <div className="panel">
                <h2>Pagos registrados</h2>
                {datos.payments.map((p: any) => (
                  <p key={p.id}>
                    {fecha(p.created_at)} · {p.reference} ·{" "}
                    {dinero(p.amount_cents, datos.currency)}
                  </p>
                ))}
              </div>
              <ExtrasVenta
                pedido={datos}
                recargar={() => setRevision(revision + 1)}
              />
            </>
          )}
        </>
      ) : (
        <section className="panel">
          {datos?.length ? (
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
                  {datos.map((o: any) => (
                    <tr
                      key={o.id}
                      className="clickable"
                      onClick={() => navegar("/app/sales/" + o.id)}
                    >
                      <td>
                        <b>
                          {o.sale_prefix || "PV"}-
                          {String(o.id).padStart(6, "0")}
                        </b>
                        <small>{o.customer_name}</small>
                      </td>
                      <td>{fecha(o.created_at)}</td>
                      <td>
                        {dinero(
                          o.total_cents,
                          o.currency || configuracion.currency,
                        )}
                      </td>
                      <td>{dinero(o.payment_cents, o.currency)}</td>
                      <td>
                        <Insignia valor={o.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Vacio
              titulo="El próximo pedido llegará aquí"
              descripcion="Publica repuestos con stock disponible para comenzar a recibir pedidos desde la web."
            />
          )}
        </section>
      )}
    </>
  );
}

const servicioVacio = {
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
  inventory: inventoryDefaults.map((nombre) => ({
    name: nombre,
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
function Servicios() {
  const { ruta, navegar, usuario, configuracion } = useAplicacion();
  const segmento = ruta.split("/")[3];
  const [revision, setRevision] = useState(0),
    [mensaje, setMensaje] = useState(""),
    [ocupado, setOcupado] = useState(false);
  const { datos, error } = useDatos<any>(
    segmento && segmento !== "new" ? "/services/" + segmento : "/services",
    revision,
  );
  const [formulario, setFormulario] = useState<any>(() => {
    try {
      return (
        JSON.parse(
          sessionStorage.getItem("taller-service-draft") || "null",
        ) || {
          ...servicioVacio,
          inventory: (configuracion.inventoryItems || inventoryDefaults).map(
            (nombre) => ({
              name: nombre,
              answer: "PENDIENTE",
              observation: "",
            }),
          ),
          authorization: configuracion.authorizationText,
        }
      );
    } catch {
      return {
        ...servicioVacio,
        inventory: (configuracion.inventoryItems || inventoryDefaults).map(
          (nombre) => ({ name: nombre, answer: "PENDIENTE", observation: "" }),
        ),
        authorization: configuracion.authorizationText,
      };
    }
  });
  const [trabajo, setTrabajo] = useState<any>(null);
  const { datos: products } = useDatos<Producto[]>("/products");
  useEffect(() => {
    if (datos?.snapshot)
      setTrabajo({
        status: datos.status,
        workNotes: datos.work_notes,
        verification: datos.verification,
        deliveryNotes: datos.delivery_notes,
        deliveredTo: datos.delivered_to,
      });
  }, [datos]);
  useEffect(() => {
    if (segmento === "new")
      sessionStorage.setItem(
        "taller-service-draft",
        JSON.stringify(formulario),
      );
  }, [formulario, segmento]);
  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setMensaje("");
    try {
      const resultado = await enviar("/services", formulario);
      sessionStorage.removeItem("taller-service-draft");
      setRevision(revision + 1);
      navegar("/app/services/" + resultado.id);
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setMensaje("");
    try {
      await enviar("/services/" + segmento, trabajo, "PUT");
      setRevision(revision + 1);
      setMensaje("Expediente actualizado.");
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  async function material(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    setOcupado(true);
    try {
      await enviar(
        "/services/" + segmento + "/materials",
        {
          ...f,
          productId: Number(f.productId),
          action: "RESERVE",
        },
        "POST",
        crypto.randomUUID(),
      );
      setRevision(revision + 1);
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  async function accionMateriales(accion: string) {
    setOcupado(true);
    try {
      await enviar("/services/" + segmento + "/materials", { action: accion });
      setRevision(revision + 1);
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <>
      <Encabezado
        sobretitulo="TALLER / EXPEDIENTES"
        titulo={
          segmento === "new"
            ? "Todo empieza con el checklist."
            : segmento
              ? "Expediente " +
                (datos?.workshop?.orderPrefix || configuracion.orderPrefix) +
                "-" +
                String(segmento).padStart(6, "0")
              : "Cada vehículo, su historia."
        }
        descripcion="Recepción, trabajo, materiales y entrega vinculados al mismo expediente."
      >
        {!segmento && usuario!.role !== "TECHNICIAN" && (
          <Enlace className="btn primary" destino="/app/services/new">
            <Plus size={18} /> Nuevo checklist
          </Enlace>
        )}
      </Encabezado>
      <Aviso mensaje={error || mensaje} />
      {segmento === "new" ? (
        <>
          <Enlace className="text-link" destino="/app/services">
            <ArrowLeft size={16} /> Volver
          </Enlace>
          <form onSubmit={crear} className="panel form-grid">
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
            ].map(([clave, titulo]) => (
              <Campo key={clave} etiqueta={titulo}>
                <input
                  required={["customer", "plate"].includes(clave)}
                  value={formulario[clave]}
                  onChange={(e) =>
                    setFormulario({ ...formulario, [clave]: e.target.value })
                  }
                />
              </Campo>
            ))}
            <Campo etiqueta="Odómetro de ingreso (km)">
              <input
                type="number"
                required
                min="0"
                value={formulario.mileage}
                onChange={(e) =>
                  setFormulario({
                    ...formulario,
                    mileage: Number(e.target.value),
                  })
                }
              />
            </Campo>
            <Campo etiqueta="Combustible">
              <select
                value={formulario.fuel}
                onChange={(e) =>
                  setFormulario({ ...formulario, fuel: e.target.value })
                }
              >
                {["VACIO", "1/4", "1/2", "3/4", "LLENO"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Campo>
            <h2 className="wide">02 / Solicitud y estado de ingreso</h2>
            <Campo etiqueta="Tipo de atención">
              <select
                value={formulario.kind}
                onChange={(e) =>
                  setFormulario({ ...formulario, kind: e.target.value })
                }
              >
                <option value="MP">Mantenimiento preventivo</option>
                <option value="CORRECTIVO">Correctivo</option>
                <option value="AMBOS">MP y correctivo</option>
                <option value="DIAGNOSTICO">Diagnóstico</option>
              </select>
            </Campo>
            <Campo etiqueta="Intervalo / plan aplicable">
              <input
                value={formulario.interval}
                onChange={(e) =>
                  setFormulario({ ...formulario, interval: e.target.value })
                }
              />
            </Campo>
            <Campo etiqueta="Entrega estimada">
              <input
                type="datetime-local"
                value={formulario.estimatedAt}
                onChange={(e) =>
                  setFormulario({ ...formulario, estimatedAt: e.target.value })
                }
              />
            </Campo>
            {[
              ["request", "Requerimientos / síntomas"],
              ["damages", "Daños: zona y marca A / X / O / F"],
              ["tires", "Profundidad de neumáticos por posición (mm)"],
              ["mats", "Estado y sujeción de alfombras"],
              ["valuables", "Objetos declarados"],
            ].map(([clave, titulo]) => (
              <Campo key={clave} etiqueta={titulo}>
                <textarea
                  required={clave === "request"}
                  value={formulario[clave]}
                  onChange={(e) =>
                    setFormulario({ ...formulario, [clave]: e.target.value })
                  }
                />
              </Campo>
            ))}
            <h2 className="wide">03 / Inventario recibido</h2>
            <div className="wide inventory-checks">
              {formulario.inventory.map((elemento: any, indice: number) => (
                <div key={indice}>
                  <b>{elemento.name}</b>
                  <select
                    aria-label={elemento.name}
                    value={elemento.answer}
                    onChange={(e) =>
                      setFormulario({
                        ...formulario,
                        inventory: formulario.inventory.map(
                          (x: any, i: number) =>
                            i === indice ? { ...x, answer: e.target.value } : x,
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
                    aria-label={"Observación " + elemento.name}
                    placeholder="Observaciones"
                    value={elemento.observation}
                    onChange={(e) =>
                      setFormulario({
                        ...formulario,
                        inventory: formulario.inventory.map(
                          (x: any, i: number) =>
                            i === indice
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
            <Campo etiqueta="Persona que autoriza">
              <input
                required
                value={formulario.authorizedBy}
                onChange={(e) =>
                  setFormulario({ ...formulario, authorizedBy: e.target.value })
                }
              />
            </Campo>
            <Campo etiqueta="Alcance autorizado / evidencia">
              <textarea
                required
                value={formulario.authorization}
                onChange={(e) =>
                  setFormulario({
                    ...formulario,
                    authorization: e.target.value,
                  })
                }
              />
            </Campo>
            <div className="form-end">
              <p>
                Se conserva un snapshot de estos datos al confirmar. El borrador
                queda en esta pestaña hasta crear el servicio.
              </p>
              <button className="btn primary" disabled={ocupado}>
                {ocupado ? "Creando…" : "Confirmar recepción"}{" "}
                <Check size={17} />
              </button>
            </div>
          </form>
        </>
      ) : segmento && datos?.snapshot ? (
        <>
          <Enlace destino="/app/services" className="text-link">
            <ArrowLeft size={16} /> Todos los expedientes
          </Enlace>
          <div className="panel">
            <div className="panel-head">
              <h2>
                <span className="plate">{datos.snapshot.plate}</span>{" "}
                {datos.snapshot.customer}
              </h2>
              <div className="action-row">
                <Insignia valor={datos.status} />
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
                {datos.snapshot.brand} {datos.snapshot.model} ·{" "}
                {datos.snapshot.mileage} km
              </p>
              <p>
                <b>Contacto</b>
                {datos.snapshot.phone} {datos.snapshot.email}
              </p>
              <p>
                <b>Atención</b>
                {datos.snapshot.kind} · {datos.snapshot.interval}
              </p>
              <p>
                <b>Ingreso</b>
                {fecha(datos.created_at)}
              </p>
            </div>
            <p>
              <b>Solicitud:</b> {datos.snapshot.request}
            </p>
            <p>
              <b>Autoriza:</b> {datos.snapshot.authorizedBy} ·{" "}
              {datos.snapshot.authorization}
            </p>
          </div>
          {trabajo && !["DELIVERED", "CANCELLED"].includes(datos.status) && (
            <form className="panel form-grid" onSubmit={guardar}>
              <h2 className="wide">Trabajo y verificación</h2>
              <Campo etiqueta="Estado">
                <select
                  value={trabajo.status}
                  onChange={(e) =>
                    setTrabajo({ ...trabajo, status: e.target.value })
                  }
                >
                  {[
                    datos.status,
                    ...(serviceTransitions[datos.status] || []),
                  ].map((s) => (
                    <option key={s} value={s}>
                      {etiquetas[s]}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Trabajo / evaluación de correctivos / autorización adicional">
                <textarea
                  value={trabajo.workNotes}
                  onChange={(e) =>
                    setTrabajo({ ...trabajo, workNotes: e.target.value })
                  }
                />
              </Campo>
              <Campo etiqueta="Verificación técnica">
                <textarea
                  value={trabajo.verification}
                  onChange={(e) =>
                    setTrabajo({ ...trabajo, verification: e.target.value })
                  }
                />
              </Campo>
              <Campo etiqueta="Condiciones de entrega / conformidad / pendientes">
                <textarea
                  value={trabajo.deliveryNotes}
                  onChange={(e) =>
                    setTrabajo({ ...trabajo, deliveryNotes: e.target.value })
                  }
                />
              </Campo>
              <Campo etiqueta="Persona que retira">
                <input
                  value={trabajo.deliveredTo}
                  onChange={(e) =>
                    setTrabajo({ ...trabajo, deliveredTo: e.target.value })
                  }
                />
              </Campo>
              <button className="btn primary" disabled={ocupado}>
                <Save size={17} /> Guardar avance
              </button>
            </form>
          )}
          <section className="panel">
            <div className="panel-head">
              <h2>Materiales del servicio</h2>
              <small>Reservas compartidas con la tienda</small>
            </div>
            {usuario!.role !== "TECHNICIAN" &&
              !["DELIVERED", "CANCELLED"].includes(datos.status) && (
                <>
                  <form className="form-grid" onSubmit={material}>
                    <Campo etiqueta="Repuesto">
                      <select name="productId" required>
                        {products
                          ?.filter((p) => p.active)
                          .map((p) => (
                            <option value={p.id} key={p.id}>
                              {p.sku} · {p.name}
                            </option>
                          ))}
                      </select>
                    </Campo>
                    <Campo etiqueta="Cantidad autorizada">
                      <input
                        name="quantity"
                        required
                        type="number"
                        min="0.001"
                        step="0.001"
                      />
                    </Campo>
                    <button className="btn secondary" disabled={ocupado}>
                      Reservar material
                    </button>
                  </form>
                  <div className="action-row">
                    <button
                      className="btn primary"
                      disabled={ocupado}
                      onClick={() => accionMateriales("CONSUME")}
                    >
                      Consumir reservas
                    </button>
                    <button
                      className="btn secondary"
                      disabled={ocupado}
                      onClick={() => accionMateriales("RELEASE")}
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
                {datos.materials.map((m: any) => (
                  <tr key={m.id}>
                    <td>{m.name}</td>
                    <td>
                      {fromMilli(m.quantity_milli)} {m.unit}
                    </td>
                    <td>
                      <Insignia valor={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <ExtrasServicio
            servicio={datos}
            recargar={() => setRevision(revision + 1)}
          />
          <ImprimirChecklist servicio={datos} />
        </>
      ) : (
        <section className="panel">
          {datos?.length ? (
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
                {datos.map((s: any) => (
                  <tr
                    key={s.id}
                    className="clickable"
                    onClick={() => navegar("/app/services/" + s.id)}
                  >
                    <td>
                      <b>
                        {s.order_prefix || configuracion.orderPrefix}-
                        {String(s.id).padStart(6, "0")}
                      </b>
                      <small>{s.customer}</small>
                    </td>
                    <td>
                      <span className="plate">{s.plate}</span>
                    </td>
                    <td>{s.kind}</td>
                    <td>
                      <Insignia valor={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Vacio
              titulo="Todo comienza con una recepción"
              descripcion="Crea el primer checklist para conectar los datos del vehículo con los trabajos y materiales."
            />
          )}
        </section>
      )}
    </>
  );
}
function ImprimirChecklist({ servicio: s }: { servicio: any }) {
  const { configuracion } = useAplicacion();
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
            {w.orderPrefix || configuracion.orderPrefix}-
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
          <b>Recepción:</b> {fecha(s.created_at)}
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
              <td>{etiquetas[m.status]}</td>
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
        Estado: {etiquetas[s.status]} ·{" "}
        {s.delivered_at ? fecha(s.delivered_at) : "Sin entrega registrada"}. Si
        el contenido excede una página, conservar todas las páginas con esta
        referencia.
      </small>
    </article>
  );
}
