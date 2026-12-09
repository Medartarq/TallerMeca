import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { defaultSettings, fromMilli, type Settings } from "@taller/shared";
export type Product = {
  id: number;
  sku: string;
  slug: string;
  name: string;
  category: string;
  brand: string;
  description: string;
  compatibility: string;
  imageUrl: string;
  unit: string;
  precision: number;
  priceCents: number;
  published: boolean;
  featured: boolean;
  active: boolean;
  availableMilli: number;
};
export type CartItem = { product: Product; quantity: string };
const MAX_QUANTITY_MILLI = 999_999_999_999;
/** Convierte una cantidad de texto a milésimas enteras, o null si no es válida. */
export function quantityMilli(value: string): number | null {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const milli = Math.round(amount * 1000);
  return Number.isSafeInteger(milli) && milli > 0 && milli <= MAX_QUANTITY_MILLI
    ? milli
    : null;
}
export function normalizeQuantity(value: string): string | null {
  const milli = quantityMilli(value);
  return milli === null ? null : fromMilli(milli);
}
export type User = {
  id: number;
  name: string;
  email: string;
  role: "ADMIN" | "ADVISOR" | "TECHNICIAN";
};
export async function api<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch("/api/v1" + path, {
    ...options,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const body = await response.text();
  let data;
  try {
    data = body ? JSON.parse(body) : null;
  } catch {
    throw new Error("El servidor devolvió una respuesta inesperada");
  }
  if (!response.ok)
    throw Object.assign(
      new Error(data?.error || "No se pudo completar la operación"),
      { status: response.status, code: data?.code },
    );
  return data as T;
}
export const send = (
  path: string,
  body: unknown,
  method = "POST",
  key?: string,
) =>
  api(path, {
    method,
    body: JSON.stringify(body),
    headers: key ? { "Idempotency-Key": key } : {},
  });
export const money = (cents: number, currency = "PEN") =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency }).format(
    cents / 100,
  );
export const date = (s: string) => new Date(s).toLocaleString("es-PE");
export const labels: Record<string, string> = {
  ADMIN: "Administrador",
  ADVISOR: "Asesor",
  TECHNICIAN: "Técnico",
  PENDING: "Por confirmar",
  CONFIRMED: "Confirmado",
  READY: "Listo para entrega",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
  EXPIRED: "Vencido",
  RECEIVED: "Recepcionado",
  EVALUATING: "En evaluación",
  WORKING: "En trabajo",
  VERIFYING: "En verificación",
  ACTIVE: "Reservado",
  CONSUMED: "Consumido",
  RELEASED: "Liberado",
};
export function useData<T>(path: string, revision = 0) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    api<T>(path)
      .then((v) => {
        if (alive) setData(v);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [path, revision]);
  return { data, error, loading };
}
const Context = createContext<any>(null);
export function Provider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(location.pathname),
    [settings, setSettings] = useState<Settings>(defaultSettings),
    [siteError, setSiteError] = useState(""),
    [settingsReady, setSettingsReady] = useState(false),
    [user, setUser] = useState<User | null>(null);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem("taller-cart-v1") || "[]");
      return Array.isArray(v)
        ? v
            .filter(
              (x) =>
                x &&
                typeof x.quantity === "string" &&
                x.product &&
                Number.isSafeInteger(x.product.id) &&
                quantityMilli(x.quantity) !== null,
            )
            .slice(0, 50)
            .map((x) => ({ ...x, quantity: normalizeQuantity(x.quantity)! }))
        : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    const listener = () => setPath(location.pathname);
    window.addEventListener("popstate", listener);
    return () => window.removeEventListener("popstate", listener);
  }, []);
  useEffect(() => {
    localStorage.setItem("taller-cart-v1", JSON.stringify(cart));
  }, [cart]);
  useEffect(() => {
    api<Settings>("/public/site")
      .then(setSettings)
      .catch((e) => setSiteError(e.message));
    api<User>("/auth/me")
      .then(setUser)
      .catch(() => {});
  }, []);
  useEffect(() => {
    let alive = true;
    if (!user) {
      setSettingsReady(true);
      return;
    }
    setSettingsReady(false);
    api<Settings>("/staff/settings")
      .then((s) => {
        if (alive) setSettings(s);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setSettingsReady(true);
      });
    return () => {
      alive = false;
    };
  }, [user?.id]);
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--brand",
      settings.primaryColor,
    );
    document.title = settings.name + " · Taller y repuestos";
  }, [settings]);
  const navigate = (to: string) => {
    const destination = new URL(to, location.origin);
    history.pushState(
      {},
      "",
      destination.pathname + destination.search + destination.hash,
    );
    setPath(destination.pathname);
    window.scrollTo(0, 0);
  };
  function add(product: Product, quantity = "1") {
    const amount = quantityMilli(quantity);
    if (amount === null) return;
    setCart((old) => {
      const index = old.findIndex((x) => x.product.id === product.id);
      if (index === -1)
        return [...old, { product, quantity: fromMilli(amount) }];
      const current = quantityMilli(old[index].quantity) ?? 0;
      const total = current + amount;
      if (total > MAX_QUANTITY_MILLI) return old;
      return old.map((x, i) =>
        i === index ? { product, quantity: fromMilli(total) } : x,
      );
    });
  }
  return (
    <Context.Provider
      value={{
        path,
        navigate,
        settings,
        setSettings,
        siteError,
        user,
        setUser,
        settingsReady,
        cart,
        setCart,
        add,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useApp = () =>
  useContext(Context) as {
    path: string;
    navigate: (s: string) => void;
    settings: Settings;
    setSettings: (s: Settings) => void;
    siteError: string;
    user: User | null;
    setUser: (u: User | null) => void;
    settingsReady: boolean;
    cart: CartItem[];
    setCart: React.Dispatch<React.SetStateAction<CartItem[]>>;
    add: (p: Product, q?: string) => void;
  };
export function Link({
  to,
  children,
  className = "",
  "aria-label": ariaLabel,
}: {
  to: string;
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  const { navigate } = useApp();
  return (
    <a
      href={to}
      className={className}
      aria-label={ariaLabel}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
          e.preventDefault();
          navigate(to);
        }
      }}
    >
      {children}
    </a>
  );
}
export function Alert({ message }: { message: string }) {
  return message ? (
    <div className="alert" role="alert">
      {message}
    </div>
  ) : null;
}
export function Empty({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="empty">
      <span className="eyebrow">SIN REGISTROS</span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}
export function Loading() {
  return (
    <div className="empty" role="status">
      Cargando información…
    </div>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Badge({ value }: { value: string }) {
  return (
    <span
      className={
        "badge " +
        (value === "DELIVERED" || value === "CONSUMED"
          ? "green"
          : value === "CANCELLED" || value === "EXPIRED"
            ? "red"
            : "")
      }
    >
      {labels[value] || value}
    </span>
  );
}
