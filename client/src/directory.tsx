import { useState } from "react";
import { useDatos, enviar, Campo, Aviso, Vacio } from "./lib";
export function Directorio({ kind: tipo }: { kind: "customers" | "vehicles" }) {
  const [revision, setRevision] = useState(0),
    [edicion, setEdicion] = useState<any>(null),
    [error, setError] = useState(""),
    [ocupado, setOcupado] = useState(false),
    [busqueda, setBusqueda] = useState("");
  const { datos, error: errorCarga } = useDatos<any[]>("/" + tipo, revision);
  const campos =
    tipo === "customers"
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
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError("");
    try {
      const { id, ...v } = edicion;
      await enviar("/" + tipo + "/" + id, v, "PUT");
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
          <span className="eyebrow">DATOS MAESTROS</span>
          <h1>
            {tipo === "customers"
              ? "Clientes del taller."
              : "Vehículos e historial."}
          </h1>
          <p>
            Se registran al recibir un vehículo. Las correcciones no alteran
            documentos históricos.
          </p>
        </div>
      </div>
      <Aviso mensaje={errorCarga || error} />
      <section className="panel">
        <div className="panel-head">
          <h2>{tipo === "customers" ? "Clientes" : "Vehículos"}</h2>
          <input
            aria-label="Buscar registros"
            placeholder="Buscar…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        {datos?.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {campos.slice(0, 4).map(([clave, etiqueta]) => (
                    <th key={clave}>{etiqueta}</th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {datos
                  .filter((x) =>
                    JSON.stringify(x)
                      .toLowerCase()
                      .includes(busqueda.toLowerCase()),
                  )
                  .map((x) => (
                    <tr key={x.id}>
                      {campos.slice(0, 4).map(([clave]) => (
                        <td key={clave}>{x[clave] ?? x.document_number}</td>
                      ))}
                      <td>
                        <button
                          className="text-link"
                          onClick={() =>
                            setEdicion(
                              tipo === "customers"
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
          <Vacio
            titulo="Sin registros todavía"
            descripcion="Los datos aparecerán al crear un checklist del taller."
          />
        )}
      </section>
      {edicion && (
        <form className="panel form-grid" onSubmit={guardar}>
          <h2 className="wide">Corregir dato maestro</h2>
          {campos.map(([clave, etiqueta]) => (
            <Campo key={clave} etiqueta={etiqueta}>
              <input
                required={["name", "plate"].includes(clave)}
                value={edicion[clave]}
                onChange={(e) =>
                  setEdicion({ ...edicion, [clave]: e.target.value })
                }
              />
            </Campo>
          ))}
          <div className="action-row">
            <button disabled={ocupado} className="btn primary">
              Guardar corrección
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
