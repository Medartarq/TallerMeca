import { useState } from "react";
import { Package, Plus, CheckCircle2 } from "lucide-react";
import { useApp, Link, money, type Product } from "./lib";
export function ProductCard({ p }: { p: Product }) {
  const { settings, add } = useApp();
  const [added, setAdded] = useState(false);
  return (
    <article className="product-card">
      <Link to={"/productos/" + p.slug} className="product-photo">
        {p.imageUrl ? (
          <img src={p.imageUrl} alt={p.name} loading="lazy" />
        ) : (
          <Package size={75} strokeWidth={0.8} />
        )}
        <span className="product-category">{p.category}</span>
      </Link>
      <div className="product-info">
        <small>{p.brand || p.sku}</small>
        <Link to={"/productos/" + p.slug}>
          <h3>{p.name}</h3>
        </Link>
        <span className="stock-note">
          {p.availableMilli > 0
            ? "Disponible para pedido"
            : "Sin disponibilidad"}
        </span>
        <div className="product-bottom">
          <strong>{money(p.priceCents, settings.currency)}</strong>
          <button
            className="add-btn"
            aria-label={"Agregar " + p.name}
            disabled={p.availableMilli <= 0}
            onClick={() => {
              add(p);
              setAdded(true);
              setTimeout(() => setAdded(false), 1800);
            }}
          >
            {added ? <CheckCircle2 size={18} /> : <Plus size={19} />}
          </button>
        </div>
      </div>
    </article>
  );
}
