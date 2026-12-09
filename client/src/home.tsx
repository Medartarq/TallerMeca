import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowDown,
  Search,
  Plus,
  Minus,
  Check,
  MoveUpRight,
} from "lucide-react";
import { Link, useApp, useData, Alert, type Product } from "./lib";
import { MechanicalScene } from "./mechanical-scene";
import { ProductCard } from "./product-card";
import "./home.css";

const categories = [
  {
    number: "01",
    name: "Motor y filtración",
    description: "Los esenciales para cuidar cada kilómetro.",
    className: "filter",
    label: "Explorar repuestos de motor",
  },
  {
    number: "02",
    name: "Frenos y suspensión",
    description: "Control y respuesta para seguir tu camino.",
    className: "rotor",
    label: "Explorar repuestos de frenos",
  },
  {
    number: "03",
    name: "Eléctrico y accesorios",
    description: "Cada conexión también hace la diferencia.",
    className: "electric",
    label: "Explorar repuestos eléctricos",
  },
];
const steps = [
  {
    number: "01",
    name: "Te escuchamos.",
    text: "Conocemos tu vehículo y lo que necesita. Una atención clara comienza con los detalles.",
  },
  {
    number: "02",
    name: "Encontramos el camino.",
    text: "Revisamos el trabajo y los repuestos necesarios, y coordinamos contigo antes de avanzar.",
  },
  {
    number: "03",
    name: "Seguimos contigo.",
    text: "Te explicamos lo realizado y las recomendaciones para tu siguiente recorrido.",
  },
];

export function LandingHome() {
  const { settings, navigate } = useApp();
  const { data, error, loading } = useData<{ items: Product[]; total: number }>(
    "/public/products",
  );
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<number | null>(0);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = root.current;
    if (
      !element ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 },
    );
    element.querySelectorAll("[data-reveal]").forEach((item) => {
      item.classList.add("reveal-ready");
      observer.observe(item);
    });
    return () => observer.disconnect();
  }, []);
  const phone = settings.phone.replace(/[^\d+]/g, "");
  return (
    <div className="landing" ref={root}>
      <section className="landing-opening" aria-labelledby="landing-title">
        <div className="opening-meta">
          <span>
            <i /> TALLER Y REPUESTOS
          </span>
          <span>PRECISIÓN. CONFIANZA. MOVIMIENTO.</span>
        </div>
        <div className="opening-headline">
          <h1 id="landing-title">{settings.headline}</h1>
          <Link
            to="/catalogo"
            className="opening-circle"
            aria-label="Explorar el catálogo de repuestos"
          >
            <ArrowUpRight strokeWidth={1} size={48} />
          </Link>
        </div>
      </section>
      <section className="landing-stage" aria-label="Presentación del negocio">
        <MechanicalScene accent={settings.primaryColor} />
        <div className="stage-copy">
          <span className="landing-label">INGENIERÍA QUE CONECTA</span>
          <h2>
            Cada pieza.
            <br />
            Un propósito.
          </h2>
          <p>
            El cuidado de tu vehículo comienza
            <br />
            en los pequeños detalles.
          </p>
          <Link to="/catalogo" className="stage-cta">
            Encuentra tu repuesto <ArrowUpRight size={17} />
          </Link>
        </div>
        <span className="stage-index">01 — EN CONSTANTE MOVIMIENTO</span>
        <div className="stage-coordinate">
          <span>+</span>
          <span>+</span>
        </div>
      </section>
      <div className="landing-scroll-row">
        <Plus size={16} />
        <button
          onClick={() =>
            document
              .getElementById("nuestro-enfoque")
              ?.scrollIntoView({
                behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                  ? "instant"
                  : "smooth",
              })
          }
        >
          CONOCE LO QUE NOS MUEVE <ArrowDown size={13} />
        </button>
        <Plus size={16} />
        <span>SERVICIO & REPUESTOS</span>
        <Plus size={16} />
      </div>
      <section className="landing-manifesto" id="nuestro-enfoque" data-reveal>
        <div className="section-marker">
          <span>01 / NUESTRA FORMA DE TRABAJAR</span>
          <Plus size={15} />
        </div>
        <div className="manifesto-main">
          <h2>
            Para lo que te mueve.
            <br />
            <em>En cada kilómetro.</em>
          </h2>
          <div>
            <p>{settings.introduction}</p>
            <p>
              Conectamos atención, trabajo y repuestos para acompañarte desde la
              primera consulta hasta la entrega.
            </p>
            <Link to="/nosotros" className="landing-pill dark">
              Conoce nuestro taller <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
      </section>
      <section className="landing-categories" data-reveal>
        <div className="landing-section-head">
          <div>
            <span className="landing-label">
              02 / ENCUENTRA TU SIGUIENTE PIEZA
            </span>
            <h2>
              Todo empieza
              <br />
              con la pieza indicada.
            </h2>
          </div>
          <Link to="/catalogo" className="landing-pill outline">
            Ver catálogo <ArrowUpRight size={15} />
          </Link>
        </div>
        <div className="category-scenes">
          {categories.map((c) => (
            <Link
              to={
                "/catalogo?search=" +
                encodeURIComponent(
                  c.className === "filter"
                    ? "filtro"
                    : c.className === "rotor"
                      ? "freno"
                      : "eléctrico",
                )
              }
              key={c.number}
              className={"category-scene category-" + c.className}
            >
              <div className="category-art" aria-hidden="true">
                {c.className === "filter" ? (
                  <div className="filter-model">
                    <span />
                    <i />
                    <b />
                  </div>
                ) : c.className === "rotor" ? (
                  <div className="mini-rotor">
                    <span />
                    <i />
                  </div>
                ) : (
                  <div className="electric-model">
                    <span />
                    <span />
                    <span />
                    <span />
                    <span />
                    <i />
                  </div>
                )}
              </div>
              <div className="category-top">
                <span>{c.number} / REPUESTOS</span>
                <ArrowUpRight size={20} />
              </div>
              <div className="category-bottom">
                <h3>{c.name}</h3>
                <p>{c.description}</p>
                <span className="sr-only">{c.label}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>
      <section className="landing-search" data-reveal>
        <div>
          <span className="landing-label">¿YA SABES QUÉ NECESITAS?</span>
          <h2>
            Tu próxima pieza,
            <br />a una búsqueda.
          </h2>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigate("/catalogo?search=" + encodeURIComponent(query.trim()));
          }}
        >
          <label htmlFor="home-product-search">
            Busca por nombre, marca o SKU
          </label>
          <div>
            <Search size={21} />
            <input
              id="home-product-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ej. filtro de aceite"
              maxLength={100}
            />
            <button type="submit" aria-label="Buscar repuestos">
              <ArrowUpRight size={23} />
            </button>
          </div>
          <p>Consulta la ficha y la disponibilidad antes de crear tu pedido.</p>
        </form>
      </section>
      <section className="landing-featured" data-reveal>
        <div className="landing-section-head">
          <div>
            <span className="landing-label">03 / NUESTRO CATÁLOGO</span>
            <h2>
              Listos para
              <br />
              seguir avanzando.
            </h2>
          </div>
          <Link to="/catalogo" className="landing-pill outline">
            Explorar repuestos <ArrowUpRight size={16} />
          </Link>
        </div>
        <Alert message={error} />
        {loading ? (
          <div className="landing-product-placeholder" role="status">
            Consultando el catálogo…
          </div>
        ) : data?.items?.length ? (
          <div className="product-grid">
            {data.items.slice(0, 4).map((p) => (
              <ProductCard p={p} key={p.id} />
            ))}
          </div>
        ) : (
          <Link to="/catalogo" className="catalog-invitation">
            <div>
              <span className="landing-label">UN CATÁLOGO EN MOVIMIENTO</span>
              <h3>
                Encuentra lo que
                <br />
                necesita tu vehículo.
              </h3>
              <p>
                Pronto encontrarás nuestros productos aquí.
                <br />
                Mientras tanto, conoce el taller y coordina tu consulta.
              </p>
            </div>
            <ArrowUpRight size={66} strokeWidth={0.8} />
          </Link>
        )}
      </section>
      <section className="landing-approach" data-reveal>
        <div>
          <span className="landing-label">04 / DE PRINCIPIO A FIN</span>
          <h2>
            Más que reparar.
            <br />
            <em>Acompañar.</em>
          </h2>
          <p>
            Atención cercana, decisiones claras y cuidado en cada etapa del
            servicio.
          </p>
          <Link to="/nosotros" className="landing-pill outline">
            Así trabajamos <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="approach-steps">
          {steps.map((step, index) => (
            <article className={open === index ? "open" : ""} key={step.number}>
              <button
                onClick={() => setOpen(open === index ? null : index)}
                aria-expanded={open === index}
                aria-controls={"approach-step-" + index}
              >
                <span>{step.number}</span>
                <h3>{step.name}</h3>
                {open === index ? <Minus size={18} /> : <Plus size={18} />}
              </button>
              <div id={"approach-step-" + index} hidden={open !== index}>
                <p>{step.text}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="landing-contact" data-reveal>
        <div className="section-marker">
          <span>EL SIGUIENTE PASO LO DAMOS CONTIGO.</span>
          <span>+</span>
        </div>
        <h2>
          Sigamos
          <br />
          <em>en movimiento.</em>
          <ArrowUpRight aria-hidden="true" strokeWidth={0.8} />
        </h2>
        <div className="landing-contact-bottom">
          <p>
            Tu vehículo. Tus repuestos.
            <br />
            Un mismo lugar para encontrar soluciones.
          </p>
          <div>
            {phone ? (
              <a href={"tel:" + phone} className="landing-pill dark">
                Hablemos de tu vehículo <ArrowUpRight size={17} />
              </a>
            ) : (
              <Link to="/nosotros" className="landing-pill dark">
                Conoce cómo encontrarnos <ArrowUpRight size={17} />
              </Link>
            )}
            <Link to="/catalogo" className="contact-catalog">
              O encuentra tu repuesto <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
