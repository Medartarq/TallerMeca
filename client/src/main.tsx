import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider, useApp } from "./lib";
import { Storefront } from "./storefront";
import { Admin, Access } from "./admin";
import "./styles.css";
function App() {
  const { path } = useApp();
  return path === "/acceso" ? (
    <Access />
  ) : path === "/app" || path.startsWith("/app/") ? (
    <Admin />
  ) : (
    <Storefront />
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Provider>
      <App />
    </Provider>
  </StrictMode>,
);
