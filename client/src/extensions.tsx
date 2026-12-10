import { useState } from "react";
import { Upload, Printer } from "lucide-react";
import { fromMilli } from "@taller/shared";
import {
  api,
  enviar,
  useDatos,
  useAplicacion,
  Campo,
  Aviso,
  fecha,
  dinero,
} from "./lib";
export function SubirImagen({
  alSubir: onUploaded,
  serviceId,
}: {
  alSubir: (url: string) => void;
  serviceId?: number;
}) {
  const [ocupado, setOcupado] = useState(false),
    [mensaje, setMensaje] = useState("");
  async function subir(archivo: File) {
    setOcupado(true);
    setMensaje("");
    try {
      if (archivo.size > 5 * 1024 * 1024)
        throw new Error("Imagen de hasta 5 MB");
      const contenido = await new Promise<string>((resolve, reject) => {
        const lector = new FileReader();
        lector.onload = () => resolve(String(lector.result).split(",")[1]);
        lector.onerror = () => reject(new Error("No se pudo leer el archivo"));
        lector.readAsDataURL(archivo);
      });
      const resultado = await enviar("/attachments", {
        name: archivo.name,
        content: contenido,
        public: !serviceId,
        ...(serviceId ? { serviceId } : {}),
      });
      onUploaded(resultado.url);
      setMensaje("Imagen guardada.");
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="wide">
      <Campo
        etiqueta={
          serviceId
            ? "Adjuntar evidencia privada (PNG/JPEG)"
            : "Subir imagen pública (PNG/JPEG)"
        }
      >
        <input
          type="file"
          accept="image/png,image/jpeg"
          disabled={ocupado}
          onChange={(e) => {
            const archivo = e.target.files?.[0];
            if (archivo) void subir(archivo);
          }}
        />
      </Campo>
      {ocupado && <small>Subiendo…</small>}
      <Aviso mensaje={mensaje} />
    </div>
  );
}
export function ExtrasVenta({
  pedido,
  recargar,
}: {
  pedido: any;
  recargar: () => void;
}) {
  const { usuario } = useAplicacion();
  const [revision, setRevision] = useState(0),
    [mensaje, setMensaje] = useState(""),
    [ocupado, setOcupado] = useState(false);
  const { datos } = useDatos<any>("/sales/" + pedido.id + "/returns", revision);
  const { datos: almacenes } = useDatos<any[]>("/warehouses");
  async function enviarFormulario(
    e: React.FormEvent<HTMLFormElement>,
    tipo: string,
  ) {
    e.preventDefault();
    setOcupado(true);
    setMensaje("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await enviar(
        "/sales/" + pedido.id + "/" + tipo,
        tipo === "returns"
          ? {
              ...f,
              lineId: Number(f.lineId),
              warehouseId: Number(f.warehouseId),
              restock: f.restock === "on",
            }
          : f,
        "POST",
        crypto.randomUUID(),
      );
      setMensaje(
        "Operación registrada. Reembolso y stock se registran de forma independiente.",
      );
      setRevision(revision + 1);
      recargar();
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <>
      <Aviso mensaje={mensaje} />
      {pedido.status === "DELIVERED" && (
        <form
          className="panel form-grid"
          onSubmit={(e) => enviarFormulario(e, "returns")}
        >
          <h2 className="wide">Devolución inspeccionada</h2>
          <Campo etiqueta="Línea vendida">
            <select name="lineId" required>
              {pedido.lines.map((l: any) => (
                <option value={l.id} key={l.id}>
                  #{l.id} · {l.name} ({fromMilli(l.quantity_milli)})
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Cantidad">
            <input
              name="quantity"
              type="number"
              min="0.001"
              step="0.001"
              required
            />
          </Campo>
          <Campo etiqueta="Almacén de recepción">
            <select name="warehouseId" required>
              {almacenes?.map((w) => (
                <option value={w.id} key={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Motivo y resultado de inspección">
            <input name="reason" required minLength={5} />
          </Campo>
          <label className="text-link">
            <input type="checkbox" name="restock" /> Reintegrar al stock
            vendible
          </label>
          <button disabled={ocupado} className="btn secondary">
            Registrar devolución
          </button>
        </form>
      )}
      {usuario?.role === "ADMIN" && pedido.payment_cents > 0 && (
        <form
          className="panel form-grid"
          onSubmit={(e) => enviarFormulario(e, "refunds")}
        >
          <h2 className="wide">Registrar reembolso manual</h2>
          <p className="wide">
            Registra aquí solo un reembolso ya realizado. Esta acción no
            transfiere dinero ni devuelve stock.
          </p>
          <Campo etiqueta="Importe">
            <input
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              required
            />
          </Campo>
          <Campo etiqueta="Referencia del reembolso">
            <input name="reference" required minLength={3} />
          </Campo>
          <button className="btn secondary" disabled={ocupado}>
            Registrar reembolso
          </button>
        </form>
      )}
      {(datos?.returns.length > 0 || datos?.refunds.length > 0) && (
        <section className="panel">
          <h2>Devoluciones y reembolsos</h2>
          {datos.returns.map((x: any) => (
            <p key={"r" + x.id}>
              {x.name}: {fromMilli(x.quantity_milli)} ·{" "}
              {x.restock ? "Reintegrado al stock" : "Sin reintegrar"} ·{" "}
              {x.reason}
            </p>
          ))}
          {datos.refunds.map((x: any) => (
            <p key={"f" + x.id}>
              {fecha(x.created_at)} · Reembolso{" "}
              {dinero(x.amount_cents, pedido.currency)} · {x.reference}
            </p>
          ))}
        </section>
      )}
    </>
  );
}
const nombresSistema = [
  "Dirección",
  "Frenos",
  "Suspensión",
  "Transmisión",
  "Motor",
  "Sistema eléctrico",
  "Carrocería y cabina",
];
export function ExtrasServicio({
  servicio,
  recargar,
}: {
  servicio: any;
  recargar: () => void;
}) {
  const { usuario } = useAplicacion();
  const [revision, setRevision] = useState(0),
    [mensaje, setMensaje] = useState(""),
    [ocupado, setOcupado] = useState(false),
    [seleccionado, setSeleccionado] = useState<any>(null);
  const { datos: archivos } = useDatos<any[]>(
    "/attachments?serviceId=" + servicio.id,
    revision,
  );
  const { datos: vendidos } = useDatos<any[]>(
    "/services/" + servicio.id + "/sold-materials",
    revision,
  );
  const { datos: certificados } = useDatos<any[]>(
    "/services/" + servicio.id + "/certificates",
    revision,
  );
  const [sistemas, setSistemas] = useState(
    nombresSistema.map((nombre) => ({
      name: nombre,
      result: "NO_INSPECCIONADO",
      observation: "",
    })),
  );
  async function vincular(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true);
    try {
      const f = Object.fromEntries(new FormData(e.currentTarget));
      await enviar("/services/" + servicio.id + "/sold-materials", {
        salesLineId: Number(f.salesLineId),
        quantity: f.quantity,
      });
      setRevision(revision + 1);
      recargar();
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  async function emitir(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true);
    setMensaje("");
    try {
      const f = Object.fromEntries(new FormData(e.currentTarget));
      await enviar("/services/" + servicio.id + "/certificates", {
        ...f,
        systems: sistemas,
      });
      setRevision(revision + 1);
      setMensaje("Certificado emitido y conservado con sus datos históricos.");
    } catch (e) {
      setMensaje((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <>
      <Aviso mensaje={mensaje} />
      <section className="panel">
        <h2>Evidencias del expediente</h2>
        <SubirImagen
          serviceId={servicio.id}
          alSubir={() => setRevision(revision + 1)}
        />
        <div className="evidence-grid">
          {archivos?.map((f) => (
            <a
              href={"/api/v1/attachments/" + f.id}
              target="_blank"
              rel="noreferrer"
              key={f.id}
            >
              <img src={"/api/v1/attachments/" + f.id} alt={f.original_name} />
              <small>{f.original_name}</small>
            </a>
          ))}
        </div>
      </section>
      {usuario?.role !== "TECHNICIAN" &&
        !["DELIVERED", "CANCELLED"].includes(servicio.status) && (
          <form className="panel form-grid" onSubmit={vincular}>
            <h2 className="wide">Instalar una pieza ya vendida</h2>
            <p className="wide">
              Usa el ID de línea visible en el detalle del pedido entregado. La
              vinculación no descuenta stock nuevamente.
            </p>
            <Campo etiqueta="ID de línea de venta">
              <input name="salesLineId" type="number" min="1" required />
            </Campo>
            <Campo etiqueta="Cantidad a instalar">
              <input
                name="quantity"
                type="number"
                min="0.001"
                step="0.001"
                required
              />
            </Campo>
            <button className="btn secondary" disabled={ocupado}>
              Vincular pieza vendida
            </button>
          </form>
        )}
      {!!vendidos?.length && (
        <section className="panel">
          <h2>Piezas vendidas vinculadas (sin otra salida)</h2>
          {vendidos.map((x) => (
            <p key={x.id}>
              {x.sale_prefix || "PV"}-{x.order_id} · {x.sku} {x.name} ·{" "}
              {fromMilli(x.quantity_milli)} {x.unit}
            </p>
          ))}
        </section>
      )}
      {["READY", "DELIVERED"].includes(servicio.status) &&
        usuario?.role !== "TECHNICIAN" && (
          <form className="panel form-grid" onSubmit={emitir}>
            <h2 className="wide">Emitir certificado de operatividad</h2>
            <p className="wide">
              Requiere revisión conforme de todos los sistemas. No se emite
              automáticamente por completar el inventario.
            </p>
            <div className="wide inventory-checks">
              {sistemas.map((s, indice) => (
                <div key={s.name}>
                  <b>{s.name}</b>
                  <select
                    aria-label={"Inspección " + s.name}
                    value={s.result}
                    onChange={(e) =>
                      setSistemas((anteriores) =>
                        anteriores.map((x, i) =>
                          i === indice ? { ...x, result: e.target.value } : x,
                        ),
                      )
                    }
                  >
                    <option value="NO_INSPECCIONADO">Sin inspeccionar</option>
                    <option value="OK">Conforme</option>
                    <option value="OBSERVADO">Observado</option>
                  </select>
                  <input
                    aria-label={"Observación de " + s.name}
                    placeholder="Observaciones"
                    value={s.observation}
                    onChange={(e) =>
                      setSistemas((anteriores) =>
                        anteriores.map((x, i) =>
                          i === indice
                            ? { ...x, observation: e.target.value }
                            : x,
                        ),
                      )
                    }
                  />
                </div>
              ))}
            </div>
            <Campo etiqueta="Conclusión técnica">
              <textarea name="conclusion" required minLength={5} />
            </Campo>
            <Campo etiqueta="Condiciones aplicables">
              <textarea name="conditions" />
            </Campo>
            <Campo etiqueta="Responsable técnico">
              <input name="responsible" required minLength={2} />
            </Campo>
            <button className="btn primary" disabled={ocupado}>
              Emitir certificado
            </button>
          </form>
        )}
      {!!certificados?.length && (
        <section className="panel">
          <h2>Certificados emitidos</h2>
          {certificados.map((c) => (
            <p key={c.id}>
              CM-{String(c.id).padStart(6, "0")} · {fecha(c.created_at)}{" "}
              <button className="text-link" onClick={() => setSeleccionado(c)}>
                Preparar impresión
              </button>
            </p>
          ))}
          {seleccionado && (
            <div className="action-row">
              <button className="btn secondary" onClick={() => window.print()}>
                <Printer size={16} /> Imprimir CM-{seleccionado.id}
              </button>
              <button
                className="text-link"
                onClick={() => setSeleccionado(null)}
              >
                Volver a imprimir checklist
              </button>
            </div>
          )}
        </section>
      )}
      {seleccionado && <DocumentoCertificado registro={seleccionado} />}
    </>
  );
}
function DocumentoCertificado({ registro }: { registro: any }) {
  const s = registro.snapshot,
    w = s.workshop,
    v = s.vehicle;
  return (
    <article className="certificate-print">
      <header>
        {w.logoUrl && <img src={w.logoUrl} alt="" />}
        <h1>{w.legalName || w.name}</h1>
        <p>
          {w.address} · {w.phone}
        </p>
      </header>
      <h2>CERTIFICADO DE MANTENIMIENTO Y OPERATIVIDAD</h2>
      <p>
        CM-{String(registro.id).padStart(6, "0")} · {fecha(s.issuedAt)}
      </p>
      <p>
        Cliente: <b>{v.customer}</b> · Placa: <b>{v.plate}</b>
      </p>
      <p>
        {v.brand} {v.model} · Motor {v.engine} · VIN {v.vin} · Año {v.year}
      </p>
      <p>
        Kilometraje: {v.mileage} km · Servicio: {v.kind} {v.interval}
      </p>
      <table>
        <thead>
          <tr>
            <th>Sistema inspeccionado</th>
            <th>Resultado</th>
            <th>Observaciones</th>
          </tr>
        </thead>
        <tbody>
          {s.systems.map((x: any) => (
            <tr key={x.name}>
              <td>{x.name}</td>
              <td>Conforme</td>
              <td>{x.observation || "Ninguna"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Conclusión</h3>
      <p>{s.conclusion}</p>
      <h3>Condiciones</h3>
      <p>{s.conditions || "No se registraron condiciones adicionales."}</p>
      <h3>Verificación del servicio</h3>
      <p>{s.verification}</p>
      <footer>
        ________________________________
        <p>{s.responsible} · Responsable técnico</p>
      </footer>
    </article>
  );
}
