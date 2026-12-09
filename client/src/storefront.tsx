import { useEffect, useState } from "react";
import { LandingHome } from "./home";
import { ProductCard } from "./product-card";
import {
  ArrowRight,
  ShoppingBag,
  Menu,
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
  send,
  useApp,
  useData,
  Link,
  Alert,
  Empty,
  Field,
  Loading,
  money,
  quantityMilli,
  type Product,
} from "./lib";
function Brand() {
  const { settings } = useApp();
  return (
    <Link to="/" className="brand">
      {settings.logoUrl ? (
        <img src={settings.logoUrl} alt={settings.name} />
      ) : (
        <span className="brand-mark">
          <Wrench size={21} />
        </span>
      )}
      <span>
        {settings.name}
        <small>SERVICIO & REPUESTOS</small>
      </span>
    </Link>
  );
}
function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
export function Storefront() {
  const { path, settings, cart, siteError } = useApp();
  const isHome = path === "/";
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  return (
    <div className={isHome ? "store store-home" : "store"}>
      {!isHome && (
        <div className="topline">
          <span>Todo para tu vehículo. Un solo lugar.</span>
          <span>{settings.hours}</span>
        </div>
      )}
      <header className="store-header">
        <Brand />
        {isHome && (
          <p className="landing-header-intro">{settings.introduction}</p>
        )}
        <nav id="public-navigation" className={menu ? "open" : ""}>
          <Link to="/" className={path === "/" ? "active" : ""}>
            Inicio
          </Link>
          <Link to="/nosotros" className={path === "/nosotros" ? "active" : ""}>
            Nosotros
          </Link>
          <Link
            to="/catalogo"
            className={path.startsWith("/catalogo") ? "active" : ""}
          >
            Catálogo <ArrowUpRight size={14} />
          </Link>
          {isHome && (
            <Link to="/acceso">
              Acceso al taller <ArrowUpRight size={14} />
            </Link>
          )}
        </nav>
        <div className="header-actions">
          {isHome && (
            <Link to="/catalogo" className="landing-nav-cta">
              VER REPUESTOS <ArrowUpRight size={14} />
            </Link>
          )}
          <Link to="/carrito" className="cart-link">
            <ShoppingBag size={20} />
            <span className="cart-count">{cart.length}</span>
            <span className="desktop">Carrito</span>
          </Link>
          <Link to="/acceso" className="staff-link">
            Acceso al taller <ArrowUpRight size={15} />
          </Link>
          <button
            className={isHome ? "landing-menu-toggle" : "icon mobile"}
            aria-label="Menú"
            aria-expanded={menu}
            aria-controls="public-navigation"
            onClick={() => setMenu(!menu)}
          >
            {isHome ? (
              <>
                <span>{menu ? "CERRAR" : "MENÚ"}</span>
                {menu ? <X size={16} /> : <span className="menu-dots">••</span>}
              </>
            ) : menu ? (
              <X />
            ) : (
              <Menu />
            )}
          </button>
        </div>
      </header>
      {siteError && (
        <div className="notice">
          La conexión con el negocio no está disponible. El catálogo y los
          pedidos requieren conexión.
        </div>
      )}
      <main>
        {path === "/" ? (
          <LandingHome />
        ) : path === "/nosotros" ? (
          <About />
        ) : path === "/catalogo" ? (
          <Catalog />
        ) : path.startsWith("/productos/") ? (
          <ProductPage slug={safeDecode(path.slice(11))} />
        ) : path === "/carrito" ? (
          <Cart />
        ) : path === "/finalizar-compra" ? (
          <Checkout />
        ) : (
          <Empty
            title="Página no encontrada"
            description="Usa el menú para regresar al catálogo."
          />
        )}
      </main>
      <footer className="store-footer">
        <div>
          <Brand />
          <p>{settings.introduction}</p>
        </div>
        <div>
          <h4>Visítanos</h4>
          <p>
            {settings.address ||
              "Consulta nuestra ubicación y coordina tu visita."}
          </p>
          <p>{settings.hours}</p>
        </div>
        <div>
          <h4>Conversemos</h4>
          {settings.phone && <p>{settings.phone}</p>}
          <p>{settings.email}</p>
          <Link to="/acceso">
            Acceso del personal <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="footer-bottom">
          © {new Date().getFullYear()} {settings.legalName || settings.name}
          <span>Servicio que inspira confianza.</span>
        </div>
      </footer>
    </div>
  );
}
function About() {
  const { settings } = useApp();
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
          <span>{settings.name}</span>
        </div>
        <div>
          <h2>Conoce nuestro taller</h2>
          <p className="prewrap">{settings.about}</p>
          <div className="contact-box">
            <h3>Te esperamos</h3>
            <p>{settings.address || "Consulta nuestra ubicación"}</p>
            <p>{settings.hours}</p>
            <p>
              {settings.phone} {settings.email}
            </p>
          </div>
          <Link to="/catalogo" className="btn primary">
            Ver repuestos <ArrowRight size={18} />
          </Link>
        </div>
      </div>
    </section>
  );
}
function Catalog() {
  const [search, setSearch] = useState(
      () => new URLSearchParams(location.search).get("search") || "",
    ),
    [debouncedSearch, setDebouncedSearch] = useState(search),
    [category, setCategory] = useState(""),
    [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const { data, error, loading } = useData<{
    items: Product[];
    total: number;
    categories: string[];
  }>(
    "/public/products?search=" +
      encodeURIComponent(debouncedSearch) +
      "&category=" +
      encodeURIComponent(category) +
      "&page=" +
      page,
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
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Categoría"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Todas las categorías</option>
          {data?.categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <span>{data?.total || 0} productos</span>
      </div>
      <Alert message={error} />
      {loading ? (
        <Loading />
      ) : data?.items.length ? (
        <div className="product-grid">
          {data.items.map((p) => (
            <ProductCard p={p} key={p.id} />
          ))}
        </div>
      ) : (
        <Empty
          title="No hay productos para mostrar"
          description="Prueba otra búsqueda o vuelve cuando el taller publique sus repuestos."
        />
      )}
      <div className="pagination">
        <button disabled={page === 1} onClick={() => setPage(page - 1)}>
          Anterior
        </button>
        <span>Página {page}</span>
        <button
          disabled={page * 24 >= (data?.total || 0)}
          onClick={() => setPage(page + 1)}
        >
          Siguiente
        </button>
      </div>
    </section>
  );
}
function ProductPage({ slug }: { slug: string }) {
  const {
    data: p,
    error,
    loading,
  } = useData<Product>("/public/products/" + encodeURIComponent(slug));
  const { settings, add } = useApp();
  const [q, setQ] = useState("1"),
    [added, setAdded] = useState(false);
  const wantedMilli = quantityMilli(q);
  if (loading) return <Loading />;
  if (!p) return <Alert message={error} />;
  return (
    <section className="section">
      <Link to="/catalogo" className="text-link">
        ← Volver al catálogo
      </Link>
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
            {money(p.priceCents, settings.currency)} <small>/ {p.unit}</small>
          </h2>
          <p className="prewrap">{p.description}</p>
          <p>
            Disponible: {fromMilli(p.availableMilli)} {p.unit}
          </p>
          <Field label="Cantidad">
            <input
              type="number"
              min={10 ** -p.precision}
              step={10 ** -p.precision}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </Field>
          <button
            className="btn primary"
            disabled={
              p.availableMilli <= 0 ||
              wantedMilli === null ||
              wantedMilli > p.availableMilli
            }
            onClick={() => {
              add(p, q);
              setAdded(true);
            }}
          >
            Agregar al carrito <ShoppingBag size={18} />
          </button>
          {added && (
            <p role="status">
              Producto agregado. <Link to="/carrito">Ver carrito →</Link>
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
function Cart() {
  const { cart, setCart, settings } = useApp();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const total = cart.reduce((a, x) => {
    try {
      return a + lineTotal(x.product.priceCents, toMilli(x.quantity));
    } catch {
      return a;
    }
  }, 0);
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const refreshed = await Promise.all(
        cart.map(async (x) => ({
          product: await api<Product>("/public/products/" + x.product.slug),
          quantity: x.quantity,
        })),
      );
      setCart(refreshed);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="section cart-page">
      <span className="eyebrow">TU SELECCIÓN</span>
      <h1>Carrito de compras.</h1>
      <Alert message={error} />
      {!cart.length ? (
        <>
          <Empty
            title="Tu carrito está esperando"
            description="Explora el catálogo y agrega los repuestos que necesitas."
          />
          <Link to="/catalogo" className="btn primary">
            Explorar catálogo <ArrowRight size={18} />
          </Link>
        </>
      ) : (
        <div className="checkout-grid">
          <div>
            {cart.map((x) => (
              <div className="cart-row" key={x.product.id}>
                <div className="cart-thumbnail">
                  <Package />
                </div>
                <div>
                  <Link to={"/productos/" + x.product.slug}>
                    <b>{x.product.name}</b>
                  </Link>
                  <small>
                    {x.product.sku} ·{" "}
                    {money(x.product.priceCents, settings.currency)} /{" "}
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
                    setCart((old) =>
                      old.map((i) =>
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
                    setCart((old) =>
                      old.filter((i) => i.product.id !== x.product.id),
                    )
                  }
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
            <button className="text-link" disabled={busy} onClick={refresh}>
              {busy ? "Actualizando…" : "Actualizar precios y disponibilidad"}
            </button>
          </div>
          <aside className="summary-box">
            <h3>Resumen del pedido</h3>
            <div>
              <span>Productos</span>
              <b>{cart.length}</b>
            </div>
            <div>
              <span>Subtotal estimado</span>
              <strong>{money(total, settings.currency)}</strong>
            </div>
            <p>
              Retiro en tienda. Pedido sujeto a confirmación del personal. El
              carrito no reserva stock.
            </p>
            <Link to="/finalizar-compra" className="btn primary">
              Continuar <ArrowRight size={17} />
            </Link>
          </aside>
        </div>
      )}
    </section>
  );
}
function Checkout() {
  const { cart, setCart } = useApp();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [result, setResult] = useState<any>(null),
    [key] = useState(() => crypto.randomUUID());
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const data = await send(
        "/public/checkout",
        {
          ...f,
          items: cart.map((x) => ({
            productId: x.product.id,
            quantity: x.quantity,
            expectedPriceCents: x.product.priceCents,
          })),
        },
        "POST",
        key,
      );
      setResult(data);
      setCart([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (result)
    return (
      <section className="section confirmation">
        <CheckCircle2 size={58} />
        <span className="eyebrow">PEDIDO RECIBIDO</span>
        <h1>{result.number}</h1>
        <p>{result.message}</p>
        <h2>{money(result.totalCents, result.currency)}</h2>
        <p>No se ha realizado un cobro en línea. Conserva este número.</p>
        <Link to="/catalogo" className="btn primary">
          Volver al catálogo
        </Link>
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
      <Alert message={error} />
      {!cart.length ? (
        <Link to="/catalogo" className="btn primary">
          Explorar catálogo
        </Link>
      ) : (
        <form className="panel form-grid" onSubmit={submit}>
          <Field label="Nombre completo">
            <input name="name" required maxLength={160} />
          </Field>
          <Field label="Teléfono">
            <input name="phone" required minLength={6} maxLength={40} />
          </Field>
          <Field label="Correo (opcional)">
            <input name="email" type="email" defaultValue="" />
          </Field>
          <Field label="Entrega">
            <input value="Retiro en tienda" readOnly />
          </Field>
          <Field label="Observaciones">
            <textarea name="notes" maxLength={1000} />
          </Field>
          <div className="form-end">
            <p>
              Los precios y las existencias se verificarán antes de crear la
              reserva.
            </p>
            <button className="btn primary" disabled={busy}>
              {busy ? "Confirmando…" : "Enviar pedido"} <ArrowRight size={18} />
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
