import { useState } from "react";
import { useData, send, Field, Alert, Empty } from "./lib";
export function Directory({ kind }: { kind: "customers" | "vehicles" }) {
  const [rev, setRev] = useState(0),
    [edit, setEdit] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState("");
  const { data, error: loadError } = useData<any[]>("/" + kind, rev);
  const fields =
    kind === "customers"
      ? [
          ["name", "Nombre"],
          ["document", "Documento"],
          ["phone", "Teléfono"],
          ["email", "Correo"],
        ]
      : [
          ["plate", "Placa"],
          ["brand", "Marca"],
          ["model", "Modelo"],
          ["year", "Año"],
          ["color", "Color"],
          ["engine", "Motor"],
          ["vin", "VIN / chasis"],
        ];
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { id, ...v } = edit;
      await send("/" + kind + "/" + id, v, "PUT");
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
          <span className="eyebrow">DATOS MAESTROS</span>
          <h1>
            {kind === "customers"
              ? "Clientes del taller."
              : "Vehículos e historial."}
          </h1>
          <p>
            Se registran al recibir un vehículo. Las correcciones no alteran
            documentos históricos.
          </p>
        </div>
      </div>
      <Alert message={loadError || error} />
      <section className="panel">
        <div className="panel-head">
          <h2>{kind === "customers" ? "Clientes" : "Vehículos"}</h2>
          <input
            aria-label="Buscar registros"
            placeholder="Buscar…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {data?.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {fields.slice(0, 4).map(([key, label]) => (
                    <th key={key}>{label}</th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {data
                  .filter((x) =>
                    JSON.stringify(x)
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((x) => (
                    <tr key={x.id}>
                      {fields.slice(0, 4).map(([key]) => (
                        <td key={key}>{x[key] ?? x.document_number}</td>
                      ))}
                      <td>
                        <button
                          className="text-link"
                          onClick={() =>
                            setEdit(
                              kind === "customers"
                                ? {
                                    id: x.id,
                                    name: x.name,
                                    document: x.document_number,
                                    phone: x.phone,
                                    email: x.email,
                                  }
                                : x,
                            )
                          }
                        >
                          Corregir
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="Sin registros todavía"
            description="Los datos aparecerán al crear un checklist del taller."
          />
        )}
      </section>
      {edit && (
        <form className="panel form-grid" onSubmit={save}>
          <h2 className="wide">Corregir dato maestro</h2>
          {fields.map(([key, label]) => (
            <Field key={key} label={label}>
              <input
                required={["name", "plate"].includes(key)}
                value={edit[key]}
                onChange={(e) => setEdit({ ...edit, [key]: e.target.value })}
              />
            </Field>
          ))}
          <div className="action-row">
            <button disabled={busy} className="btn primary">
              Guardar corrección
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
