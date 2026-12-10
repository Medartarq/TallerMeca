import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Proveedor, useAplicacion } from "./lib";
import { Escaparate } from "./storefront";
import { Panel, Acceso } from "./admin";
import { ErrorBoundary } from "./error-boundary";
import "./styles.css";
function Aplicacion() {
  const { ruta } = useAplicacion();
  return ruta === "/acceso" ? (
    <Acceso />
  ) : ruta === "/app" || ruta.startsWith("/app/") ? (
    <Panel />
  ) : (
    <Escaparate />
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <Proveedor>
        <Aplicacion />
      </Proveedor>
    </ErrorBoundary>
  </StrictMode>,
);
