import { useState } from "react";
import { send, useApp, Field, Alert } from "./lib";
export function Account() {
  const { user, setUser, navigate } = useApp();
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    if (f.newPassword !== f.confirmPassword) {
      setMessage("Las contraseñas nuevas no coinciden");
      setBusy(false);
      return;
    }
    try {
      await send("/auth/password", {
        currentPassword: f.currentPassword,
        newPassword: f.newPassword,
      });
      setUser(null);
      navigate("/acceso");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">MI CUENTA</span>
          <h1>{user?.name}</h1>
          <p>{user?.email}</p>
        </div>
      </div>
      <Alert message={message} />
      <form className="panel form-grid" onSubmit={submit}>
        <h2 className="wide">Cambiar contraseña</h2>
        <p className="wide">
          Se cerrarán todas tus sesiones después del cambio.
        </p>
        <Field label="Contraseña actual">
          <input
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
          />
        </Field>
        <Field label="Nueva contraseña">
          <input
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
          />
        </Field>
        <Field label="Confirmar nueva contraseña">
          <input
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
          />
        </Field>
        <button className="btn primary" disabled={busy}>
          Cambiar contraseña
        </button>
      </form>
    </>
  );
}
