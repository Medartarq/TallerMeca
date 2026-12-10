import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { defaultSettings, fromMilli, type Settings } from "@taller/shared";
export type Producto = {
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
export type ArticuloCarrito = { product: Producto; quantity: string };
const MAXIMO_MILESIMAS = 999_999_999_999;
/** Convierte una cantidad de texto a milésimas enteras, o null si no es válida. */
export function milesimasDeCantidad(valor: string): number | null {
  const cantidad = Number(valor);
  if (!Number.isFinite(cantidad) || cantidad <= 0) return null;
  const milesimas = Math.round(cantidad * 1000);
  return Number.isSafeInteger(milesimas) &&
    milesimas > 0 &&
    milesimas <= MAXIMO_MILESIMAS
    ? milesimas
    : null;
}
export function normalizarCantidad(valor: string): string | null {
  const milesimas = milesimasDeCantidad(valor);
  return milesimas === null ? null : fromMilli(milesimas);
}
export type Usuario = {
  id: number;
  name: string;
  email: string;
  role: "ADMIN" | "ADVISOR" | "TECHNICIAN";
};
export async function api<T = any>(
  ruta: string,
  opciones: RequestInit = {},
): Promise<T> {
  const respuesta = await fetch("/api/v1" + ruta, {
    ...opciones,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...opciones.headers },
  });
  const cuerpo = await respuesta.text();
  let datos;
  try {
    datos = cuerpo ? JSON.parse(cuerpo) : null;
  } catch {
    throw new Error("El servidor devolvió una respuesta inesperada");
  }
  if (!respuesta.ok)
    throw Object.assign(
      new Error(datos?.error || "No se pudo completar la operación"),
      { status: respuesta.status, code: datos?.code },
    );
  return datos as T;
}
export const enviar = (
  ruta: string,
  cuerpo: unknown,
  method = "POST",
  clave?: string,
) =>
  api(ruta, {
    method,
    body: JSON.stringify(cuerpo),
    headers: clave ? { "Idempotency-Key": clave } : {},
  });
export const dinero = (cents: number, moneda = "PEN") =>
  new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: moneda,
  }).format(cents / 100);
export const fecha = (s: string) => new Date(s).toLocaleString("es-PE");
export const etiquetas: Record<string, string> = {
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
export function useDatos<T>(
  ruta: string,
  revision = 0,
): { datos: T | null; error: string; cargando: boolean } {
  const [datos, setDatos] = useState<T | null>(null),
    [error, setError] = useState(""),
    [cargando, setCargando] = useState(true);
  useEffect(() => {
    let activo = true;
    setCargando(true);
    setError("");
    api<T>(ruta)
      .then((v) => {
        if (activo) setDatos(v);
      })
      .catch((e) => {
        if (activo) setError(e.message);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [ruta, revision]);
  return { datos, error, cargando };
}
const Contexto = createContext<any>(null);
export function Proveedor({ children }: { children: ReactNode }) {
  const [ruta, setRuta] = useState(location.pathname),
    [configuracion, setConfiguracion] = useState<Settings>(defaultSettings),
    [errorSitio, setErrorSitio] = useState(""),
    [configuracionLista, setConfiguracionLista] = useState(false),
    [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carrito, setCarrito] = useState<ArticuloCarrito[]>(() => {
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
                milesimasDeCantidad(x.quantity) !== null,
            )
            .slice(0, 50)
            .map((x) => ({ ...x, quantity: normalizarCantidad(x.quantity)! }))
        : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    const escucha = () => setRuta(location.pathname);
    window.addEventListener("popstate", escucha);
    return () => window.removeEventListener("popstate", escucha);
  }, []);
  useEffect(() => {
    localStorage.setItem("taller-cart-v1", JSON.stringify(carrito));
  }, [carrito]);
  useEffect(() => {
    api<Settings>("/public/site")
      .then(setConfiguracion)
      .catch((e) => setErrorSitio(e.message));
    api<Usuario>("/auth/me")
      .then(setUsuario)
      .catch(() => {});
  }, []);
  useEffect(() => {
    let activo = true;
    if (!usuario) {
      setConfiguracionLista(true);
      return;
    }
    setConfiguracionLista(false);
    api<Settings>("/staff/settings")
      .then((s) => {
        if (activo) setConfiguracion(s);
      })
      .catch(() => {})
      .finally(() => {
        if (activo) setConfiguracionLista(true);
      });
    return () => {
      activo = false;
    };
  }, [usuario?.id]);
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--brand",
      configuracion.primaryColor,
    );
    document.title = configuracion.name + " · Taller y repuestos";
  }, [configuracion]);
  const navegar = (hacia: string) => {
    const destino = new URL(hacia, location.origin);
    history.pushState({}, "", destino.pathname + destino.search + destino.hash);
    setRuta(destino.pathname);
    window.scrollTo(0, 0);
  };
  function agregar(producto: Producto, cantidadTexto = "1") {
    const milesimas = milesimasDeCantidad(cantidadTexto);
    if (milesimas === null) return;
    setCarrito((anteriores) => {
      const indice = anteriores.findIndex((x) => x.product.id === producto.id);
      if (indice === -1)
        return [
          ...anteriores,
          { product: producto, quantity: fromMilli(milesimas) },
        ];
      const actual = milesimasDeCantidad(anteriores[indice].quantity) ?? 0;
      const total = actual + milesimas;
      if (total > MAXIMO_MILESIMAS) return anteriores;
      return anteriores.map((x, i) =>
        i === indice ? { product: producto, quantity: fromMilli(total) } : x,
      );
    });
  }
  return (
    <Contexto.Provider
      value={{
        ruta,
        navegar,
        configuracion,
        setConfiguracion,
        errorSitio,
        usuario,
        setUsuario,
        configuracionLista,
        carrito,
        setCarrito,
        agregar,
      }}
    >
      {children}
    </Contexto.Provider>
  );
}
export const useAplicacion = () =>
  useContext(Contexto) as {
    ruta: string;
    navegar: (s: string) => void;
    configuracion: Settings;
    setConfiguracion: (s: Settings) => void;
    errorSitio: string;
    usuario: Usuario | null;
    setUsuario: (u: Usuario | null) => void;
    configuracionLista: boolean;
    carrito: ArticuloCarrito[];
    setCarrito: React.Dispatch<React.SetStateAction<ArticuloCarrito[]>>;
    agregar: (p: Producto, cantidadTexto?: string) => void;
  };
export function Enlace({
  destino,
  children,
  className = "",
  "aria-label": ariaLabel,
}: {
  destino: string;
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  const { navegar } = useAplicacion();
  return (
    <a
      href={destino}
      className={className}
      aria-label={ariaLabel}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
          e.preventDefault();
          navegar(destino);
        }
      }}
    >
      {children}
    </a>
  );
}
export function Aviso({ mensaje }: { mensaje: string }) {
  return mensaje ? (
    <div className="alert" role="alert">
      {mensaje}
    </div>
  ) : null;
}
export function Vacio({
  titulo,
  descripcion,
}: {
  titulo: string;
  descripcion: string;
}) {
  return (
    <div className="empty">
      <span className="eyebrow">SIN REGISTROS</span>
      <h3>{titulo}</h3>
      <p>{descripcion}</p>
    </div>
  );
}
export function Cargando() {
  return (
    <div className="empty" role="status">
      Cargando información…
    </div>
  );
}
export function Campo({
  etiqueta,
  children,
}: {
  etiqueta: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{etiqueta}</span>
      {children}
    </label>
  );
}
export function Insignia({ valor }: { valor: string }) {
  return (
    <span
      className={
        "badge " +
        (valor === "DELIVERED" || valor === "CONSUMED"
          ? "green"
          : valor === "CANCELLED" || valor === "EXPIRED"
            ? "red"
            : "")
      }
    >
      {etiquetas[valor] || valor}
    </span>
  );
}
