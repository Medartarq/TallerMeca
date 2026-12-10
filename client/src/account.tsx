import { useState } from "react";
import { enviar, useAplicacion, Campo, Aviso } from "./lib";
export function Cuenta() {
  const { usuario, setUsuario, navegar } = useAplicacion();
  const [mensaje, setMensaje] = useState(""),
    [ocupado, setOcupado] = useState(false);
  async function enviarFormulario(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true);
    setMensaje("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    if (f.newPassword !== f.confirmPassword) {
      setMensaje("Las contraseñas nuevas no coinciden");
      setOcupado(false);
      return;
    }
    try {
      await enviar("/auth/password", {
        currentPassword: f.currentPassword,
        newPassword: f.newPassword,
      });
      setUsuario(null);
      navegar("/acceso");
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">MI CUENTA</span>
          <h1>{usuario?.name}</h1>
          <p>{usuario?.email}</p>
        </div>
      </div>
      <Aviso mensaje={mensaje} />
      <form className="panel form-grid" onSubmit={enviarFormulario}>
        <h2 className="wide">Cambiar contraseña</h2>
        <p className="wide">
          Se cerrarán todas tus sesiones después del cambio.
        </p>
        <Campo etiqueta="Contraseña actual">
          <input
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
          />
        </Campo>
        <Campo etiqueta="Nueva contraseña">
          <input
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
          />
        </Campo>
        <Campo etiqueta="Confirmar nueva contraseña">
          <input
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
          />
        </Campo>
        <button className="btn primary" disabled={ocupado}>
          Cambiar contraseña
        </button>
      </form>
    </>
  );
}
