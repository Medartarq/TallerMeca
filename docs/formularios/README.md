# Formularios reutilizables para talleres

Versión 1.0 - 8 de diciembre de 2026.

## Uso

Abrir [formularios_taller.html](formularios_taller.html) en un navegador, completar las celdas y usar **Descargar copia completada**. Guardar una copia por expediente; el archivo no guarda automáticamente lo escrito. La copia descargada puede abrirse y seguir editándose. Para una nueva atención, abrir nuevamente la plantilla original vacía.

El botón de impresión permite imprimir o guardar desde el navegador; la paginación puede variar según su configuración. El [PDF en blanco](formularios_taller.pdf) tiene cuatro páginas A4 verificadas visualmente, una por formulario. Este PDF está destinado a impresión, no contiene campos AcroForm; para completar digitalmente se utiliza el HTML.

Los archivos Markdown son las versiones editables de contenido:

| Hoja | Propósito | Momento |
| --- | --- | --- |
| [F01 - Recepción](f01_recepcion.md) | Abre el expediente, identifica cliente y vehículo y registra solicitud y autorización. | Ingreso |
| [F02 - Inventario](f02_inventario.md) | Documenta lo recibido, estado, daños y mediciones. | Recepción y contraste al entregar |
| [F03 - Trabajo](f03_trabajo.md) | Registra asignación, MP, correctivos, autorizaciones adicionales y verificación. | Evaluación y ejecución |
| [F04 - Entrega](f04_entrega.md) | Registra preentrega, condición de salida, conformidad y seguimiento. | Cierre |

**El checklist sigue siendo el origen de todo el proceso:** F01 y F02 constituyen el registro inicial; F03 y F04 lo desarrollan y cierran. Repetir el mismo número de expediente y placa en cada hoja. No abrir registros independientes sin referencia al origen.

## Qué se identificó en el original y dónde quedó

Fuente: una página escaneada titulada «Orden de servicio - Autonort», usada como referencia para el diseño de estas plantillas. El documento original no se incluye en este repositorio porque contiene datos personales.

| Bloque original | Destino |
| --- | --- |
| Marca, sucursal y datos del taller | F01: identificación configurable del taller |
| Placa, OMI y trabajos a realizar | F01: expediente, vehículo y solicitud |
| Cliente, facturación, contacto y forma de pago | F01: cliente y vehículo |
| Entrega estimada, asesor, lavado, espera y desarme | F01: programación y condiciones |
| Técnicos, inicio, término y tipo de atención | F03: asignación y ejecución |
| Inventario de accesorios y documentos | F02: inventario configurable |
| Carrocería, pintura, aros, tapiz y leyenda de daños | F02: estado físico y evidencias |
| Neumáticos y combustible al recibir | F02: mediciones |
| Alfombras y participación del cliente en recepción | F02: seguridad y recepción |
| Requerimientos y autorización inicial | F01: solicitud y autorización |
| Limpieza, espejos, radio, repuestos usados y preentrega | F04: comprobaciones de salida |
| Costo inicial / reprogramación / nuevo costo | F01, F03 y F04 según etapa |
| Combustible, alfombras y estado a la entrega | F04: condición de salida |
| Retiro de repuestos / próximo servicio / renovación de vehículo | F04: información al cliente |
| Firma, fecha y hora de retiro | F04: entrega y conformidad |
| Seguimiento posservicio y contacto | F04: seguimiento |

## Adaptaciones deliberadas

- Es una reorganización funcional, no una reproducción gráfica exacta. Se retiran marca, nombres, placas, montos y firmas del ejemplo.
- El inventario original se agrupa en categorías editables. Cada taller debe desagregar los elementos que necesite verificar individualmente; un Sí de grupo no debe ocultar excepciones. La columna de observaciones permite detallarlas.
- El diagrama de carrocería se reemplaza por una tabla de zona, marca y evidencia. Adjuntar fotos o un croquis adecuado al tipo de vehículo. Se conserva A = arañado, X = dañado, O = doblado y F = faltante.
- Se agregan número común de expediente, moneda, N.A., responsables y referencias de evidencia para facilitar el uso en distintos talleres.
- F03 incluye evaluación de correctivos a partir de la hoja de control y la explicación del taller. Esta sección es una ampliación del checklist, no un bloque idéntico del PDF original.
- Las letras L/M/C no se trasladan como categorías universales: su significado sigue pendiente. Cada taller define su escala de prioridad.
- El texto de autorización se sustituye por campos para definir alcance y condiciones propios. No se reproduce la cláusula de exoneración del ejemplo.
- MP y correctivos permanecen diferenciados. No se obliga a registrar una avería en todo MP.
- Los intervalos Toyota no se incorporan como reglas de todos los talleres. Elegir el plan aplicable a cada vehículo.
- Certificados e informes se referencian desde F03 cuando correspondan; estos cuatro formularios no constituyen una certificación de operatividad.

## Personalización y regeneración

Configurar razón social, identificación fiscal, sede, contactos, catálogo de inventario, tipos de servicio, prioridades, responsables, moneda y condiciones de autorización. Añadir páginas de continuación con número de expediente cuando no alcance el espacio.

La fuente común es [generar_formularios.py](../generar_formularios.py): modificar sus secciones y ejecutarlo con Python y ReportLab. Regenera los cuatro Markdown, HTML y PDF y sobrescribe las plantillas generadas; conservar las copias completadas con otro nombre y fuera de esos archivos.

Validación realizada: generación correcta de los seis archivos, PDF de cuatro páginas y revisión visual de las cuatro páginas sin desbordamientos. El HTML se genera desde los mismos campos; no se realizó una prueba interactiva de navegador en esta entrega.
