import { ticketCode } from '../utils/ticketCode';

// Carta de respuesta al cliente, siguiendo el formato del documento de Word:
// membrete con el logo, ciudad y fecha, destinatario, asunto, cuerpo, despedida
// con la firma, y el pie con los datos de la empresa.

const PIE = 'Calle 10 No. 21A - 120 Yumbo, Valle, Colombia // Tel. (602) 489 99 39 // www.koscolombia.com';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// La fecha se escribe en letras, como en la carta original
export const fechaLarga = (v) => {
    if (!v) return '';
    const [y, m, d] = String(v).slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return String(v);
    return `${d} de ${MESES[m - 1]} de ${y}`;
};

// Cada linea en blanco separa parrafos
const parrafos = (texto) => String(texto || '')
    .split(/\n\s*\n/)
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');

// La carta se arma como tabla a proposito. Un thead marcado como
// table-header-group y un tfoot como table-footer-group son la forma que los
// navegadores repiten en cada hoja al imprimir: asi el membrete y el pie
// acompanan tambien a la segunda pagina y siguientes.
export const construirCartaHTML = ({ ticket, carta, firma = null, logo }) => `
<table class="carta">
  <thead>
    <tr><td class="celda-membrete">
      <svg class="banda" viewBox="0 0 1000 34" preserveAspectRatio="none" aria-hidden="true">
        <polygon points="0,0 1000,0 1000,34 0,34" fill="#8FC0DF"/>
        <polygon points="0,0 355,0 295,34 0,34" fill="#4FC1EA"/>
      </svg>
      <div class="membrete"><img src="${logo}" alt="Kos Colombia"></div>
    </td></tr>
  </thead>

  <tfoot>
    <tr><td class="celda-pie">
      <p class="pie">${esc(PIE)}</p>
      <p class="ref">Radicado ${esc(ticketCode(ticket))}</p>
    </td></tr>
  </tfoot>

  <tbody>
    <tr><td class="celda-cuerpo">
      <p class="lugar"><strong>${esc(carta.Ciudad || 'Yumbo')}, ${esc(fechaLarga(carta.Fecha))}</strong></p>

      <p class="dest"><strong>Señores:</strong><br>${esc(carta.Destinatario || '')}</p>

      <p class="asunto"><strong>Asunto:</strong> ${esc(carta.Asunto || '')}</p>

      <div class="cuerpo">${parrafos(carta.Cuerpo)}</div>

      <p class="desp">${esc(carta.Despedida || 'Atentamente,')}</p>

      <div class="firma">
        ${firma?.imagen ? `<img src="${firma.imagen}" alt="Firma">` : '<div class="hueco"></div>'}
        <p class="quien"><strong>${esc(carta.FirmanteNombre || '')}</strong><br>${esc(carta.FirmanteCargo || '')}</p>
      </div>
    </td></tr>
  </tbody>
</table>`;

export const ESTILOS_CARTA = `
  /* La pagina no lleva margen propio: el aire lo pone .carta con su relleno.
     Asi la banda del membrete llega de borde a borde, y el resultado es el
     mismo en la ventana de impresion y en el PDF generado. */
  /* La pagina no lleva margen propio: el aire lo pone cada celda con su
     relleno, para que la banda del membrete llegue de borde a borde. */
  @page { size: letter; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; }
  .carta {
    width: 100%;
    border-collapse: collapse;
    font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
    font-size: 11pt; line-height: 1.6; color: #16232e;
    /* Imprescindible: sin esto el navegador descarta los fondos al imprimir y
       la banda del membrete desaparece del PDF, aunque se vea en pantalla. */
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  /* La clave para que membrete y pie se repitan en cada hoja */
  .carta thead { display: table-header-group; }
  .carta tfoot { display: table-footer-group; }
  .carta td { padding: 0; vertical-align: top; }

  .carta .celda-cuerpo { padding: 0 22mm 10mm; }
  .carta .celda-pie { padding: 0 22mm 12mm; }

  /* Banda superior del membrete, con el corte diagonal a la izquierda.
     Va como SVG y no como fondo CSS: los fondos se omiten al imprimir salvo
     que el usuario active "graficos de fondo", pero un SVG siempre se dibuja. */
  .carta .banda {
    display: block;
    width: 100%;
    height: 34px;
  }
  /* El logo va pegado a la banda y la fecha arranca justo debajo: con mas aire
     el cuerpo de la carta quedaba empujado demasiado hacia el centro. */
  .carta .membrete { text-align: right; padding: 6px 22mm 0; margin-bottom: 6px; }
  .carta .membrete img { height: 104px; width: auto; }
  .carta p { margin: 0 0 14px; }
  .carta .lugar { margin-bottom: 20px; }
  .carta .dest { margin-bottom: 18px; }
  .carta .asunto { margin-bottom: 20px; }
  /* Si el cuerpo pasa a otra hoja, que no quede una linea suelta a un lado */
  .carta .cuerpo p { text-align: justify; margin: 0 0 14px; orphans: 3; widows: 3; }
  /* La despedida y la firma viajan juntas: una firma sola al inicio de la
     segunda hoja se lee como si faltara algo. */
  .carta .desp { margin: 24px 0 6px; break-after: avoid; page-break-after: avoid; }
  .carta .firma { break-inside: avoid; page-break-inside: avoid; }
  .carta .firma img { max-height: 62px; max-width: 240px; object-fit: contain; display: block; }
  .carta .firma .hueco { height: 52px; }
  .carta .firma .quien { margin: 4px 0 0; line-height: 1.4; }
  .carta .pie {
    margin: 18px 0 0; padding-top: 8px; border-top: 1px solid #dfe6ec;
    font-size: 8pt; color: #5b6b78; text-align: center;
  }
  .carta .ref { margin: 0; font-size: 7.5pt; color: #9aa8b4; text-align: center; }
`;

export const imprimirCarta = ({ ticket, carta, firma = null }) => {
    const logo = `${window.location.origin}/logo-kos-color.png`;
    const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${esc(ticketCode(ticket))} - Carta de respuesta</title>
<style>
${ESTILOS_CARTA}
  .noprint { text-align: center; margin-bottom: 18px; }
  .noprint button {
    font: 600 10pt 'Segoe UI', Arial, sans-serif; color: #fff; cursor: pointer;
    background: #009FE3; border: none; border-radius: 8px; padding: 9px 22px;
  }
  @media print { .noprint { display: none; } }
</style>
</head>
<body>
<div class="noprint"><button onclick="window.print()">Imprimir / Guardar como PDF</button></div>
${construirCartaHTML({ ticket, carta, firma, logo })}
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
