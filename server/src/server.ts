import { createApp } from "./app.js";
import { config } from "./config.js";
import { closeDatabase } from "./db.js";
const server = createApp().listen(config.port, "0.0.0.0", () =>
  console.info(`GestiónTaller disponible en puerto ${config.port}`),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    server.close(() => {
      void closeDatabase().then(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10000).unref();
  });
