import axios from 'axios';

// Genera archivos PDF dentro del navegador. Hace falta porque el dialogo de
// impresion entrega el PDF al usuario, no a la aplicacion: para adjuntarlo solo
// al comentario del ticket necesitamos el archivo como dato.

const API = '/api';
const authHdr = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

// Convierte un adjunto del ticket en data URI. Se descarga a traves del portal
// (no de Azure) para que la imagen sea del mismo origen y el lienzo no quede
// contaminado al dibujarla.
export const adjuntoADataUri = async (attachmentId) => {
    const res = await axios.get(`${API}/pqrs/attachments/${attachmentId}/raw`, {
        headers: authHdr(),
        responseType: 'blob',
    });
    return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(res.data);
    });
};

const CLASE_LINEA = 'pdf-linea';

// html2pdf corta la "foto" del documento a una altura fija, asi que un parrafo
// largo puede quedar cortado por la mitad de una linea al cambiar de hoja. Aqui
// cada parrafo se parte en bloques de una linea (los que el navegador ya habia
// formado) y se prohibe cortar dentro de un bloque: el texto sigue pudiendo
// pasar a la hoja siguiente, pero siempre entre linea y linea.
// Debe llamarse con el contenedor ya en el documento, para poder medir.
const partirParrafosEnLineas = (raiz) => {
    raiz.querySelectorAll('.parrafo:not(.sin)').forEach((parrafo) => {
        // 1. Cada palabra en su <span>, para saber en que linea cae. Los saltos
        //    de linea (<br>) y los espacios se conservan tal cual.
        const piezas = [];
        Array.from(parrafo.childNodes).forEach((nodo) => {
            if (nodo.nodeType === Node.TEXT_NODE) {
                nodo.textContent.split(/(\s+)/).filter(Boolean).forEach((trozo) => {
                    if (/^\s+$/.test(trozo)) {
                        piezas.push({ nodo: document.createTextNode(trozo) });
                    } else {
                        const span = document.createElement('span');
                        span.textContent = trozo;
                        piezas.push({ nodo: span, palabra: true });
                    }
                });
            } else if (nodo.nodeName === 'BR') {
                piezas.push({ nodo, salto: true });
            } else {
                piezas.push({ nodo: nodo.cloneNode(true), palabra: true });
            }
        });

        parrafo.textContent = '';
        piezas.forEach(p => parrafo.appendChild(p.nodo));

        // 2. Se agrupan por la altura a la que quedo cada palabra.
        const lineas = [[]];
        let ultimoTop = null;
        piezas.forEach((p) => {
            if (p.salto) {
                lineas[lineas.length - 1].porSalto = true;
                lineas.push([]);
                ultimoTop = null;
                return;
            }
            if (p.palabra) {
                const top = Math.round(p.nodo.offsetTop);
                if (ultimoTop !== null && top !== ultimoTop) lineas.push([]);
                ultimoTop = top;
            }
            lineas[lineas.length - 1].push(p);
        });

        // 3. Una linea = un bloque que no se corta. Las lineas que el navegador
        //    ajusto solas se justifican; la ultima de cada parrafo, o la que
        //    antecede a un salto manual, queda a la izquierda.
        const bloques = lineas.map((linea, i) => {
            const div = document.createElement('div');
            div.className = CLASE_LINEA;
            div.style.cssText = 'break-inside:avoid;page-break-inside:avoid;';
            const esUltima = i === lineas.length - 1;
            // Quita el espacio que sobra al final: no debe empujar la justificacion
            while (linea.length && !linea[linea.length - 1].palabra) linea.pop();
            div.style.textAlignLast = (esUltima || linea.porSalto) ? 'left' : 'justify';
            linea.forEach(p => div.appendChild(p.nodo));
            if (!linea.length) div.innerHTML = '&nbsp;';   // linea en blanco (doble salto)
            return div;
        });

        parrafo.textContent = '';
        bloques.forEach(b => parrafo.appendChild(b));
    });
};

// Arma un PDF a partir de HTML suelto y lo devuelve como Blob.
export const htmlAPdfBlob = async (html, estilos, { formato = 'letter', margen = 12 } = {}) => {
    const contenedor = document.createElement('div');
    // Fuera de pantalla pero con el ancho real del area imprimible (hoja menos
    // margenes): html2pdf pinta el documento con ese ancho, y si aqui se midiera
    // con otro, las lineas partidas en partirParrafosEnLineas se volverian a
    // envolver distinto.
    const anchoHojaMm = formato === 'a4' ? 210 : 215.9;
    const anchoPx = Math.floor((anchoHojaMm - 2 * margen) * 96 / 25.4);
    contenedor.style.cssText = `position:fixed;left:-10000px;top:0;width:${anchoPx}px;background:#fff;`;
    contenedor.innerHTML = `<style>${estilos}</style><div class="pdf-raiz">${html}</div>`;
    document.body.appendChild(contenedor);

    try {
        // La libreria pesa cerca de 1 MB: se carga solo al generar un PDF, para
        // no cargarsela a todo el que abre el portal.
        const { default: html2pdf } = await import('html2pdf.js');

        partirParrafosEnLineas(contenedor);

        // Espera a que las imagenes esten listas; si no, salen en blanco
        const imagenes = Array.from(contenedor.querySelectorAll('img'));
        await Promise.all(imagenes.map(img => img.complete
            ? Promise.resolve()
            : new Promise(r => { img.onload = r; img.onerror = r; })));

        return await html2pdf()
            .set({
                margin: margen,
                image: { type: 'jpeg', quality: 0.95 },
                html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false },
                jsPDF: { unit: 'mm', format: formato, orientation: 'portrait' },
                pagebreak: { mode: ['css', 'legacy'], avoid: `.${CLASE_LINEA}` },
            })
            .from(contenedor.querySelector('.pdf-raiz'))
            .outputPdf('blob');
    } finally {
        document.body.removeChild(contenedor);
    }
};

export const descargarBlob = (blob, nombre) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
};
