const CONNI_KEY = process.env.ConniKey;
const CONNI_TOKEN = process.env.ConniToken;

/**
 * Fetches all pages from a SIESA paginated endpoint.
 * @param {string} baseUrl - URL containing "numPag=1" which gets replaced per page
 * @returns {Promise<Array>} All "Datos" records concatenated
 */
export async function fetchAllPages(baseUrl) {
    const headers = {
        'Content-Type': 'application/json',
        'ConniKey': CONNI_KEY,
        'ConniToken': CONNI_TOKEN,
    };

    const allDatos = [];
    let page = 1;

    while (true) {
        const url = baseUrl.replace('numPag=1', `numPag=${page}`);
        const response = await fetch(url, { headers, signal: AbortSignal.timeout(60000) });

        if (!response.ok) {
            throw new Error(`SIESA API error ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();

        // SIESA returns: [{ codigo, mensaje, detalle: { Datos: [...], total_páginas, ... } }]
        const wrapper = Array.isArray(data) && data.length > 0 ? data[0] : data;

        if (wrapper.codigo != null && wrapper.codigo !== 0) {
            throw new Error(`SIESA codigo ${wrapper.codigo}: ${wrapper.mensaje || ''}`);
        }

        const detalle = wrapper.detalle || {};
        const datos = detalle.Datos || [];

        if (!datos.length) break;

        allDatos.push(...datos);

        const totalPaginas = detalle['total_páginas'] || detalle.total_paginas || detalle.totalPaginas || 1;
        if (page >= totalPaginas) break;

        page++;
    }

    return allDatos;
}
