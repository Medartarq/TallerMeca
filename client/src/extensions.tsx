import { useState } from "react";
import { Upload, Printer } from "lucide-react";
import { fromMilli } from "@taller/shared";
import { api, send, useData, useApp, Field, Alert, date, money } from "./lib";
export function ImageUpload({
  onUploaded,
  serviceId,
}: {
  onUploaded: (url: string) => void;
  serviceId?: number;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function upload(file: File) {
    setBusy(true);
    setMessage("");
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("Imagen de hasta 5 MB");
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
        reader.readAsDataURL(file);
      });
      const result = await send("/attachments", {
        name: file.name,
        content,
        public: !serviceId,
        ...(serviceId ? { serviceId } : {}),
      });
      onUploaded(result.url);
      setMessage("Imagen guardada.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="wide">
      <Field
        label={
          serviceId
            ? "Adjuntar evidencia privada (PNG/JPEG)"
            : "Subir imagen pública (PNG/JPEG)"
        }
      >
        <input
          type="file"
          accept="image/png,image/jpeg"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
          }}
        />
      </Field>
      {busy && <small>Subiendo…</small>}
      <Alert message={message} />
    </div>
  );
}
export function SaleExtras({
  order,
  refresh,
}: {
  order: any;
  refresh: () => void;
}) {
  const { user } = useApp();
  const [rev, setRev] = useState(0),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const { data } = useData<any>("/sales/" + order.id + "/returns", rev);
  const { data: warehouses } = useData<any[]>("/warehouses");
  async function submit(e: React.FormEvent<HTMLFormElement>, kind: string) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await send(
        "/sales/" + order.id + "/" + kind,
        kind === "returns"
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
      setMessage(
        "Operación registrada. Reembolso y stock se registran de forma independiente.",
      );
      setRev(rev + 1);
      refresh();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Alert message={message} />
      {order.status === "DELIVERED" && (
        <form
          className="panel form-grid"
          onSubmit={(e) => submit(e, "returns")}
        >
          <h2 className="wide">Devolución inspeccionada</h2>
          <Field label="Línea vendida">
            <select name="lineId" required>
              {order.lines.map((l: any) => (
                <option value={l.id} key={l.id}>
                  #{l.id} · {l.name} ({fromMilli(l.quantity_milli)})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Cantidad">
            <input
              name="quantity"
              type="number"
              min="0.001"
              step="0.001"
              required
            />
          </Field>
          <Field label="Almacén de recepción">
            <select name="warehouseId" required>
              {warehouses?.map((w) => (
                <option value={w.id} key={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Motivo y resultado de inspección">
            <input name="reason" required minLength={5} />
          </Field>
          <label className="text-link">
            <input type="checkbox" name="restock" /> Reintegrar al stock
            vendible
          </label>
          <button disabled={busy} className="btn secondary">
            Registrar devolución
          </button>
        </form>
      )}
      {user?.role === "ADMIN" && order.payment_cents > 0 && (
        <form
          className="panel form-grid"
          onSubmit={(e) => submit(e, "refunds")}
        >
          <h2 className="wide">Registrar reembolso manual</h2>
          <p className="wide">
            Registra aquí solo un reembolso ya realizado. Esta acción no
            transfiere dinero ni devuelve stock.
          </p>
          <Field label="Importe">
            <input
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              required
            />
          </Field>
          <Field label="Referencia del reembolso">
            <input name="reference" required minLength={3} />
          </Field>
          <button className="btn secondary" disabled={busy}>
            Registrar reembolso
          </button>
        </form>
      )}
      {(data?.returns.length > 0 || data?.refunds.length > 0) && (
        <section className="panel">
          <h2>Devoluciones y reembolsos</h2>
          {data.returns.map((x: any) => (
            <p key={"r" + x.id}>
              {x.name}: {fromMilli(x.quantity_milli)} ·{" "}
              {x.restock ? "Reintegrado al stock" : "Sin reintegrar"} ·{" "}
              {x.reason}
            </p>
          ))}
          {data.refunds.map((x: any) => (
            <p key={"f" + x.id}>
              {date(x.created_at)} · Reembolso{" "}
              {money(x.amount_cents, order.currency)} · {x.reference}
            </p>
          ))}
        </section>
      )}
    </>
  );
}
const systemNames = [
  "Dirección",
  "Frenos",
  "Suspensión",
  "Transmisión",
  "Motor",
  "Sistema eléctrico",
  "Carrocería y cabina",
];
export function ServiceExtras({
  service,
  refresh,
}: {
  service: any;
  refresh: () => void;
}) {
  const { user } = useApp();
  const [rev, setRev] = useState(0),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<any>(null);
  const { data: files } = useData<any[]>(
    "/attachments?serviceId=" + service.id,
    rev,
  );
  const { data: sold } = useData<any[]>(
    "/services/" + service.id + "/sold-materials",
    rev,
  );
  const { data: certificates } = useData<any[]>(
    "/services/" + service.id + "/certificates",
    rev,
  );
  const [systems, setSystems] = useState(
    systemNames.map((name) => ({
      name,
      result: "NO_INSPECCIONADO",
      observation: "",
    })),
  );
  async function link(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const f = Object.fromEntries(new FormData(e.currentTarget));
      await send("/services/" + service.id + "/sold-materials", {
        salesLineId: Number(f.salesLineId),
        quantity: f.quantity,
      });
      setRev(rev + 1);
      refresh();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function issue(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const f = Object.fromEntries(new FormData(e.currentTarget));
      await send("/services/" + service.id + "/certificates", {
        ...f,
        systems,
      });
      setRev(rev + 1);
      setMessage("Certificado emitido y conservado con sus datos históricos.");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Alert message={message} />
      <section className="panel">
        <h2>Evidencias del expediente</h2>
        <ImageUpload
          serviceId={service.id}
          onUploaded={() => setRev(rev + 1)}
        />
        <div className="evidence-grid">
          {files?.map((f) => (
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
      {user?.role !== "TECHNICIAN" &&
        !["DELIVERED", "CANCELLED"].includes(service.status) && (
          <form className="panel form-grid" onSubmit={link}>
            <h2 className="wide">Instalar una pieza ya vendida</h2>
            <p className="wide">
              Usa el ID de línea visible en el detalle del pedido entregado. La
              vinculación no descuenta stock nuevamente.
            </p>
            <Field label="ID de línea de venta">
              <input name="salesLineId" type="number" min="1" required />
            </Field>
            <Field label="Cantidad a instalar">
              <input
                name="quantity"
                type="number"
                min="0.001"
                step="0.001"
                required
              />
            </Field>
            <button className="btn secondary" disabled={busy}>
              Vincular pieza vendida
            </button>
          </form>
        )}
      {!!sold?.length && (
        <section className="panel">
          <h2>Piezas vendidas vinculadas (sin otra salida)</h2>
          {sold.map((x) => (
            <p key={x.id}>
              {x.sale_prefix || "PV"}-{x.order_id} · {x.sku} {x.name} ·{" "}
              {fromMilli(x.quantity_milli)} {x.unit}
            </p>
          ))}
        </section>
      )}
      {["READY", "DELIVERED"].includes(service.status) &&
        user?.role !== "TECHNICIAN" && (
          <form className="panel form-grid" onSubmit={issue}>
            <h2 className="wide">Emitir certificado de operatividad</h2>
            <p className="wide">
              Requiere revisión conforme de todos los sistemas. No se emite
              automáticamente por completar el inventario.
            </p>
            <div className="wide inventory-checks">
              {systems.map((s, index) => (
                <div key={s.name}>
                  <b>{s.name}</b>
                  <select
                    aria-label={"Inspección " + s.name}
                    value={s.result}
                    onChange={(e) =>
                      setSystems((old) =>
                        old.map((x, i) =>
                          i === index ? { ...x, result: e.target.value } : x,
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
                      setSystems((old) =>
                        old.map((x, i) =>
                          i === index
                            ? { ...x, observation: e.target.value }
                            : x,
                        ),
                      )
                    }
                  />
                </div>
              ))}
            </div>
            <Field label="Conclusión técnica">
              <textarea name="conclusion" required minLength={5} />
            </Field>
            <Field label="Condiciones aplicables">
              <textarea name="conditions" />
            </Field>
            <Field label="Responsable técnico">
              <input name="responsible" required minLength={2} />
            </Field>
            <button className="btn primary" disabled={busy}>
              Emitir certificado
            </button>
          </form>
        )}
      {!!certificates?.length && (
        <section className="panel">
          <h2>Certificados emitidos</h2>
          {certificates.map((c) => (
            <p key={c.id}>
              CM-{String(c.id).padStart(6, "0")} · {date(c.created_at)}{" "}
              <button className="text-link" onClick={() => setSelected(c)}>
                Preparar impresión
              </button>
            </p>
          ))}
          {selected && (
            <div className="action-row">
              <button className="btn secondary" onClick={() => window.print()}>
                <Printer size={16} /> Imprimir CM-{selected.id}
              </button>
              <button className="text-link" onClick={() => setSelected(null)}>
                Volver a imprimir checklist
              </button>
            </div>
          )}
        </section>
      )}
      {selected && <CertificateDocument record={selected} />}
    </>
  );
}
function CertificateDocument({ record }: { record: any }) {
  const s = record.snapshot,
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
        CM-{String(record.id).padStart(6, "0")} · {date(s.issuedAt)}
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
