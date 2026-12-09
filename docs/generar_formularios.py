"""Genera plantillas MD, HTML editable y PDF imprimible desde una fuente común."""
from pathlib import Path
from html import escape
from reportlab.platypus import SimpleDocTemplate, Paragraph, Table, TableStyle, Spacer, PageBreak
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'formularios'
OUT.mkdir(exist_ok=True)
SHEETS = []

def sheet(code, title, intro, sections):
    SHEETS.append(dict(code=code, title=title, intro=intro, sections=sections))

def grid(title, headers, rows):
    return title, headers, rows

sheet('F01', 'Recepción y orden de servicio',
      'Documento inicial. Abrir un expediente por servicio; usar su número en todas las hojas relacionadas.', [
    grid('Taller y expediente', ['Campo', 'Dato'], [[x, ''] for x in [
        'Taller / razón social', 'Identificación fiscal / sucursal', 'Dirección / teléfono / correo',
        'Expediente / orden N.º', 'Fecha y hora de recepción / asesor', 'Entrega estimada: fecha y hora']]),
    grid('Cliente y vehículo', ['Campo', 'Dato'], [[x, ''] for x in [
        'Propietario / solicitante / persona autorizada', 'Documento / identificación fiscal',
        'Dirección / teléfono / correo', 'Facturar a / forma de pago', 'Placa / marca / modelo',
        'Año / color / motor / VIN o chasis', 'Odómetro de ingreso (km)']]),
    grid('Solicitud y condiciones', ['Campo', 'Dato'], [[x, ''] for x in [
        'Tipo: MP / correctivo / diagnóstico / otro', 'Intervalo nominal de MP / plan aplicable',
        'Trabajos solicitados / síntomas declarados', 'Observaciones / objetos de valor declarados',
        'Lavado / cliente espera / desarme: Sí, No o No aplica',
        'Costo estimado / moneda / alcance autorizado']]),
    grid('Autorización de ingreso', ['Registro', 'Dato / firma'], [
        ['Trabajos y materiales autorizados (referenciar detalle o presupuesto)', ''],
        ['Prueba de circulación autorizada: Sí / No / condiciones', ''],
        ['Cliente o persona autorizada: nombre / documento / fecha / firma', ''],
        ['Responsable de recepción: nombre / firma', '']]),
])

items = [
    'Documentos del vehículo / vigencia', 'Manual / libreta de servicio', 'Llaves / control remoto',
    'Seguro de ruedas / seguro de vasos', 'Manijas / perillas / botones', 'Radio / pantalla / accesorios',
    'Encendedor / cenicero', 'Claxon / bocina', 'Luces interiores / salón / lectura',
    'Espejos interiores / exteriores', 'Luces exteriores / faros / direccionales',
    'Antena / plumillas / brazos', 'Parabrisas / cristales', 'Emblemas / copas / tapas de ruedas',
    'Tapas de aceite / radiador / combustible', 'Gata / palanca / estuche / herramientas',
    'Llave de ruedas / llave de boca / alicates / desarmador', 'Llanta de repuesto / tacos',
    'Triángulo / conos / botiquín / extintor', 'Alarma / sirena', 'Batería / cables / remolque',
    'Tapas de maletera / cartón / otros accesorios', 'Otros (especificar)']
sheet('F02', 'Inventario y estado del vehículo',
      'Completar al recibir la unidad y comparar al entregar. Vacío significa sin registrar; no equivale a conformidad.', [
    grid('Referencia', ['Expediente / orden N.º', 'Placa', 'Fecha / responsable'], [['', '', '']]),
    grid('Inventario configurable', ['Elemento / grupo (detallar excepciones)', 'Sí / No / N.A.', 'Observaciones / cantidad'], [[x, '', ''] for x in items]),
    grid('Estado físico y evidencias', ['Zona / pieza', 'Marca A / X / O / F', 'Detalle / foto N.º'], [['', '', ''] for _ in range(3)]),
    grid('Mediciones y seguridad', ['Registro', 'Dato'], [
        ['Combustible de ingreso: vacío / 1/4 / 1/2 / 3/4 / lleno', ''],
        ['Profundidad (mm): del. izq. / del. der. / post. izq. / post. der. / repuesto', ''],
        ['Alfombras: originales / sujeción / superpuestas / sobre pedales / otro', ''],
        ['Pintura / carrocería / aros / tapiz / evidencias adjuntas', ''],
        ['Cliente participa en inventario: Sí / No; vehículo limpio: Sí / No', ''],
        ['Cliente y receptor: nombres / fecha / firmas', '']]),
])

sheet('F03', 'Trabajo y evaluación de correctivos',
      'Vincular al checklist inicial. La evaluación de correctivos no acredita ejecución ni aprobación final.', [
    grid('Referencia y asignación', ['Campo', 'Dato'], [[x, ''] for x in [
        'Expediente / orden N.º / placa', 'Técnico 1 / técnico 2 / responsable',
        'Inicio: fecha y hora / término: fecha y hora', 'Tipo de atención / intervalo MP / versión del plan']]),
    grid('Operaciones de mantenimiento preventivo (cuando aplique)', ['Operación / material / cantidad', 'Estado / responsable / fecha'], [['', ''] for _ in range(4)]),
    grid('Evaluación de correctivos (cuando aplique)', ['Avería / evidencia', 'Prioridad definida por taller', 'Repuestos / cantidad', 'Mano de obra'], [['', '', '', ''] for _ in range(4)]),
    grid('Autorización y ejecución', ['Campo', 'Dato'], [[x, ''] for x in [
        'Presupuesto / alcance / monto / moneda', 'Autorización adicional: cliente / fecha / medio / referencia',
        'Trabajos ejecutados / materiales realmente usados', 'Pendientes / trabajos no autorizados / motivo',
        'Entrega reprogramada / nuevo costo / comunicación al cliente']]),
    grid('Verificación técnica', ['Registro', 'Resultado / responsable / fecha'], [
        ['Comprobaciones y pruebas realizadas', ''], ['Resultado / observaciones / pendientes', ''],
        ['Documentos relacionados: informe / certificado (si corresponde)', '']]),
])

sheet('F04', 'Preentrega, entrega y seguimiento',
      'Cerrar el expediente iniciado por el checklist. Registrar pendientes y explicaciones antes de la firma de retiro.', [
    grid('Referencia', ['Expediente / orden N.º', 'Placa', 'Fecha / responsable'], [['', '', '']]),
    grid('Confirmación de preentrega', ['Comprobación', 'Sí / No / N.A.', 'Observaciones'], [[x, '', ''] for x in [
        'Limpieza exterior e interior', 'Cortesías / elementos de protección retirados',
        'Posición de espejos / ajustes de radio', 'Repuestos usados en bolsa / disposición acordada',
        'Alfombras sujetas y colocadas correctamente', 'Inventario contrastado con la recepción',
        'Cliente participa / vehículo limpio', 'Trabajos y pendientes explicados']]),
    grid('Condición de salida', ['Campo', 'Dato'], [[x, ''] for x in [
        'Odómetro de salida (km) / combustible de salida', 'Diferencias de inventario / estado físico / fotos',
        'Alfombras: originales / sujeción / condición / recomendación',
        'Cliente retira repuestos usados: Sí / No / detalle',
        'Costo final / moneda / referencia de comprobante',
        'Próximo servicio explicado: intervalo / fecha / plan / condiciones',
        'Cliente desea renovar vehículo: Sí / No / No consultado (opcional)']]),
    grid('Entrega y conformidad', ['Registro', 'Dato / firma'], [
        ['Fecha y hora efectiva de entrega / persona que retira', ''],
        ['Trabajos, condiciones de retiro y explicaciones recibidas', ''],
        ['Observaciones o reservas del cliente', ''],
        ['Cliente o persona autorizada: nombre / documento / firma', ''],
        ['Responsable de entrega: nombre / firma', '']]),
    grid('Seguimiento posservicio', ['Registro', 'Dato'], [
        ['Seguimiento acordado: Sí / No; fecha / hora', ''],
        ['Teléfono / correo / responsable / resultado', '']]),
])

styles = getSampleStyleSheet()
styles['Normal'].fontName = 'Helvetica'
styles['Normal'].fontSize = 7.5
styles['Normal'].leading = 9
styles['Heading1'].fontSize = 18
styles['Heading1'].leading = 21
styles['Heading2'].fontSize = 10
styles['Heading2'].leading = 12
styles['Heading2'].spaceBefore = 6
styles['Heading2'].spaceAfter = 4
styles['Normal'].alignment = TA_LEFT

def p(text):
    return Paragraph(escape(text), styles['Normal'])

story = []
html = ['<!doctype html><html lang="es"><meta charset="utf-8"><title>Formularios de taller</title>', '''<style>
*{box-sizing:border-box}body{margin:0;background:#e8edf1;font:13px Arial;color:#172936}
nav{padding:16px;background:#172936;color:white;position:sticky;top:0}button{padding:9px 16px;margin-right:10px}
.page{background:white;max-width:950px;margin:24px auto;padding:35px;box-shadow:0 3px 15px #bcc7cf}
h1{font-size:25px;margin:8px 0}h2{font-size:15px;border-bottom:2px solid #1d6576;padding-bottom:5px;margin-top:22px}
p{line-height:1.5}.meta{color:#54707c;font-size:12px}table{border-collapse:collapse;width:100%;table-layout:fixed}
th,td{border:1px solid #bbc9d1;padding:7px;vertical-align:top;overflow-wrap:anywhere}th{background:#e9f1f3;text-align:left}
td[contenteditable]{min-height:28px;background:#fbfdff;outline-color:#1d6576}td[contenteditable]:empty:before{content:' ';white-space:pre}
[contenteditable]:focus{background:#fff9d9}footer{font-size:11px;margin-top:15px;color:#54707c}
@page{size:A4;margin:12mm}@media print{body{background:white;font-size:9px}nav{display:none}.page{padding:0;margin:0;box-shadow:none;max-width:none;break-after:page}.page:last-child{break-after:auto}h1{font-size:18px}h2{font-size:11px;margin-top:10px}th,td{padding:4px}tr{break-inside:avoid}td[contenteditable]{background:white}footer{font-size:9px}}
</style><nav><button onclick="window.print()">Imprimir / guardar PDF</button><button onclick="downloadCopy()">Descargar copia completada</button>Editar directamente las celdas. Guardar una copia por expediente.</nav>''']

for idx, s in enumerate(SHEETS):
    md = [f"# {s['code']} - {s['title']}", '', s['intro'], '', 'Versión 1.0 | Taller: __________ | Expediente: __________', '']
    html += [f'<section class="page"><div class="meta">FORMULARIOS DE TALLER / {s["code"]} / V1.0</div><h1>{escape(s["title"])}</h1><p>{escape(s["intro"])}</p>']
    story += [Paragraph(f'{s["code"]} - {s["title"]}', styles['Heading1']), p(s['intro']), Spacer(1, 5)]
    for title, heads, rows in s['sections']:
        md += ['## ' + title, '', '| ' + ' | '.join(heads) + ' |', '| ' + ' | '.join(['---']*len(heads)) + ' |']
        md += ['| ' + ' | '.join(x or '__________' for x in row) + ' |' for row in rows]
        md += ['']
        html += [f'<h2>{escape(title)}</h2><table><thead><tr>' + ''.join(f'<th>{escape(h)}</th>' for h in heads) + '</tr></thead><tbody>']
        for row in rows:
            html += ['<tr>' + ''.join(f'<td>{escape(v)}</td>' if v else '<td contenteditable="true" aria-label="Dato por completar"></td>' for v in row) + '</tr>']
        html += ['</tbody></table>']
        story += [Paragraph(title, styles['Heading2'])]
        data = [[p(x) for x in heads]] + [[p(x) for x in row] for row in rows]
        widths = [265, 262] if len(heads)==2 else ([245, 90, 192] if len(heads)==3 else [150,100,140,137])
        t = Table(data, colWidths=widths, repeatRows=1, minRowHeights=[15 if s['code']=='F02' else 20]*len(data))
        t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#e9f1f3')),('GRID',(0,0),(-1,-1),0.4,colors.HexColor('#a9bac4')),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),5),('RIGHTPADDING',(0,0),(-1,-1),5),('TOPPADDING',(0,0),(-1,-1),3),('BOTTOMPADDING',(0,0),(-1,-1),3)]))
        story.append(t)
    note = 'Estado físico: A = arañado; X = dañado; O = doblado; F = faltante. Adjuntar fotos o croquis numerados.' if s['code']=='F02' else 'Completar solo lo aplicable. Identificar responsable, fecha y evidencias. Conservar junto al checklist inicial.'
    md += [note, '']
    html += [f'<footer>{escape(note)}</footer></section>']
    story += [Spacer(1,6),p(note)]
    if idx < len(SHEETS)-1:
        story.append(PageBreak())
    (OUT / f'{s["code"].lower()}_{["recepcion","inventario","trabajo","entrega"][idx]}.md').write_text('\n'.join(md),encoding='utf-8')

html += ['''<script>
function downloadCopy(){
 const copy=document.documentElement.cloneNode(true);
 copy.querySelectorAll('[contenteditable]').forEach(el=>el.setAttribute('contenteditable','true'));
 const blob=new Blob(['<!doctype html>\\n'+copy.outerHTML],{type:'text/html;charset=utf-8'});
 const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='expediente-taller.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
</script></html>''']
(OUT/'formularios_taller.html').write_text('\n'.join(html),encoding='utf-8')

def footer(canvas, doc):
    canvas.setFont('Helvetica',8)
    canvas.setFillColor(colors.HexColor('#54707c'))
    canvas.drawString(34,22,'FORMULARIOS DE TALLER | V1.0 | Completar expediente en cada hoja')
    canvas.drawRightString(A4[0]-34,22,str(doc.page))

SimpleDocTemplate(str(OUT/'formularios_taller.pdf'),pagesize=A4,rightMargin=34,leftMargin=34,topMargin=30,bottomMargin=36).build(story,onFirstPage=footer,onLaterPages=footer)
print('Generados:',*[x.name for x in OUT.iterdir()],sep='\n')
