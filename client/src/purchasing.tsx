import { useState } from "react";
import {
  useData,
  useApp,
  send,
  Field,
  Alert,
  Empty,
  money,
  date,
  type Product,
} from "./lib";
const blank = { name: "", taxId: "", phone: "", email: "", active: true };
export function Suppliers() {
  const { user } = useApp();
  const [rev, setRev] = useState(0),
    [edit, setEdit] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const { data, error: loadError } = useData<any[]>("/suppliers", rev);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { id, ...v } = edit;
      await send("/suppliers" + (id ? "/" + id : ""), v, id ? "PUT" : "POST");
      setRev(rev + 1);
      setEdit(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ABASTECIMIENTO</span>
          <h1>Proveedores de confianza.</h1>
          <p>Datos y referencias para los ingresos de repuestos.</p>
        </div>
        {user?.role === "ADMIN" && (
          <button className="btn primary" onClick={() => setEdit({ ...blank })}>
            Nuevo proveedor
          </button>
        )}
      </div>
      <Alert message={error || loadError} />
      <section className="panel">
        {data?.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Proveedor</th>
                  <th>Identificación</th>
                  <th>Contacto</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{s.taxId}</td>
                    <td>
                      {s.phone}
                      <small>{s.email}</small>
                    </td>
                    <td>{s.active ? "Activo" : "Inactivo"}</td>
                    <td>
                      {user?.role === "ADMIN" && (
                        <button
                          className="text-link"
                          onClick={() =>
                            setEdit({ ...s, active: Boolean(s.active) })
                          }
                        >
                          Editar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="Agrega tus proveedores"
            description="Los ingresos con documento vinculan proveedor, productos y almacén."
          />
        )}
      </section>
      {edit && (
        <form className="panel form-grid" onSubmit={save}>
          <h2 className="wide">Datos del proveedor</h2>
          {[
            ["name", "Nombre / razón social"],
            ["taxId", "Identificación fiscal"],
            ["phone", "Teléfono"],
            ["email", "Correo"],
          ].map(([key, label]) => (
            <Field key={key} label={label}>
              <input
                required={key === "name"}
                value={edit[key]}
                onChange={(e) => setEdit({ ...edit, [key]: e.target.value })}
              />
            </Field>
          ))}
          <label className="text-link">
            <input
              type="checkbox"
              checked={edit.active}
              onChange={(e) => setEdit({ ...edit, active: e.target.checked })}
            />{" "}
            Activo
          </label>
          <div className="action-row">
            <button className="btn primary" disabled={busy}>
              Guardar proveedor
            </button>
            <button
              className="btn secondary"
              type="button"
              onClick={() => setEdit(null)}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </>
  );
}
export function ReceiptForm({ refresh }: { refresh: () => void }) {
  const { settings } = useApp();
  const [rev, setRev] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [items, setItems] = useState([
      { productId: 0, quantity: "1", unitCost: "0.00" },
    ]);
  const { data: suppliers } = useData<any[]>("/suppliers");
  const { data: products } = useData<Product[]>("/products");
  const { data: warehouses } = useData<any[]>("/warehouses", rev);
  const { data: receipts } = useData<any[]>("/inventory/receipts", rev);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await send(
        "/inventory/receipts",
        {
          supplierId: Number(f.supplierId),
          warehouseId: Number(f.warehouseId),
          documentReference: f.documentReference,
          items,
        },
        "POST",
        crypto.randomUUID(),
      );
      setRev(rev + 1);
      refresh();
      setItems([{ productId: 0, quantity: "1", unitCost: "0.00" }]);
      setError("Ingreso registrado.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Ingreso con proveedor y documento</h2>
        <span>Costos internos · Solo administración</span>
      </div>
      <Alert message={error} />
      <form className="form-grid" onSubmit={save}>
        <Field label="Proveedor">
          <select name="supplierId" required>
            <option value="">Selecciona proveedor</option>
            {suppliers
              ?.filter((s) => s.active)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Almacén de recepción">
          <select name="warehouseId" required>
            {warehouses?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Documento / referencia">
          <input name="documentReference" required minLength={2} />
        </Field>
        <div className="wide table-scroll">
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                <th>Cantidad</th>
                <th>Costo unitario ({settings.currency})</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={index}>
                  <td>
                    <select
                      required
                      aria-label={"Producto de ingreso " + (index + 1)}
                      value={item.productId || ""}
                      onChange={(e) =>
                        setItems((old) =>
                          old.map((x, i) =>
                            i === index
                              ? { ...x, productId: Number(e.target.value) }
                              : x,
                          ),
                        )
                      }
                    >
                      <option value="">Selecciona SKU</option>
                      {products
                        ?.filter((p) => p.active)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} · {p.name}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td>
                    <input
                      aria-label={"Cantidad de ingreso " + (index + 1)}
                      type="number"
                      min="0.001"
                      step="0.001"
                      required
                      value={item.quantity}
                      onChange={(e) =>
                        setItems((old) =>
                          old.map((x, i) =>
                            i === index
                              ? { ...x, quantity: e.target.value }
                              : x,
                          ),
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      aria-label={"Costo de ingreso " + (index + 1)}
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={item.unitCost}
                      onChange={(e) =>
                        setItems((old) =>
                          old.map((x, i) =>
                            i === index
                              ? { ...x, unitCost: e.target.value }
                              : x,
                          ),
                        )
                      }
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="text-link"
                      disabled={items.length === 1}
                      onClick={() =>
                        setItems((old) => old.filter((_, i) => i !== index))
                      }
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="action-row wide">
          <button
            className="btn secondary"
            type="button"
            onClick={() =>
              setItems([
                ...items,
                { productId: 0, quantity: "1", unitCost: "0.00" },
              ])
            }
          >
            Agregar línea
          </button>
          <button className="btn primary" disabled={busy}>
            Registrar ingreso
          </button>
        </div>
      </form>
      {!!receipts?.length && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Fecha / documento</th>
                <th>Proveedor</th>
                <th>Almacén</th>
                <th>Costo</th>
              </tr>
            </thead>
            <tbody>
              {receipts.map((r) => (
                <tr key={r.id}>
                  <td>
                    {date(r.created_at)}
                    <small>{r.document_reference}</small>
                  </td>
                  <td>{r.supplier}</td>
                  <td>{r.warehouse}</td>
                  <td>{money(r.total_cost_cents, settings.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
