import { useState } from "react";
import { Package, Plus, CheckCircle2 } from "lucide-react";
import { useAplicacion, Enlace, dinero, type Producto } from "./lib";
export function TarjetaProducto({ producto: p }: { producto: Producto }) {
  const { configuracion, agregar } = useAplicacion();
  const [agregado, setAgregado] = useState(false);
  return (
    <article className="product-card">
      <Enlace destino={"/productos/" + p.slug} className="product-photo">
        {p.imageUrl ? (
          <img src={p.imageUrl} alt={p.name} loading="lazy" />
        ) : (
          <Package size={75} strokeWidth={0.8} />
        )}
        <span className="product-category">{p.category}</span>
      </Enlace>
      <div className="product-info">
        <small>{p.brand || p.sku}</small>
        <Enlace destino={"/productos/" + p.slug}>
          <h3>{p.name}</h3>
        </Enlace>
        <span className="stock-note">
          {p.availableMilli > 0
            ? "Disponible para pedido"
            : "Sin disponibilidad"}
        </span>
        <div className="product-bottom">
          <strong>{dinero(p.priceCents, configuracion.currency)}</strong>
          <button
            className="add-btn"
            aria-label={"Agregar " + p.name}
            disabled={p.availableMilli <= 0}
            onClick={() => {
              agregar(p);
              setAgregado(true);
              setTimeout(() => setAgregado(false), 1800);
            }}
          >
            {agregado ? <CheckCircle2 size={18} /> : <Plus size={19} />}
          </button>
        </div>
      </div>
    </article>
  );
}
