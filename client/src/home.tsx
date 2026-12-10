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
import { Enlace, useAplicacion, useDatos, Aviso, type Producto } from "./lib";
import { EscenaMecanica } from "./mechanical-scene";
import { TarjetaProducto } from "./product-card";
import "./home.css";

const categorias = [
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
const pasos = [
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

export function InicioPublico() {
  const { configuracion, navegar } = useAplicacion();
  const { datos, error, cargando } = useDatos<{
    items: Producto[];
    total: number;
  }>("/public/products");
  const [consulta, setConsulta] = useState("");
  const [abierto, setAbierto] = useState<number | null>(0);
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const elemento = raiz.current;
    if (
      !elemento ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    )
      return;
    const observador = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            observador.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 },
    );
    elemento.querySelectorAll("[data-reveal]").forEach((elemento) => {
      elemento.classList.add("reveal-ready");
      observador.observe(elemento);
    });
    return () => observador.disconnect();
  }, []);
  const telefono = configuracion.phone.replace(/[^\d+]/g, "");
  return (
    <div className="landing" ref={raiz}>
      <section className="landing-opening" aria-labelledby="landing-title">
        <div className="opening-meta">
          <span>
            <i /> TALLER Y REPUESTOS
          </span>
          <span>PRECISIÓN. CONFIANZA. MOVIMIENTO.</span>
        </div>
        <div className="opening-headline">
          <h1 id="landing-title">{configuracion.headline}</h1>
          <Enlace
            destino="/catalogo"
            className="opening-circle"
            aria-label="Explorar el catálogo de repuestos"
          >
            <ArrowUpRight strokeWidth={1} size={48} />
          </Enlace>
        </div>
      </section>
      <section className="landing-stage" aria-label="Presentación del negocio">
        <EscenaMecanica colorAcento={configuracion.primaryColor} />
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
          <Enlace destino="/catalogo" className="stage-cta">
            Encuentra tu repuesto <ArrowUpRight size={17} />
          </Enlace>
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
            document.getElementById("nuestro-enfoque")?.scrollIntoView({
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
            <p>{configuracion.introduction}</p>
            <p>
              Conectamos atención, trabajo y repuestos para acompañarte desde la
              primera consulta hasta la entrega.
            </p>
            <Enlace destino="/nosotros" className="landing-pill dark">
              Conoce nuestro taller <ArrowUpRight size={16} />
            </Enlace>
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
          <Enlace destino="/catalogo" className="landing-pill outline">
            Ver catálogo <ArrowUpRight size={15} />
          </Enlace>
        </div>
        <div className="category-scenes">
          {categorias.map((c) => (
            <Enlace
              destino={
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
            </Enlace>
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
            navegar("/catalogo?search=" + encodeURIComponent(consulta.trim()));
          }}
        >
          <label htmlFor="home-product-search">
            Busca por nombre, marca o SKU
          </label>
          <div>
            <Search size={21} />
            <input
              id="home-product-search"
              value={consulta}
              onChange={(e) => setConsulta(e.target.value)}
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
          <Enlace destino="/catalogo" className="landing-pill outline">
            Explorar repuestos <ArrowUpRight size={16} />
          </Enlace>
        </div>
        <Aviso mensaje={error} />
        {cargando ? (
          <div className="landing-product-placeholder" role="status">
            Consultando el catálogo…
          </div>
        ) : datos?.items?.length ? (
          <div className="product-grid">
            {datos.items.slice(0, 4).map((p) => (
              <TarjetaProducto producto={p} key={p.id} />
            ))}
          </div>
        ) : (
          <Enlace destino="/catalogo" className="catalog-invitation">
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
          </Enlace>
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
          <Enlace destino="/nosotros" className="landing-pill outline">
            Así trabajamos <ArrowUpRight size={16} />
          </Enlace>
        </div>
        <div className="approach-steps">
          {pasos.map((paso, indice) => (
            <article
              className={abierto === indice ? "open" : ""}
              key={paso.number}
            >
              <button
                onClick={() => setAbierto(abierto === indice ? null : indice)}
                aria-expanded={abierto === indice}
                aria-controls={"approach-step-" + indice}
              >
                <span>{paso.number}</span>
                <h3>{paso.name}</h3>
                {abierto === indice ? <Minus size={18} /> : <Plus size={18} />}
              </button>
              <div id={"approach-step-" + indice} hidden={abierto !== indice}>
                <p>{paso.text}</p>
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
            {telefono ? (
              <a href={"tel:" + telefono} className="landing-pill dark">
                Hablemos de tu vehículo <ArrowUpRight size={17} />
              </a>
            ) : (
              <Enlace destino="/nosotros" className="landing-pill dark">
                Conoce cómo encontrarnos <ArrowUpRight size={17} />
              </Enlace>
            )}
            <Enlace destino="/catalogo" className="contact-catalog">
              O encuentra tu repuesto <ArrowRight size={15} />
            </Enlace>
          </div>
        </div>
      </section>
    </div>
  );
}
