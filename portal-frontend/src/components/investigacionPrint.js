import { ticketCode } from '../utils/ticketCode';

// Vista de impresion del F-035. Se abre en una ventana aparte con su propio
// HTML: asi el PDF sale en blanco y negro con el formato del documento, sin
// arrastrar el tema oscuro del portal.

const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const nl2br = (v) => esc(v).replace(/\n/g, '<br>');

const fecha = (v) => {
    if (!v) return '';
    const [y, m, d] = String(v).slice(0, 10).split('-');
    return y && m && d ? `${d}/${m}/${y}` : String(v);
};

const filasAcciones = (acciones, tipo) => {
    const filas = acciones.filter(a => (tipo === 'Correccion' ? a.Tipo === 'Correccion' : a.Tipo !== 'Correccion'))
        .filter(a => (a.Accion || '').trim());
    if (filas.length === 0) return '<tr><td colspan="3" class="vacio">Sin acciones registradas</td></tr>';
    return filas.map(a => `
        <tr>
            <td>${nl2br(a.Accion)}</td>
            <td class="c">${esc(a.Responsable)}</td>
            <td class="c">${fecha(a.Fecha)}</td>
        </tr>`).join('');
};

const filasEficacia = (eficacia) => {
    const filas = eficacia.filter(e => (e.Metodo || '').trim() || (e.EvidenciaEsperada || '').trim() || e.FechaEvaluacion);
    if (filas.length === 0) return '<tr><td colspan="3" class="vacio">Sin evaluaciones registradas</td></tr>';
    return filas.map(e => `
        <tr>
            <td>${nl2br(e.Metodo)}</td>
            <td>${esc(e.EvidenciaEsperada)}</td>
            <td class="c">${fecha(e.FechaEvaluacion)}</td>
        </tr>`).join('');
};

export const imprimirInvestigacion = ({ ticket, form, acciones = [], eficacia = [], firma = null }) => {
    const codigo = ticketCode(ticket);
    const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${esc(codigo)} - Investigacion del reclamo</title>
<style>
  @page { size: letter; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 9pt; color: #000; margin: 0; }
  table { width: 100%; border-collapse: collapse; }
  td, th { border: 1px solid #000; padding: 4px 6px; vertical-align: top; }
  .cab td { border: none; padding: 2px 6px; }
  .titulo { font-size: 12pt; font-weight: bold; text-align: center; }
  .marco { border: 1px solid #000; margin-bottom: 8px; }
  .seccion { background: #d9d9d9; font-weight: bold; text-transform: uppercase; font-size: 8.5pt; }
  .nota { font-weight: normal; text-transform: none; font-size: 7.5pt; }
  .et { background: #f2f2f2; font-weight: bold; font-size: 7.5pt; text-transform: uppercase; white-space: nowrap; }
  .c { text-align: center; }
  .vacio { text-align: center; font-style: italic; color: #555; }
  .texto { min-height: 42px; }
  .firma td { height: 46px; }
  .pie { margin-top: 10px; font-size: 7pt; color: #444; text-align: right; }
  @media print { .noprint { display: none; } }
  .noprint { text-align: center; margin-bottom: 10px; }
  .noprint button { font-size: 11pt; padding: 8px 18px; cursor: pointer; }
</style>
</head>
<body>

<div class="noprint">
  <button onclick="window.print()">Imprimir / Guardar como PDF</button>
</div>

<div class="marco">
  <table class="cab">
    <tr>
      <td style="width:22%">Proceso: SIG<br>Codigo: F-035<br>Version: 05</td>
      <td class="titulo">ACCIONES PREVENTIVAS / CORRECTIVAS Y DE MEJORAMIENTO<br>(BASE CAPA)</td>
      <td style="width:22%; text-align:right">N°<br><strong style="font-size:13pt">${esc(codigo)}</strong></td>
    </tr>
  </table>
</div>

<table>
  <tr>
    <td class="et">Fecha de recepcion</td><td>${fecha(form.FechaRecepcion)}</td>
    <td class="et">Nombre cliente</td><td colspan="3">${esc(form.ClienteNombre)}</td>
  </tr>
  <tr>
    <td class="et">Fuente</td><td>${esc(form.Fuente)}</td>
    <td class="et">Tipo de defecto</td><td colspan="3">${esc(form.TipoDefecto)}</td>
  </tr>
  <tr>
    <td class="et">Tipo de accion</td><td>${esc(form.TipoAccion)}</td>
    <td class="et">Proceso(s) involucrado(s)</td><td colspan="3">${esc(form.ProcesosInvolucrados)}</td>
  </tr>
  <tr>
    <td class="et">Reporta</td><td colspan="3">${esc(form.ReportadoPor)}</td>
    <td class="et">Fecha respuesta</td><td>${fecha(form.FechaRespuesta)}</td>
  </tr>
</table>

<table style="margin-top:8px">
  <tr><td class="seccion">Descripcion de la no conformidad real o potencial u oportunidad de mejora</td></tr>
  <tr><td class="texto">${nl2br(form.Descripcion)}</td></tr>
</table>

<table style="margin-top:8px">
  <tr><td colspan="3" class="seccion">Correccion <span class="nota">(Accion para eliminar el problema o la no conformidad)</span></td></tr>
  <tr><th class="et" style="width:60%">Accion</th><th class="et">Responsable</th><th class="et">Fecha</th></tr>
  ${filasAcciones(acciones, 'Correccion')}
</table>

<table style="margin-top:8px">
  <tr><td class="seccion">Analisis de la causa <span class="nota">(causa o causas por la que se presento la no conformidad)</span></td></tr>
  <tr><td class="texto">${nl2br(form.AnalisisCausa)}</td></tr>
  <tr><td class="seccion">Causa raiz</td></tr>
  <tr><td class="texto">${nl2br(form.CausaRaiz)}</td></tr>
</table>

<table style="margin-top:8px">
  <tr><td colspan="3" class="seccion">Accion correctiva / preventiva <span class="nota">(acciones que permitiran eliminar las causas reales o potenciales)</span></td></tr>
  <tr><th class="et" style="width:60%">Accion</th><th class="et">Responsable</th><th class="et">Fecha</th></tr>
  ${filasAcciones(acciones, 'Correctiva')}
</table>

<table style="margin-top:8px">
  <tr><td colspan="3" class="seccion">Evaluacion de la eficacia</td></tr>
  <tr><th class="et" style="width:60%">Metodo</th><th class="et">Evidencia esperada</th><th class="et">Fecha de evaluacion</th></tr>
  ${filasEficacia(eficacia)}
</table>

<table style="margin-top:8px" class="firma">
  <tr><td colspan="2" class="seccion" style="height:auto">Firma</td></tr>
  <tr>
    <td style="width:50%">Elaborado por: ${esc(form.ElaboradoPor)}<br>Cargo: ${esc(form.CargoElaborado)}</td>
    <td>Firma:${firma?.imagen
        ? `<br><img src="${firma.imagen}" alt="Firma" style="max-height:60px;max-width:90%;object-fit:contain">`
        : ''}</td>
  </tr>
</table>

<p class="pie">Generado desde el portal PQRS &middot; ${new Date().toLocaleString('es-CO')}</p>

</body>
</html>`;

    const ventana = window.open('', '_blank');
    if (!ventana) {
        alert('El navegador bloqueo la ventana emergente. Habilita las ventanas emergentes para este sitio y vuelve a intentarlo.');
        return;
    }
    ventana.document.write(html);
    ventana.document.close();
    ventana.focus();
};
