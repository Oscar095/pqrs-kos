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

// Arma un PDF a partir de HTML suelto y lo devuelve como Blob.
export const htmlAPdfBlob = async (html, estilos, { formato = 'letter', margen = 12 } = {}) => {
    const contenedor = document.createElement('div');
    // Fuera de pantalla pero con ancho real: html2canvas necesita medir la caja
    contenedor.style.cssText = 'position:fixed;left:-10000px;top:0;width:816px;background:#fff;';
    contenedor.innerHTML = `<style>${estilos}</style><div class="pdf-raiz">${html}</div>`;
    document.body.appendChild(contenedor);

    try {
        // La libreria pesa cerca de 1 MB: se carga solo al generar un PDF, para
        // no cargarsela a todo el que abre el portal.
        const { default: html2pdf } = await import('html2pdf.js');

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
                pagebreak: { mode: ['css', 'legacy'] },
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
