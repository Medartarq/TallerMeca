# GestiónTaller

Aplicación independiente por negocio: taller automotriz, tienda pública y almacenes de repuestos. Node.js/Express, React/Vite/Tailwind, TypeScript y MariaDB 11.8.9.

## Abrir la instalación local

- Web: [localhost:3000](http://localhost:3000).
- Panel: [localhost:3000/app](http://localhost:3000/app).
- Acceso: [localhost:3000/acceso](http://localhost:3000/acceso).

Se creó una base de desarrollo exclusiva `gestion_taller_dev_20261209` en `127.0.0.1:3307`. El servicio Windows original no se modificó: se usa una instancia aislada del binario MariaDB 11.8.9. Los archivos locales se guardan en `data/mariadb`, excluidos del repositorio.

El administrador local es `admin@taller.local`. Su contraseña generada está en **LOCAL_ADMIN_PASSWORD de `.env`**; no se publica en este documento. El panel permite cambiarla en Mi cuenta. La base contiene configuración neutral y administrador, sin productos, compradores o servicios de prueba.

## Reiniciar el entorno

Desde la raíz, con Node.js 22.12+ o 24 y MariaDB instalado:

```powershell
npm ci
npm run db:local
npm run build
npm run migrate:deploy
npm start
```

`db:local` usa `.env`, reutiliza la instancia local si está disponible y solo crea bases con prefijo `gestion_taller_`. No inicia servicios Windows ni toca Parautos. Si MariaDB está instalado en otra carpeta, definir `MARIADB_BIN_DIR`.

Para desarrollar con recarga, usar `npm run dev` en lugar de `npm start`: API en 3000 y Vite en 5173. No ejecutar ambos servidores API simultáneamente.

## Vista previa desde VS Code

La tarea **Abrir entorno de desarrollo** (`Ctrl+Shift+B`) inicia API y Vite. Después se puede abrir `http://localhost:5173` en el navegador o dentro del editor con el comando **Simple Browser: Show** (`Ctrl+Shift+P`). La tarea **Compilar y servir producción** genera el build y sirve la aplicación en `http://localhost:3000`.

La extensión **Live Preview** sirve para HTML estático, pero no sustituye a Vite en esta aplicación: el catálogo y el panel necesitan la API, el proxy de desarrollo y las rutas de la SPA. Para inspeccionar estilos y depurar el navegador se recomienda **Microsoft Edge Tools for VS Code**.

Para una instalación nueva, copiar `.env.example`, configurar una base nueva y `BOOTSTRAP_TOKEN` aleatorio de al menos 32 caracteres. Después de compilar y migrar, crear el administrador en `/acceso` y retirar el token. El inicializador `scripts/init-local-admin.mjs` es una alternativa exclusiva para desarrollo local y guarda el acceso en `.env`.

## Primer recorrido

1. Configuración: identidad, logo, colores, textos públicos, autorización e inventario de recepción.
2. Productos: crear SKU, unidad/precisión, precio final, imagen y estado de publicación.
3. Proveedores: registrar datos básicos.
4. Almacenes: registrar ingreso con documento/costo o movimiento inicial. El stock es común a tienda y taller.
5. Web pública: explorar catálogo, agregar al carrito y enviar pedido invitado.
6. Pedidos: confirmar, registrar pago manual, preparar y entregar; reservar y descontar una sola vez.
7. Taller: crear checklist, registrar trabajo, reservar/consumir materiales, verificar y entregar. Una pieza ya vendida puede vincularse sin otro descuento.
8. Documentos: imprimir checklist A4 y emitir certificado después de la verificación conforme.

## Operación y comprobaciones

```powershell
npm test
# Integración: crea una base temporal local y la elimina al terminar.
$env:TEST_DATABASE_ENABLED='true'
npm test
npm run maintenance
```

Las pruebas de integración usan únicamente bases temporales `gestion_taller_test_*` y datos sintéticos; no vacían la base de desarrollo. Requieren permiso local para crear/eliminar esas bases. Los archivos sintéticos de prueba quedan bajo `server/tmp`, ignorado por Git.

`maintenance` libera pedidos vencidos sin pagos, reservas de taller vencidas y sesiones expiradas. Los pedidos con pagos conservan sus reservas hasta entrega o reembolso/cancelación. Configurar su ejecución periódica en el hosting. La disponibilidad ya excluye reservas vencidas antes de ejecutar el job.

Para verificar dependencias de producción: `npm audit --omit=dev`. El build no migra, no inicializa usuarios ni carga datos comerciales.

## Alcance y despliegue

Ver [estado de implementación](docs/implementacion.md) y [despliegue en Hostinger](docs/despliegue_hostinger.md). La aplicación funciona localmente; todavía no se ha desplegado en una cuenta de Hostinger.

Los precios de esta versión son finales en la moneda de la instalación; no calcula desgloses tributarios ni emite comprobantes electrónicos. Pago, reembolso y retiro son manuales; no hay pasarela ni transporte automatizados. No se importaron datos o módulos de aseguradoras/siniestros de Parautos.
