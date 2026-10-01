import { ticketCode } from '../utils/ticketCode';

// Vista de impresion del F-035. Se abre en una ventana aparte con su propio
// HTML: asi el PDF sale con formato de documento y no arrastra el tema oscuro
// del portal.
//
// El diseno evita la reja de bordes tipo hoja de calculo: las secciones se
// separan por color y espacio, y las tablas solo llevan lineas horizontales.

const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const nl2br = (v) => esc(v).replace(/\n/g, '<br>');

const fecha = (v) => {
    if (!v) return '';
    const [y, m, d] = String(v).slice(0, 10).split('-');
    return y && m && d ? `${d}/${m}/${y}` : String(v);
};

const dato = (etiqueta, valor) => `
    <div class="dato">
        <span class="et">${esc(etiqueta)}</span>
        <span class="val">${esc(valor) || '<span class="sin">—</span>'}</span>
    </div>`;

const bloque = (titulo, contenido, nota = '') => `
    <section class="bloque">
        <h2>${esc(titulo)}${nota ? `<span class="nota">${esc(nota)}</span>` : ''}</h2>
        ${contenido}
    </section>`;

const parrafo = (texto) => (texto && String(texto).trim())
    ? `<div class="parrafo">${nl2br(texto)}</div>`
    : '<div class="parrafo sin">Sin informacion registrada</div>';

const tabla = (encabezados, filas, vacio) => {
    if (filas.length === 0) return `<div class="parrafo sin">${esc(vacio)}</div>`;
    return `
    <table>
        <thead>
            <tr>${encabezados.map((h, i) => `<th${i > 0 ? ' class="c"' : ''}>${esc(h)}</th>`).join('')}</tr>
        </thead>
        <tbody>${filas.join('')}</tbody>
    </table>`;
};

const filasAcciones = (acciones, tipo) => acciones
    .filter(a => (tipo === 'Correccion' ? a.Tipo === 'Correccion' : a.Tipo !== 'Correccion'))
    .filter(a => (a.Accion || '').trim())
    .map((a, i) => `
        <tr class="${i % 2 ? 'alt' : ''}">
            <td>${nl2br(a.Accion)}</td>
            <td class="c">${esc(a.Responsable)}</td>
            <td class="c nowrap">${fecha(a.Fecha)}</td>
        </tr>`);

const filasEficacia = (eficacia) => eficacia
    .filter(e => (e.Metodo || '').trim() || (e.EvidenciaEsperada || '').trim() || e.FechaEvaluacion)
    .map((e, i) => `
        <tr class="${i % 2 ? 'alt' : ''}">
            <td>${nl2br(e.Metodo)}</td>
            <td>${esc(e.EvidenciaEsperada)}</td>
            <td class="c nowrap">${fecha(e.FechaEvaluacion)}</td>
        </tr>`);

export const ESTILOS_INVESTIGACION = `
  @page { size: letter; margin: 14mm 13mm; }

  :root {
    --azul: #009FE3;
    --azul-oscuro: #0b6f9c;
    --tinta: #16232e;
    --suave: #5b6b78;
    --linea: #dfe6ec;
    --fondo: #f5f8fa;
  }

  * { box-sizing: border-box; }

  body {
    font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
    font-size: 9.5pt;
    line-height: 1.45;
    color: var(--tinta);
    margin: 0;
    /* Sin esto los navegadores omiten fondos y colores al imprimir */
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* ── Encabezado ──────────────────────────────────────────────── */
  header {
    display: flex;
    align-items: center;
    gap: 14px;
    background: linear-gradient(100deg, var(--azul) 0%, var(--azul-oscuro) 100%);
    color: #fff;
    border-radius: 10px;
    padding: 12px 16px;
  }
  header img { height: 30px; width: auto; }
  header .sep { width: 1px; height: 34px; background: rgba(255,255,255,.35); }
  header h1 { font-size: 13pt; font-weight: 700; margin: 0; letter-spacing: .2px; }
  header .sub { font-size: 7.5pt; opacity: .85; text-transform: uppercase; letter-spacing: 1.2px; margin-top: 2px; }
  header .num { margin-left: auto; text-align: right; }
  header .num small { display: block; font-size: 7pt; opacity: .85; text-transform: uppercase; letter-spacing: 1.2px; }
  header .num strong { font-size: 16pt; font-weight: 700; letter-spacing: .5px; }

  /* ── Ficha de datos ──────────────────────────────────────────── */
  .ficha {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0 18px;
    margin: 14px 0 4px;
  }
  .dato { padding: 6px 0; border-bottom: 1px solid var(--linea); }
  .dato .et {
    display: block; font-size: 6.8pt; text-transform: uppercase;
    letter-spacing: 1.1px; color: var(--suave); font-weight: 700;
  }
  .dato .val { display: block; font-size: 9.5pt; margin-top: 1px; }
  .sin { color: #9aa8b4; font-style: italic; }

  /* ── Secciones ───────────────────────────────────────────────── */
  /* Las secciones SI pueden partirse entre paginas. Cuando se les prohibia,
     un analisis de causa largo que no cabia en lo que quedaba de hoja se iba
     entero a la siguiente y dejaba media pagina en blanco. */
  .bloque { margin-top: 15px; }
  .bloque h2 {
    font-size: 8.5pt; font-weight: 700; text-transform: uppercase;
    letter-spacing: 1.4px; color: var(--azul-oscuro);
    margin: 0 0 7px; padding-left: 9px;
    border-left: 3px solid var(--azul);
    /* El titulo nunca queda solo al pie: arrastra consigo el inicio del texto */
    break-after: avoid;
    page-break-after: avoid;
  }
  .bloque h2 .nota {
    display: block; font-size: 7pt; font-weight: 400; text-transform: none;
    letter-spacing: 0; color: var(--suave); margin-top: 2px;
  }

  .parrafo {
    background: var(--fondo);
    border-radius: 8px;
    padding: 10px 12px;
    text-align: justify;
    /* Si el texto se parte, que nunca quede una sola linea suelta a un lado */
    orphans: 3;
    widows: 3;
  }

  /* ── Tablas: solo lineas horizontales ────────────────────────── */
  table { width: 100%; border-collapse: collapse; }
  thead th {
    font-size: 6.8pt; text-transform: uppercase; letter-spacing: 1.1px;
    color: var(--suave); font-weight: 700; text-align: left;
    padding: 0 10px 5px; border-bottom: 1.5px solid var(--azul);
  }
  tbody td { padding: 7px 10px; vertical-align: top; border-bottom: 1px solid var(--linea); }
  tbody tr.alt td { background: var(--fondo); }
  /* La tabla puede continuar en la hoja siguiente, pero sin cortar una fila
     por la mitad y repitiendo el encabezado para no perder de que es cada dato */
  tr { break-inside: avoid; page-break-inside: avoid; }
  thead { display: table-header-group; }
  .c { text-align: center; }
  .nowrap { white-space: nowrap; }

  /* ── Firma ───────────────────────────────────────────────────── */
  .firma { margin-top: 18px; display: flex; gap: 24px; page-break-inside: avoid; }
  .firma .caja { flex: 1; }
  .firma .linea-firma {
    height: 52px; display: flex; align-items: flex-end;
    border-bottom: 1px solid var(--tinta); margin-bottom: 5px;
  }
  .firma .linea-firma img { max-height: 50px; max-width: 80%; object-fit: contain; }
  .firma .quien { font-size: 9pt; font-weight: 600; }
  .firma .cargo { font-size: 8pt; color: var(--suave); }

  /* ── Evidencia fotografica ───────────────────────────────────── */
  .galeria { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
  .foto { break-inside: avoid; page-break-inside: avoid; }
  /* 'contain' en vez de 'cover': la evidencia se muestra completa, sin recortar.
     El alto es casi el doble del anterior para que se aprecie el detalle. */
  .foto img {
    width: 100%; height: 280px; object-fit: contain;
    background: var(--fondo);
    border-radius: 8px; border: 1px solid var(--linea); display: block;
  }
  .foto span {
    display: block; font-size: 6.8pt; color: var(--suave);
    margin-top: 3px; text-align: center;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }

  footer {
    margin-top: 18px; padding-top: 7px; border-top: 1px solid var(--linea);
    display: flex; justify-content: space-between;
    font-size: 6.8pt; color: var(--suave);
  }
`;

// El HTML del documento, sin la ventana: lo comparten la vista de impresion y
// el generador de PDF.
export const construirInvestigacionHTML = ({ ticket, form, acciones = [], eficacia = [], firma = null, fotos = [], logo }) => {
    const codigo = ticketCode(ticket);
    // Las internas no tienen cliente: llevan responsable y area que detecta
    const esInterna = ticket.Tipo === 'Interna';
    return `
<header>
  <img src="${logo}" alt="Kos Colombia">
  <div class="sep"></div>
  <div>
    <h1>Investigacion del reclamo</h1>
    <div class="sub">Acciones preventivas, correctivas y de mejoramiento</div>
  </div>
  <div class="num">
    <small>Radicado</small>
    <strong>${esc(codigo)}</strong>
  </div>
</header>

<div class="ficha">
  ${dato('Fecha de recepcion', fecha(form.FechaRecepcion))}
  ${dato('Fuente', form.Fuente)}
  ${dato('Tipo de accion', form.TipoAccion)}
  ${dato(esInterna ? 'Responsable' : 'Cliente', form.ClienteNombre)}
  ${dato('Tipo de defecto', form.TipoDefecto)}
  ${esInterna
        ? dato('Area que detecta', form.Area)
        : dato('Proceso(s) involucrado(s)', form.ProcesosInvolucrados)}
  ${dato('Reporta', form.ReportadoPor)}
  ${dato('Fecha de respuesta', fecha(form.FechaRespuesta))}
  ${dato('Elaborado por', form.ElaboradoPor)}
</div>

${bloque('Descripcion de la no conformidad', parrafo(form.Descripcion),
        'No conformidad real o potencial u oportunidad de mejora')}

${bloque('Correccion',
        tabla(['Accion', 'Responsable', 'Fecha'], filasAcciones(acciones, 'Correccion'),
            'Sin acciones registradas'),
        'Accion para eliminar el problema o la no conformidad')}

${bloque('Analisis de la causa', parrafo(form.AnalisisCausa),
        'Causa o causas por las que se presento la no conformidad')}

${bloque('Causa raiz', parrafo(form.CausaRaiz))}

${bloque('Accion correctiva / preventiva',
        tabla(['Accion', 'Responsable', 'Fecha'], filasAcciones(acciones, 'Correctiva'),
            'Sin acciones registradas'),
        'Acciones que permitiran eliminar las causas reales o potenciales')}

${bloque('Evaluacion de la eficacia',
        tabla(['Metodo', 'Evidencia esperada', 'Fecha de evaluacion'], filasEficacia(eficacia),
            'Sin evaluaciones registradas'))}

<div class="firma">
  <div class="caja">
    <div class="linea-firma">
      ${firma?.imagen ? `<img src="${firma.imagen}" alt="Firma">` : ''}
    </div>
    <div class="quien">${esc(form.ElaboradoPor) || '&nbsp;'}</div>
    <div class="cargo">${esc(form.CargoElaborado) || 'Elaborado por'}</div>
  </div>
  <div class="caja">
    <div class="linea-firma"></div>
    <div class="quien">&nbsp;</div>
    <div class="cargo">Recibido / Revisado</div>
  </div>
</div>

${fotos.length > 0 ? `
<section class="bloque">
  <h2>Evidencia fotografica<span class="nota">Registro grafico del reclamo</span></h2>
  <div class="galeria">
    ${fotos.map(f => `
      <figure class="foto" style="margin:0">
        <img src="${f.url}" alt="${esc(f.att.FileName)}">
        <span>${esc(f.att.FileName)}</span>
      </figure>`).join('')}
  </div>
</section>` : ''}

<footer>
  <span>Proceso SIG &middot; Formato F-035 &middot; Version 05</span>
  <span>Portal PQRS &middot; ${new Date().toLocaleString('es-CO')}</span>
</footer>`;
};

export const imprimirInvestigacion = (datos) => {
    const logo = `${window.location.origin}/logo-kos.png`;
    const codigo = ticketCode(datos.ticket);

    const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${esc(codigo)} - Investigacion del reclamo</title>
<style>
${ESTILOS_INVESTIGACION}
  /* ── Barra de la ventana, no se imprime ──────────────────────── */
  .noprint { text-align: center; margin-bottom: 14px; }
  .noprint button {
    font: 600 10pt 'Segoe UI', Arial, sans-serif; color: #fff; cursor: pointer;
    background: #009FE3; border: none; border-radius: 8px; padding: 9px 22px;
  }
  @media print { .noprint { display: none; } }
</style>
</head>
<body>

<div class="noprint">
  <button onclick="window.print()">Imprimir / Guardar como PDF</button>
</div>

${construirInvestigacionHTML({ ...datos, logo })}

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
