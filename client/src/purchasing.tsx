import { useState } from "react";
import {
  useDatos,
  useAplicacion,
  enviar,
  Campo,
  Aviso,
  Vacio,
  dinero,
  fecha,
  type Producto,
} from "./lib";
const vacio = { name: "", taxId: "", phone: "", email: "", active: true };
export function Proveedores() {
  const { usuario } = useAplicacion();
  const [revision, setRevision] = useState(0),
    [edicion, setEdicion] = useState<any>(null),
    [error, setError] = useState(""),
    [ocupado, setOcupado] = useState(false);
  const { datos, error: errorCarga } = useDatos<any[]>("/suppliers", revision);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError("");
    try {
      const { id, ...v } = edicion;
      await enviar("/suppliers" + (id ? "/" + id : ""), v, id ? "PUT" : "POST");
      setRevision(revision + 1);
      setEdicion(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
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
        {usuario?.role === "ADMIN" && (
          <button
            className="btn primary"
            onClick={() => setEdicion({ ...vacio })}
          >
            Nuevo proveedor
          </button>
        )}
      </div>
      <Aviso mensaje={error || errorCarga} />
      <section className="panel">
        {datos?.length ? (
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
                {datos.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{s.taxId}</td>
                    <td>
                      {s.phone}
                      <small>{s.email}</small>
                    </td>
                    <td>{s.active ? "Activo" : "Inactivo"}</td>
                    <td>
                      {usuario?.role === "ADMIN" && (
                        <button
                          className="text-link"
                          onClick={() =>
                            setEdicion({ ...s, active: Boolean(s.active) })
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
          <Vacio
            titulo="Agrega tus proveedores"
            descripcion="Los ingresos con documento vinculan proveedor, productos y almacén."
          />
        )}
      </section>
      {edicion && (
        <form className="panel form-grid" onSubmit={guardar}>
          <h2 className="wide">Datos del proveedor</h2>
          {[
            ["name", "Nombre / razón social"],
            ["taxId", "Identificación fiscal"],
            ["phone", "Teléfono"],
            ["email", "Correo"],
          ].map(([clave, etiqueta]) => (
            <Campo key={clave} etiqueta={etiqueta}>
              <input
                required={clave === "name"}
                value={edicion[clave]}
                onChange={(e) =>
                  setEdicion({ ...edicion, [clave]: e.target.value })
                }
              />
            </Campo>
          ))}
          <label className="text-link">
            <input
              type="checkbox"
              checked={edicion.active}
              onChange={(e) =>
                setEdicion({ ...edicion, active: e.target.checked })
              }
            />{" "}
            Activo
          </label>
          <div className="action-row">
            <button className="btn primary" disabled={ocupado}>
              Guardar proveedor
            </button>
            <button
              className="btn secondary"
              type="button"
              onClick={() => setEdicion(null)}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </>
  );
}
export function FormularioIngreso({ recargar }: { recargar: () => void }) {
  const { configuracion } = useAplicacion();
  const [revision, setRevision] = useState(0),
    [error, setError] = useState(""),
    [ocupado, setOcupado] = useState(false),
    [elementos, setElementos] = useState([
      { productId: 0, quantity: "1", unitCost: "0.00" },
    ]);
  const { datos: proveedores } = useDatos<any[]>("/suppliers");
  const { datos: productos } = useDatos<Producto[]>("/products");
  const { datos: almacenes } = useDatos<any[]>("/warehouses", revision);
  const { datos: recepciones } = useDatos<any[]>(
    "/inventory/receipts",
    revision,
  );
  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true);
    setError("");
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await enviar(
        "/inventory/receipts",
        {
          supplierId: Number(f.supplierId),
          warehouseId: Number(f.warehouseId),
          documentReference: f.documentReference,
          items: elementos,
        },
        "POST",
        crypto.randomUUID(),
      );
      setRevision(revision + 1);
      recargar();
      setElementos([{ productId: 0, quantity: "1", unitCost: "0.00" }]);
      setError("Ingreso registrado.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Ingreso con proveedor y documento</h2>
        <span>Costos internos · Solo administración</span>
      </div>
      <Aviso mensaje={error} />
      <form className="form-grid" onSubmit={guardar}>
        <Campo etiqueta="Proveedor">
          <select name="supplierId" required>
            <option value="">Selecciona proveedor</option>
            {proveedores
              ?.filter((s) => s.active)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </Campo>
        <Campo etiqueta="Almacén de recepción">
          <select name="warehouseId" required>
            {almacenes?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Documento / referencia">
          <input name="documentReference" required minLength={2} />
        </Campo>
        <div className="wide table-scroll">
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                <th>Cantidad</th>
                <th>Costo unitario ({configuracion.currency})</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {elementos.map((elemento, indice) => (
                <tr key={indice}>
                  <td>
                    <select
                      required
                      aria-label={"Producto de ingreso " + (indice + 1)}
                      value={elemento.productId || ""}
                      onChange={(e) =>
                        setElementos((anteriores) =>
                          anteriores.map((x, i) =>
                            i === indice
                              ? { ...x, productId: Number(e.target.value) }
                              : x,
                          ),
                        )
                      }
                    >
                      <option value="">Selecciona SKU</option>
                      {productos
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
                      aria-label={"Cantidad de ingreso " + (indice + 1)}
                      type="number"
                      min="0.001"
                      step="0.001"
                      required
                      value={elemento.quantity}
                      onChange={(e) =>
                        setElementos((anteriores) =>
                          anteriores.map((x, i) =>
                            i === indice
                              ? { ...x, quantity: e.target.value }
                              : x,
                          ),
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      aria-label={"Costo de ingreso " + (indice + 1)}
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={elemento.unitCost}
                      onChange={(e) =>
                        setElementos((anteriores) =>
                          anteriores.map((x, i) =>
                            i === indice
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
                      disabled={elementos.length === 1}
                      onClick={() =>
                        setElementos((anteriores) =>
                          anteriores.filter((_, i) => i !== indice),
                        )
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
              setElementos([
                ...elementos,
                { productId: 0, quantity: "1", unitCost: "0.00" },
              ])
            }
          >
            Agregar línea
          </button>
          <button className="btn primary" disabled={ocupado}>
            Registrar ingreso
          </button>
        </div>
      </form>
      {!!recepciones?.length && (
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
              {recepciones.map((r) => (
                <tr key={r.id}>
                  <td>
                    {fecha(r.created_at)}
                    <small>{r.document_reference}</small>
                  </td>
                  <td>{r.supplier}</td>
                  <td>{r.warehouse}</td>
                  <td>{dinero(r.total_cost_cents, configuracion.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
