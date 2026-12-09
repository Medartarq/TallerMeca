# Rediseño de la página de inicio

La portada toma como referencia la composición visual de https://lusion.co/: tipografía amplia, navegación compacta, espacio libre y una escena central. El contenido y las piezas mecánicas se diseñaron para el negocio de taller y repuestos, sin reutilizar recursos de la referencia.

## Contenido y personalización

- Nombre, color, titular e introducción provienen de la configuración del negocio.
- La escena muestra un disco de freno, una pinza, un rodamiento, un engranaje y un resorte generados con geometría, sin imágenes externas.
- Se incluyen presentación del negocio, accesos de búsqueda por familias, buscador, productos del catálogo y explicación de la atención.
- Los productos destacados se obtienen del catálogo real. Si todavía no existen productos, se presenta una invitación a consultar el catálogo.
- Los accesos por familias realizan búsquedas de texto; no representan compatibilidad vehicular verificada.
- El panel administrativo y las rutas de catálogo, carrito y acceso continúan disponibles.

## Accesibilidad y rendimiento

La portada se adapta a escritorio y móvil. La animación dispone de pausa, respeta la preferencia de movimiento reducido y deja de renderizar cuando está pausada, fuera de pantalla o en una pestaña oculta. Si WebGL no está disponible se conserva una composición estática.

Three.js se carga de forma diferida desde la portada. La compilación advierte que su módulo supera 500 kB minificados (aproximadamente 181 kB comprimidos); conviene medir la carga en el alojamiento definitivo antes de añadir más efectos.

## Archivos principales

- `client/src/home.tsx`: contenido de la portada.
- `client/src/home.css`: diseño y adaptación móvil.
- `client/src/mechanical-scene.tsx`: escena y controles de movimiento.
- `client/src/storefront.tsx`: integración con la navegación pública.

## Verificación

Se completó la compilación de producción del cliente. Se revisaron la presentación de escritorio y móvil a 390 × 844, el menú, la pausa, el acordeón y la búsqueda hacia el catálogo. La consola del navegador no registró errores durante la comprobación final. No se modificaron datos de productos ni la configuración del negocio.
