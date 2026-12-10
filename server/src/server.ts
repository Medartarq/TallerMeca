import { crearAplicacion } from "./app.js";
import { configuracion } from "./config.js";
import { cerrarBaseDatos } from "./db.js";
const servidor = crearAplicacion().listen(configuracion.port, "0.0.0.0", () =>
  console.info(`GestiónTaller disponible en puerto ${configuracion.port}`),
);
for (const senal of ["SIGINT", "SIGTERM"])
  process.on(senal, () => {
    servidor.close(() => {
      void cerrarBaseDatos().then(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10000).unref();
  });
