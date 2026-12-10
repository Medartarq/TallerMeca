# Estado de implementación

Actualizado el 10 de diciembre de 2026 · Versión funcional local.

## Implementado

| Área            | Resultado                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Base            | Monorepo npm; Node/Express, TypeScript, React/Vite/Tailwind; mismo origen web/API.                                                  |
| Datos           | MariaDB 11.8.9 local en 3307, base nueva, migraciones versionadas y bloqueo de migración.                                           |
| Acceso          | Inicialización única, sesiones con token hasheado, scrypt, roles, límites de intentos, cambio de contraseña y revocación.           |
| Web             | Inicio, Nosotros, búsqueda/categoría/paginación de catálogo, ficha, carrito y checkout invitado.                                    |
| Marca           | Nombre, contacto, logo por URL o archivo, color, textos y moneda antes de crear productos.                                          |
| Productos       | SKU, categoría, marca, imagen, unidad/precisión, precio final, compatibilidad, activación y publicación.                            |
| Almacenes       | CRUD de almacenes activos/inactivos, disponibilidad por canal, entradas/salidas/transferencias, reservas y movimientos.             |
| Proveedores     | Datos maestros e ingresos documentados con líneas, cantidades y costos internos.                                                    |
| Pedidos         | Idempotencia, revalidación de precio, reservas atómicas, pago manual, preparación, entrega y cancelación.                           |
| Devoluciones    | Recepción inspeccionada con reintegro opcional y registro independiente de reembolso manual.                                        |
| Taller          | Checklist con inventario configurable, cliente/vehículo, autorización, MP/correctivos, notas, materiales, verificación y entrega.   |
| Datos maestros  | Consulta/corrección de clientes y vehículos sin reescribir snapshots históricos.                                                    |
| Piezas vendidas | Vinculación de línea de venta entregada al servicio sin segunda salida de stock.                                                    |
| Documentos      | Impresión CSS A4 del checklist y certificados emitidos tras conformidad explícita; prefijos de servicio/venta y snapshots de datos. |
| Rendimiento     | Escena 3D con carga diferida y módulo reducido; el chunk de Three.js queda por debajo del umbral de advertencia de Vite.            |
| Evidencias      | PNG/JPEG hasta 5 MB, validación de firma de archivo, medios públicos y evidencias privadas diferenciados.                           |
| Operación       | Auditoría, panel de indicadores, job idempotente de vencimientos/sesiones y retención de auditoría y claves idempotentes.           |

## Verificación

Build de producción aprobado para contratos, backend y frontend. **19 pruebas aprobadas, 0 fallidas y 0 omitidas**, incluidas integración y concurrencia sobre MariaDB 11.8.9. Las pruebas crean una base temporal aislada, aplican las cuatro migraciones y verifican acceso, publicación, precio, stock concurrente, checkout idempotente, pago/entrega, taller completo, devoluciones, piezas vendidas, certificado, roles, edición de almacenes, prefijos históricos, transferencias, vencimientos, imágenes e ingresos con proveedor. La auditoría de dependencias de producción reportó **0 vulnerabilidades conocidas** en la consulta realizada.

Se revisaron en navegador la página de Inicio, navegación al catálogo, acceso, dashboard autenticado, editor de productos y configuración. Esto no constituye una prueba exhaustiva de todos los tamaños de pantalla ni de cada formulario.

## Avances recientes

| Fecha       | Cambio                                                                                                                                                                                                                                                                                     | Commit    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| 10 dic 2026 | Identificadores internos del servidor traducidos al español (funciones, tipos, helpers, routers y variables locales), conservando rutas, claves JSON, cuerpos de petición y columnas SQL.                                                                                                  | `c03a677` |
| 10 dic 2026 | Identificadores internos del cliente traducidos al español (componentes, tipos, helpers, contexto, props y estado local), conservando rutas de API, claves JSON y columnas de base de datos.                                                                                               | `c39974c` |
| 10 dic 2026 | Menú desplegable de la portada replicado en Nosotros y Catálogo: botón MENÚ/CERRAR, panel oscuro con enlaces, estados activos y acceso al taller dentro del menú.                                                                                                                          | `19bbd6a` |
| 10 dic 2026 | Sistema visual unificado: catálogo, nosotros, ficha, carrito, checkout, acceso y panel privado adoptan el papel claro, la tipografía Arial, los titulares ligeros, los botones tipo pill y las superficies suaves de la nueva portada, con revisión en escritorio y móvil.                 | `2a02f65` |
| 10 dic 2026 | Escena 3D con módulo de Three.js reducido (chunk de 490 kB), CRUD completo de almacenes con activación/desactivación y auditoría, bloqueo de movimientos en almacenes inactivos, prefijo de venta configurable y prefijos históricos en pedidos, piezas vendidas y documentos.             | `37f0ccb` |
| 9 dic 2026  | Reservas de materiales del taller con vencimiento propio, consumo sin reservas activas con error explícito, retención de auditoría y claves idempotentes, activación/desactivación de usuarios y fallback global de errores de renderizado.                                                | `21ca899` |
| 9 dic 2026  | Carrito con cantidades en milésimas enteras, inventario de recepción robusto, dashboard sin importes para técnicos, verificación de salud con consulta real, debounce del catálogo, `format:check`, `TRUST_PROXY`, DTO público sin datos internos y ajustes de personal por ruta separada. | `f04baa6` |

Cada avance se verificó con build de producción, pruebas de integración sobre MariaDB y Prettier. El árbol de trabajo quedó limpio y sincronizado con `origin/main`.

## Límites actuales

- No hay despliegue remoto ni configuración de dominio/cron/backup ejecutados en Hostinger.
- Almacenamiento local persistente configurable; S3 no implementado.
- Precios finales en moneda única por instalación, sin desglose fiscal, facturación electrónica, pasarela ni transportista.
- Roles iniciales fijos: administración configura/publica/mueve stock; asesor atiende pedidos y servicios; técnico registra trabajo. No hay editor de permisos granulares.
- Categorías y marcas son valores de catálogo; una ficha representa un SKU. Variantes se registran como SKU separados, no con una pantalla de agrupación avanzada.
- Compatibilidad es texto declarado. No hay catálogo vehicular externo ni autocompletado de datos personales.
- MP registra el intervalo/plan y operaciones en notas; el plan Toyota completo y el motor de reglas automáticas por modelo no están cargados.
- Autorización/conformidad se registran por nombre, texto y evidencia; firmas de puño se pueden documentar en papel o adjuntar. No se implementó firma electrónica certificada.
- La impresión usa hoja A4 y conserva todo el contenido. Un expediente extenso puede ocupar anexos/páginas adicionales; no se garantiza una sola página para cualquier volumen de texto.
- Los listados privados tienen límites de 100/200/500 registros según módulo; búsquedas/paginación a gran escala requieren una siguiente mejora. El catálogo público sí está paginado.
- No se importan datos, logos o módulos personalizados de Parautos. No se conectó su base original.

El [plan integrado](analisis/04_plan_integrado_taller_tienda_almacen.md) describe el objetivo completo; este documento distingue el funcionamiento entregado de sus mejoras pendientes.
