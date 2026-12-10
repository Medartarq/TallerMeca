import { useEffect, useState } from "react";
import { InicioPublico } from "./home";
import { TarjetaProducto } from "./product-card";
import {
  ArrowRight,
  ShoppingBag,
  X,
  ArrowUpRight,
  Wrench,
  ShieldCheck,
  Truck,
  Package,
  Minus,
  Plus,
  Trash2,
  CheckCircle2,
} from "lucide-react";
import { fromMilli, lineTotal, toMilli } from "@taller/shared";
import {
  api,
  enviar,
  useAplicacion,
  useDatos,
  Enlace,
  Aviso,
  Vacio,
  Campo,
  Cargando,
  dinero,
  milesimasDeCantidad,
  type Producto,
} from "./lib";
function Marca() {
  const { configuracion } = useAplicacion();
  return (
    <Enlace destino="/" className="brand">
      {configuracion.logoUrl ? (
        <img src={configuracion.logoUrl} alt={configuracion.name} />
      ) : (
        <span className="brand-mark">
          <Wrench size={21} />
        </span>
      )}
      <span>
        {configuracion.name}
        <small>SERVICIO & REPUESTOS</small>
      </span>
    </Enlace>
  );
}
function decodificarSeguro(valor: string) {
  try {
    return decodeURIComponent(valor);
  } catch {
    return valor;
  }
}
export function Escaparate() {
  const { ruta, configuracion, carrito, errorSitio } = useAplicacion();
  const esInicio = ruta === "/";
  const [menuAbierto, setMenuAbierto] = useState(false);
  useEffect(() => setMenuAbierto(false), [ruta]);
  useEffect(() => {
    const cerrar = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuAbierto(false);
    };
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, []);
  return (
    <div className={esInicio ? "store store-home" : "store"}>
      {!esInicio && (
        <div className="topline">
          <span>Todo para tu vehículo. Un solo lugar.</span>
          <span>{configuracion.hours}</span>
        </div>
      )}
      <header className="store-header">
        <Marca />
        {esInicio && (
          <p className="landing-header-intro">{configuracion.introduction}</p>
        )}
        <nav id="public-navigation" className={menuAbierto ? "open" : ""}>
          <Enlace destino="/" className={ruta === "/" ? "active" : ""}>
            Inicio
          </Enlace>
          <Enlace
            destino="/nosotros"
            className={ruta === "/nosotros" ? "active" : ""}
          >
            Nosotros
          </Enlace>
          <Enlace
            destino="/catalogo"
            className={ruta.startsWith("/catalogo") ? "active" : ""}
          >
            Catálogo <ArrowUpRight size={14} />
          </Enlace>
          <Enlace destino="/acceso">
            Acceso al taller <ArrowUpRight size={14} />
          </Enlace>
        </nav>
        <div className="header-actions">
          {esInicio && (
            <Enlace destino="/catalogo" className="landing-nav-cta">
              VER REPUESTOS <ArrowUpRight size={14} />
            </Enlace>
          )}
          <Enlace destino="/carrito" className="cart-link">
            <ShoppingBag size={20} />
            <span className="cart-count">{carrito.length}</span>
            <span className="desktop">Carrito</span>
          </Enlace>
          <button
            className="landing-menu-toggle"
            aria-label="Menú"
            aria-expanded={menuAbierto}
            aria-controls="public-navigation"
            onClick={() => setMenuAbierto(!menuAbierto)}
          >
            <span>{menuAbierto ? "CERRAR" : "MENÚ"}</span>
            {menuAbierto ? (
              <X size={16} />
            ) : (
              <span className="menu-dots">••</span>
            )}
          </button>
        </div>
      </header>
      {errorSitio && (
        <div className="notice">
          La conexión con el negocio no está disponible. El catálogo y los
          pedidos requieren conexión.
        </div>
      )}
      <main>
        {ruta === "/" ? (
          <InicioPublico />
        ) : ruta === "/nosotros" ? (
          <Nosotros />
        ) : ruta === "/catalogo" ? (
          <Catalogo />
        ) : ruta.startsWith("/productos/") ? (
          <FichaProducto slug={decodificarSeguro(ruta.slice(11))} />
        ) : ruta === "/carrito" ? (
          <Carrito />
        ) : ruta === "/finalizar-compra" ? (
          <FinalizarCompra />
        ) : (
          <Vacio
            titulo="Página no encontrada"
            descripcion="Usa el menú para regresar al catálogo."
          />
        )}
      </main>
      <footer className="store-footer">
        <div>
          <Marca />
          <p>{configuracion.introduction}</p>
        </div>
        <div>
          <h4>Visítanos</h4>
          <p>
            {configuracion.address ||
              "Consulta nuestra ubicación y coordina tu visita."}
          </p>
          <p>{configuracion.hours}</p>
        </div>
        <div>
          <h4>Conversemos</h4>
          {configuracion.phone && <p>{configuracion.phone}</p>}
          <p>{configuracion.email}</p>
          <Enlace destino="/acceso">
            Acceso del personal <ArrowUpRight size={14} />
          </Enlace>
        </div>
        <div className="footer-bottom">
          © {new Date().getFullYear()}{" "}
          {configuracion.legalName || configuracion.name}
          <span>Servicio que inspira confianza.</span>
        </div>
      </footer>
    </div>
  );
}
function Nosotros() {
  const { configuracion } = useAplicacion();
  return (
    <section className="section about">
      <span className="eyebrow">NOSOTROS</span>
      <h1>
        Un equipo.
        <br />
        Un compromiso con tu vehículo.
      </h1>
      <div className="about-grid">
        <div className="about-art">
          <Wrench size={100} strokeWidth={0.7} />
          <span>{configuracion.name}</span>
        </div>
        <div>
          <h2>Conoce nuestro taller</h2>
          <p className="prewrap">{configuracion.about}</p>
          <div className="contact-box">
            <h3>Te esperamos</h3>
            <p>{configuracion.address || "Consulta nuestra ubicación"}</p>
            <p>{configuracion.hours}</p>
            <p>
              {configuracion.phone} {configuracion.email}
            </p>
          </div>
          <Enlace destino="/catalogo" className="btn primary">
            Ver repuestos <ArrowRight size={18} />
          </Enlace>
        </div>
      </div>
    </section>
  );
}
function Catalogo() {
  const [busqueda, setBusqueda] = useState(
      () => new URLSearchParams(location.search).get("search") || "",
    ),
    [busquedaDiferida, setBusquedaDiferida] = useState(busqueda),
    [categoria, setCategoria] = useState(""),
    [pagina, setPagina] = useState(1);
  useEffect(() => {
    const temporizador = setTimeout(
      () => setBusquedaDiferida(busqueda.trim()),
      300,
    );
    return () => clearTimeout(temporizador);
  }, [busqueda]);
  const { datos, error, cargando } = useDatos<{
    items: Producto[];
    total: number;
    categories: string[];
  }>(
    "/public/products?search=" +
      encodeURIComponent(busquedaDiferida) +
      "&category=" +
      encodeURIComponent(categoria) +
      "&page=" +
      pagina,
  );
  return (
    <section className="section catalog">
      <span className="eyebrow">CATÁLOGO DE REPUESTOS</span>
      <div className="section-head">
        <h1>Encuentra tu siguiente pieza.</h1>
        <p>La disponibilidad se confirma al realizar el pedido.</p>
      </div>
      <div className="catalog-tools">
        <input
          aria-label="Buscar repuestos"
          placeholder="Buscar por producto, marca o SKU…"
          value={busqueda}
          onChange={(e) => {
            setBusqueda(e.target.value);
            setPagina(1);
          }}
        />
        <select
          aria-label="Categoría"
          value={categoria}
          onChange={(e) => {
            setCategoria(e.target.value);
            setPagina(1);
          }}
        >
          <option value="">Todas las categorías</option>
          {datos?.categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <span>{datos?.total || 0} productos</span>
      </div>
      <Aviso mensaje={error} />
      {cargando ? (
        <Cargando />
      ) : datos?.items.length ? (
        <div className="product-grid">
          {datos.items.map((p) => (
            <TarjetaProducto producto={p} key={p.id} />
          ))}
        </div>
      ) : (
        <Vacio
          titulo="No hay productos para mostrar"
          descripcion="Prueba otra búsqueda o vuelve cuando el taller publique sus repuestos."
        />
      )}
      <div className="pagination">
        <button disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>
          Anterior
        </button>
        <span>Página {pagina}</span>
        <button
          disabled={pagina * 24 >= (datos?.total || 0)}
          onClick={() => setPagina(pagina + 1)}
        >
          Siguiente
        </button>
      </div>
    </section>
  );
}
function FichaProducto({ slug }: { slug: string }) {
  const {
    datos: p,
    error,
    cargando,
  } = useDatos<Producto>("/public/products/" + encodeURIComponent(slug));
  const { configuracion, agregar } = useAplicacion();
  const [cantidadTexto, setCantidadTexto] = useState("1"),
    [agregado, setAgregado] = useState(false);
  const milesimasDeseadas = milesimasDeCantidad(cantidadTexto);
  if (cargando) return <Cargando />;
  if (!p) return <Aviso mensaje={error} />;
  return (
    <section className="section">
      <Enlace destino="/catalogo" className="text-link">
        ← Volver al catálogo
      </Enlace>
      <div className="product-detail">
        <div className="product-photo">
          {p.imageUrl ? (
            <img src={p.imageUrl} alt={p.name} />
          ) : (
            <Package size={150} strokeWidth={0.6} />
          )}
        </div>
        <div>
          <span className="eyebrow">
            {p.category} / {p.sku}
          </span>
          <h1>{p.name}</h1>
          <p>{p.brand}</p>
          <h2>
            {dinero(p.priceCents, configuracion.currency)}{" "}
            <small>/ {p.unit}</small>
          </h2>
          <p className="prewrap">{p.description}</p>
          <p>
            Disponible: {fromMilli(p.availableMilli)} {p.unit}
          </p>
          <Campo etiqueta="Cantidad">
            <input
              type="number"
              min={10 ** -p.precision}
              step={10 ** -p.precision}
              value={cantidadTexto}
              onChange={(e) => setCantidadTexto(e.target.value)}
            />
          </Campo>
          <button
            className="btn primary"
            disabled={
              p.availableMilli <= 0 ||
              milesimasDeseadas === null ||
              milesimasDeseadas > p.availableMilli
            }
            onClick={() => {
              agregar(p, cantidadTexto);
              setAgregado(true);
            }}
          >
            Agregar al carrito <ShoppingBag size={18} />
          </button>
          {agregado && (
            <p role="status">
              Producto agregado.{" "}
              <Enlace destino="/carrito">Ver carrito →</Enlace>
            </p>
          )}
          <div className="contact-box">
            <h3>Compatibilidad declarada</h3>
            <p>
              {p.compatibility || "Consulta con el taller antes de comprar."}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
function Carrito() {
  const { carrito, setCarrito, configuracion } = useAplicacion();
  const [error, setError] = useState(""),
    [ocupado, setOcupado] = useState(false);
  const total = carrito.reduce((a, x) => {
    try {
      return a + lineTotal(x.product.priceCents, toMilli(x.quantity));
    } catch {
      return a;
    }
  }, 0);
  async function recargar() {
    setOcupado(true);
    setError("");
    try {
      const recargado = await Promise.all(
        carrito.map(async (x) => ({
          product: await api<Producto>("/public/products/" + x.product.slug),
          quantity: x.quantity,
        })),
      );
      setCarrito(recargado);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <section className="section cart-page">
      <span className="eyebrow">TU SELECCIÓN</span>
      <h1>Carrito de compras.</h1>
      <Aviso mensaje={error} />
      {!carrito.length ? (
        <>
          <Vacio
            titulo="Tu carrito está esperando"
            descripcion="Explora el catálogo y agrega los repuestos que necesitas."
          />
          <Enlace destino="/catalogo" className="btn primary">
            Explorar catálogo <ArrowRight size={18} />
          </Enlace>
        </>
      ) : (
        <div className="checkout-grid">
          <div>
            {carrito.map((x) => (
              <div className="cart-row" key={x.product.id}>
                <div className="cart-thumbnail">
                  <Package />
                </div>
                <div>
                  <Enlace destino={"/productos/" + x.product.slug}>
                    <b>{x.product.name}</b>
                  </Enlace>
                  <small>
                    {x.product.sku} ·{" "}
                    {dinero(x.product.priceCents, configuracion.currency)} /{" "}
                    {x.product.unit}
                  </small>
                </div>
                <input
                  type="number"
                  aria-label={"Cantidad de " + x.product.name}
                  min={10 ** -x.product.precision}
                  step={10 ** -x.product.precision}
                  value={x.quantity}
                  onChange={(e) =>
                    setCarrito((anteriores) =>
                      anteriores.map((i) =>
                        i.product.id === x.product.id
                          ? { ...i, quantity: e.target.value }
                          : i,
                      ),
                    )
                  }
                />
                <button
                  className="icon"
                  aria-label={"Quitar " + x.product.name}
                  onClick={() =>
                    setCarrito((anteriores) =>
                      anteriores.filter((i) => i.product.id !== x.product.id),
                    )
                  }
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
            <button className="text-link" disabled={ocupado} onClick={recargar}>
              {ocupado
                ? "Actualizando…"
                : "Actualizar precios y disponibilidad"}
            </button>
          </div>
          <aside className="summary-box">
            <h3>Resumen del pedido</h3>
            <div>
              <span>Productos</span>
              <b>{carrito.length}</b>
            </div>
            <div>
              <span>Subtotal estimado</span>
              <strong>{dinero(total, configuracion.currency)}</strong>
            </div>
            <p>
              Retiro en tienda. Pedido sujeto a confirmación del personal. El
              carrito no reserva stock.
            </p>
            <Enlace destino="/finalizar-compra" className="btn primary">
              Continuar <ArrowRight size={17} />
            </Enlace>
          </aside>
        </div>
      )}
    </section>
  );
}
function FinalizarCompra() {
  const { carrito, setCarrito } = useAplicacion();
  const [ocupado, setOcupado] = useState(false),
    [error, setError] = useState(""),
    [resultado, setResultado] = useState<any>(null),
    [clave] = useState(() => crypto.randomUUID());
  async function enviarFormulario(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true);
    setError("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const datos = await enviar(
        "/public/checkout",
        {
          ...f,
          items: carrito.map((x) => ({
            productId: x.product.id,
            quantity: x.quantity,
            expectedPriceCents: x.product.priceCents,
          })),
        },
        "POST",
        clave,
      );
      setResultado(datos);
      setCarrito([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  if (resultado)
    return (
      <section className="section confirmation">
        <CheckCircle2 size={58} />
        <span className="eyebrow">PEDIDO RECIBIDO</span>
        <h1>{resultado.number}</h1>
        <p>{resultado.message}</p>
        <h2>{dinero(resultado.totalCents, resultado.currency)}</h2>
        <p>No se ha realizado un cobro en línea. Conserva este número.</p>
        <Enlace destino="/catalogo" className="btn primary">
          Volver al catálogo
        </Enlace>
      </section>
    );
  return (
    <section className="section checkout-page">
      <span className="eyebrow">ÚLTIMO PASO</span>
      <h1>Coordinemos tu pedido.</h1>
      <p>
        No necesitas crear una cuenta. El personal confirmará el pago y el
        retiro.
      </p>
      <Aviso mensaje={error} />
      {!carrito.length ? (
        <Enlace destino="/catalogo" className="btn primary">
          Explorar catálogo
        </Enlace>
      ) : (
        <form className="panel form-grid" onSubmit={enviarFormulario}>
          <Campo etiqueta="Nombre completo">
            <input name="name" required maxLength={160} />
          </Campo>
          <Campo etiqueta="Teléfono">
            <input name="phone" required minLength={6} maxLength={40} />
          </Campo>
          <Campo etiqueta="Correo (opcional)">
            <input name="email" type="email" defaultValue="" />
          </Campo>
          <Campo etiqueta="Entrega">
            <input value="Retiro en tienda" readOnly />
          </Campo>
          <Campo etiqueta="Observaciones">
            <textarea name="notes" maxLength={1000} />
          </Campo>
          <div className="form-end">
            <p>
              Los precios y las existencias se verificarán antes de crear la
              reserva.
            </p>
            <button className="btn primary" disabled={ocupado}>
              {ocupado ? "Confirmando…" : "Enviar pedido"}{" "}
              <ArrowRight size={18} />
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
