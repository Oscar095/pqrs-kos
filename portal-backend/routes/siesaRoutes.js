import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { CacheStore } from '../utils/cache.js';
import { connectDB, sql } from '../config/db.js';

const router = express.Router();

const SIESA_PUBLICA = 'https://apisiesa.azurewebsites.net';

// SIESA_API_URL existe para apuntar a la API en local mientras se prueba. Pero
// si ese valor de pruebas queda guardado en el servidor, apunta a un localhost
// donde no hay nada escuchando y TODA consulta a SIESA falla en silencio: fue
// justo lo que paso, con SIESA_API_URL=http://localhost:8000 en Azure. Fuera
// del entorno local se ignora cualquier direccion local.
const resolverBaseSiesa = () => {
    const configurada = process.env.SIESA_API_URL?.trim();
    if (!configurada) return SIESA_PUBLICA;

    const esLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(configurada);
    if (esLocal && process.env.NODE_ENV === 'production') {
        console.warn(
            `[siesa] SIESA_API_URL apunta a ${configurada} en produccion; se ignora y se usa ${SIESA_PUBLICA}. ` +
            'Conviene borrar esa variable en la configuracion del App Service.'
        );
        return SIESA_PUBLICA;
    }
    return configurada;
};

const OPS_BASE = resolverBaseSiesa();
const SIESA_BASE = `${OPS_BASE}/facturas-pqrs`;

// La consulta de facturas pesa ~15 MB en frio y tarda unos 10 s en SIESA, asi
// que el proxy espera lo suficiente en vez de cortar a mitad de camino.
const SIESA_TIMEOUT = 60_000;

// Cache instances
const razonesCache  = new CacheStore(10 * 60 * 1000); // 10 min
const facturasCache = new CacheStore(5 * 60 * 1000);  // 5 min
const opsCache      = new CacheStore(5 * 60 * 1000);  // 5 min

// Store de OPs recientes (últimas 20 buscadas exitosamente)
const recentOpsStore = [];
const MAX_RECENT_OPS = 20;

router.use(verifyToken);

// Trae el detalle real del error de SIESA en vez de un "algo fallo": si la
// consulta de SIESA se rompe, el mensaje tiene que llegar hasta el formulario.
async function pedirSiesa(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(SIESA_TIMEOUT) });

    if (!response.ok) {
        let detalle = '';
        try {
            const cuerpo = await response.json();
            detalle = typeof cuerpo?.detail === 'string' ? cuerpo.detail : '';
        } catch {
            // La respuesta de error no era JSON; nos quedamos con el codigo.
        }
        const error = new Error(detalle || `SIESA respondio ${response.status}`);
        error.status = response.status;
        throw error;
    }

    return response.json();
}

const texto = (valor) => (typeof valor === 'string' ? valor.trim() : valor);

// La consulta trae una fila por linea de la factura, asi que una misma factura
// se repite tantas veces como referencias tenga (un cliente grande: 5.442 filas
// para 1.281 facturas). Al desplegable solo le sirve la factura, y mandar todas
// las lineas al navegador son ~1 MB de opciones repetidas.
function facturasUnicas(filas) {
    const porDocumento = new Map();

    for (const fila of filas) {
        const numero = fila?.['No Documento'];
        if (numero === undefined || numero === null || numero === '') continue;

        // El consecutivo es por tipo de documento, asi que KN 96 y KX 96 son dos
        // facturas distintas (y de clientes distintos): hay 96 numeros repetidos
        // entre los dos tipos. La llave tiene que incluir el tipo.
        const tipo = texto(fila['Documento']) || '';
        const clave = `${tipo}::${numero}`;
        const existente = porDocumento.get(clave);
        if (existente) {
            existente.Lineas += 1;
            continue;
        }

        porDocumento.set(clave, {
            'No Documento': numero,
            'Documento': tipo,
            'Fecha': fila['Fecha'] || '',
            'Cliente': texto(fila['Cliente']) || '',
            'Lineas': 1,
        });
    }

    return [...porDocumento.values()]
        .sort((a, b) => String(b.Fecha).localeCompare(String(a.Fecha)));
}

// Las cabeceras HTTP solo admiten ASCII: los mensajes de error traen tildes
const soloAscii = (v) => String(v ?? '').normalize('NFD').replace(/[^ -~]/g, '').slice(0, 180);

// Ultimo intento contra SIESA, para poder diagnosticar sin entrar al servidor
const estadoSiesa = { ultimoIntento: null, ok: null, error: null, total: null };

// Guarda el listado completo. Se reemplaza entero: si un cliente desaparece de
// SIESA, tampoco debe seguir ofreciendose aqui.
async function guardarClientes(lista) {
    const pool = await connectDB();

    // Se limpian duplicados y espacios antes de guardar
    const nombres = [...new Set(
        lista.map(n => String(n || '').trim()).filter(Boolean)
    )];
    if (!nombres.length) return;

    const transaccion = pool.transaction();
    await transaccion.begin();
    try {
        await transaccion.request().query('DELETE FROM PQRS_ClientesSiesa');

        // Por lotes: un INSERT por nombre serian mil viajes, y uno solo con mil
        // parametros supera el limite de SQL Server (2100).
        const LOTE = 400;
        for (let i = 0; i < nombres.length; i += LOTE) {
            const trozo = nombres.slice(i, i + LOTE);
            const request = transaccion.request();
            const valores = trozo.map((nombre, j) => {
                request.input(`n${j}`, sql.NVarChar(300), nombre);
                return `(@n${j})`;
            });
            await request.query(
                `INSERT INTO PQRS_ClientesSiesa (Nombre) VALUES ${valores.join(', ')}`
            );
        }

        await transaccion.commit();
    } catch (e) {
        await transaccion.rollback();
        throw e;
    }
}

async function leerClientesGuardados() {
    const pool = await connectDB();
    const r = await pool.request().query(
        'SELECT Nombre FROM PQRS_ClientesSiesa ORDER BY Nombre'
    );
    return r.recordset.map(x => x.Nombre);
}

// Consulta SIESA y deja copia. Devuelve la lista o lanza el error.
async function traerYGuardarClientes() {
    estadoSiesa.ultimoIntento = new Date().toISOString();
    try {
        const data = await pedirSiesa(`${SIESA_BASE}/razones-sociales`);
        const razones = (Array.isArray(data) ? data : []).filter(Boolean);
        if (!razones.length) throw new Error('SIESA devolvio una lista vacia');

        razonesCache.set('razones-sociales', razones);
        try {
            await guardarClientes(razones);
        } catch (e) {
            console.error('[siesa] No se pudo guardar la copia de clientes:', e.message);
        }

        estadoSiesa.ok = true;
        estadoSiesa.error = null;
        estadoSiesa.total = razones.length;
        return razones;
    } catch (error) {
        estadoSiesa.ok = false;
        estadoSiesa.error = error.message;
        throw error;
    }
}

// Al arrancar se consulta una vez, sin bloquear: asi la primera persona que
// abra el formulario no paga los ~16 segundos de la consulta en frio.
setTimeout(() => {
    traerYGuardarClientes()
        .then(l => console.log(`[siesa] Listado de clientes precargado: ${l.length}`))
        .catch(e => console.error('[siesa] Precarga fallida:', e.message));
}, 5000);

// Diagnostico: de donde sale la lista y que paso en el ultimo intento
router.get('/diagnostico', async (req, res) => {
    let guardados = null;
    try { guardados = (await leerClientesGuardados()).length; } catch { /* sin base */ }
    res.json({
        urlConsultada: `${SIESA_BASE}/razones-sociales`,
        siesa: estadoSiesa,
        clientesGuardados: guardados,
        cacheEnMemoria: razonesCache.get('razones-sociales')?.length ?? null,
    });
});

// Proxy: razones sociales (cached 10 min)
router.get('/razones-sociales', async (req, res) => {
    const refrescar = req.query.refrescar === '1';

    // 1. Cache en memoria, salvo que se pida refrescar
    if (!refrescar) {
        const cached = razonesCache.get('razones-sociales');
        if (cached?.length) {
            res.set('X-Clientes-Origen', 'siesa-cache');
            return res.json(cached);
        }
    }

    // 2. SIESA
    try {
        const razones = await traerYGuardarClientes();
        res.set('X-Clientes-Origen', 'siesa');
        return res.json(razones);
    } catch (error) {
        console.error('Error fetching razones sociales:', error.message);
    }

    // 3. Copia guardada del ultimo listado completo. Es la que importa: aunque
    //    SIESA no responda, se sigue ofreciendo el listado entero.
    try {
        const guardados = await leerClientesGuardados();
        if (guardados.length) {
            razonesCache.set('razones-sociales', guardados);
            res.set('X-Clientes-Origen', 'siesa-guardado');
            res.set('X-Siesa-Error', soloAscii(estadoSiesa.error));
            return res.json(guardados);
        }
    } catch (e) {
        console.error('No se pudo leer la copia de clientes:', e.message);
    }

    // 4. Ultimo recurso: clientes que ya tienen PQRS en el portal
    try {
        const pool = await connectDB();
        const historicos = await pool.request().query(`
            SELECT DISTINCT Cliente_Nombre
            FROM PQRS_Tickets
            WHERE Cliente_Nombre IS NOT NULL AND LTRIM(RTRIM(Cliente_Nombre)) <> ''
            ORDER BY Cliente_Nombre
        `);
        const lista = historicos.recordset.map(r => r.Cliente_Nombre);
        if (lista.length) {
            res.set('X-Clientes-Origen', 'historial-portal');
            res.set('X-Siesa-Error', soloAscii(estadoSiesa.error));
            res.set('X-Siesa-Url', soloAscii(`${SIESA_BASE}/razones-sociales`));
            return res.json(lista);
        }
    } catch (e) {
        console.error('Tampoco se pudo leer el historial de clientes:', e.message);
    }

    res.status(502).json({
        message: 'Error al consultar razones sociales desde SIESA',
        detail: estadoSiesa.error || 'sin detalle',
    });
});

// Proxy: facturas por razon social (cached 5 min per client)
router.get('/facturas', async (req, res) => {
    try {
        const { razon_social } = req.query;
        if (!razon_social) {
            return res.status(400).json({ message: 'El parámetro razon_social es obligatorio' });
        }

        const cacheKey = `facturas::${razon_social}`;
        const cached = facturasCache.get(cacheKey);
        if (cached) return res.json(cached);

        const url = `${SIESA_BASE}?razon_social=${encodeURIComponent(razon_social)}`;
        const data = await pedirSiesa(url);

        const filas = Array.isArray(data?.Datos) ? data.Datos : (Array.isArray(data) ? data : []);
        const resultado = { Datos: facturasUnicas(filas), total: 0 };
        resultado.total = resultado.Datos.length;

        facturasCache.set(cacheKey, resultado);
        res.json(resultado);
    } catch (error) {
        console.error('Error fetching facturas:', error.message);
        res.status(502).json({
            message: 'Error al consultar facturas desde SIESA',
            detail: error.message,
        });
    }
});

// OPs recientes (últimas 20 buscadas)
router.get('/ops/recientes', (req, res) => {
    res.json(recentOpsStore);
});

// Proxy: OPS por número de docto (cached 5 min)
router.get('/ops', async (req, res) => {
    try {
        const { op } = req.query;
        if (!op) return res.status(400).json({ message: 'El parámetro op es obligatorio' });

        const cacheKey = `ops::${op}`;
        const cached = opsCache.get(cacheKey);
        if (cached) return res.json(cached);

        const data = await pedirSiesa(`${OPS_BASE}/ops?op=${encodeURIComponent(op)}`);
        opsCache.set(cacheKey, data);

        // Guardar en store de OPs recientes
        if (data?.Datos?.length) {
            const idx = recentOpsStore.findIndex(r => r.op === op);
            if (idx !== -1) recentOpsStore.splice(idx, 1);
            recentOpsStore.unshift({ op, data, timestamp: Date.now() });
            if (recentOpsStore.length > MAX_RECENT_OPS) recentOpsStore.pop();
        }

        res.json(data);
    } catch (error) {
        console.error('Error fetching OPS:', error.message);
        res.status(502).json({
            message: 'Error al consultar OPS',
            detail: error.message,
        });
    }
});

export default router;
