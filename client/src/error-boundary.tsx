import { Component, type ErrorInfo, type ReactNode } from "react";

type Estado = { error: Error | null };

/** Evita que un fallo de renderizado deje la aplicación en blanco. */
export class ErrorBoundary extends Component<{ children: ReactNode }, Estado> {
  state: Estado = { error: null };
  static getDerivedStateFromError(error: Error): Estado {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Error de interfaz", error, info);
  }
  render() {
    if (this.state.error)
      return (
        <main className="section">
          <span className="eyebrow">ERROR INESPERADO</span>
          <h1>Algo no cargó correctamente.</h1>
          <p>
            Recarga la página para continuar. Si el problema persiste, contacta
            al taller.
          </p>
          <button
            className="btn primary"
            onClick={() => window.location.reload()}
          >
            Recargar página
          </button>
        </main>
      );
    return this.props.children;
  }
}
