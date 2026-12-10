# Despliegue de la aplicación en Hostinger

Esta guía corresponde al código implementado. La versión MariaDB 11.8.9 fue comprobada por el usuario; las pruebas locales también verifican esa versión. Aún no se realizó un despliegue remoto.

## Construcción y proceso

Usar el proyecto raíz, Node.js 22.12+ o 24, `npm ci` y `npm run build`. El comando raíz `npm start` ejecuta Express, que sirve `client/dist` y `/api/v1` bajo el mismo origen. No desplegar solo el frontend como sitio estático: catálogo y panel necesitan API.

Aplicar `npm run migrate:deploy` como paso explícito del despliegue **después de compilar** y antes de habilitar la versión. No usa tsx ni requiere dependencias de desarrollo en ejecución. Las migraciones registran checksum y usan bloqueo exclusivo; el baseline usa CREATE IF NOT EXISTS para recuperarse de DDL parcial. No es una promesa de rollback transaccional del esquema.

## Variables

| Variable                        | Valor / criterio                                                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| NODE_ENV                        | production                                                                                                                          |
| PORT                            | El asignado por el hosting; no fijar uno incompatible con el proceso administrado.                                                  |
| APP_ORIGIN                      | Origen HTTPS exacto del sitio, sin rutas. Se valida en mutaciones.                                                                  |
| DB_HOST / DB_PORT               | Datos de la base de la instalación. Para una base interna, usar lo indicado en hPanel.                                              |
| DB_NAME / DB_USER / DB_PASSWORD | Base y usuario propios, sin credenciales del desarrollo local.                                                                      |
| DB_CONNECTION_LIMIT             | Pool acorde al plan, inicialmente 5.                                                                                                |
| SESSION_COOKIE_NAME             | Nombre único por instalación. Cookies HttpOnly, SameSite=Lax y Secure en producción.                                                |
| TRUST_PROXY                     | Número de proxies de confianza delante de Node (por defecto 1). Usar 0 o false si la aplicación recibe las conexiones directamente. |
| RESERVATION_HOURS               | Duración de la reserva de pedidos sin pago, 1 a 720 horas.                                                                          |
| SERVICE_RESERVATION_HOURS       | Duración de la reserva de materiales del taller (por defecto 168 horas).                                                            |
| AUDIT_RETENTION_DAYS            | Días que se conservan los eventos de auditoría antes de la limpieza programada (por defecto 365).                                   |
| REQUEST_RETENTION_DAYS          | Días que se conservan las claves idempotentes ya procesadas (por defecto 30).                                                       |
| BOOTSTRAP_TOKEN                 | Token aleatorio temporal de al menos 32 caracteres para crear el primer administrador. Retirar después.                             |
| UPLOAD_DIR                      | Ruta absoluta privada y persistente fuera del directorio reemplazado al desplegar.                                                  |

No usar `.env` local en el paquete distribuido. No exponer contraseñas, tokens o rutas internas como variables VITE_*. Un prefijo de dominio o instalar la SPA bajo subcarpeta requiere adaptar rutas; esta versión se instala en la raíz de su dominio/subdominio.

## Archivos y mantenimiento

El almacenamiento implementado es local privado. Requiere confirmar la ruta persistente admitida por la cuenta Hostinger. No incluye todavía un adaptador S3; si el plan no proporciona ruta privada persistente adecuada, deberá añadirse antes de producción.

Subir imagen de producto, evidencia y logo, reiniciar y redeplegar; verificar que siguen disponibles. Los medios públicos usan `/api/v1/media/:id`; las evidencias del taller requieren sesión. No colocar firmas/evidencias en public_html como archivos públicos.

Programar `node server/dist/maintenance.js` con el directorio de trabajo y entorno de la instalación, por ejemplo cada cinco minutos, mediante el mecanismo de cron disponible. Las ejecuciones son idempotentes; no dependen de un proceso de temporizador residente para conservar el stock correcto.

## Puesta en marcha

1. Backup antes de migrar y ejecución en staging con base independiente.
2. Build, migración y arranque con las variables correctas.
3. Crear administrador en `/acceso`, retirar bootstrap y reiniciar.
4. Personalizar negocio, inventario de recepción, productos, almacenes y prefijos de documentos.
5. Probar recepción/trabajo/entrega y catálogo/pedido/pago/retiro en staging.
6. Verificar permisos, cookies HTTPS, origen, adjuntos privados y persistencia tras redeploy.
7. Programar mantenimiento y copias consistentes de MariaDB + UPLOAD_DIR; probar restauración en otra instalación.

No se incluye un backup automático ni una restauración remota ya validada. La compatibilidad de arquitectura y el funcionamiento local no sustituyen estas comprobaciones del alojamiento real.
