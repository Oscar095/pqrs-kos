import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { CacheStore } from '../utils/cache.js';
import { connectDB } from '../config/db.js';

const router = express.Router();
// Configurable para poder apuntar a la API en local mientras se prueba.
const OPS_BASE = process.env.SIESA_API_URL || 'https://apisiesa.azurewebsites.net';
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

// Proxy: razones sociales (cached 10 min)
router.get('/razones-sociales', async (req, res) => {
    try {
        // ?refrescar=1 salta la cache, para no esperar 10 minutos cuando se sabe
        // que SIESA acaba de cambiar.
        const refrescar = req.query.refrescar === '1';
        const cached = refrescar ? null : razonesCache.get('razones-sociales');
        if (cached) {
            res.set('X-Clientes-Origen', 'siesa-cache');
            return res.json(cached);
        }

        const data = await pedirSiesa(`${SIESA_BASE}/razones-sociales`);
        const razones = Array.isArray(data) ? data : [];

        // Una lista vacia casi siempre es un problema del origen, no un cliente
        // sin facturas: no la dejamos cacheada 10 minutos.
        if (razones.length) razonesCache.set('razones-sociales', razones);

        // Deja rastro del origen: sin esto, una lista de respaldo se ve igual
        // que la de SIESA y nadie nota que esta incompleta.
        res.set('X-Clientes-Origen', 'siesa');
        res.json(razones);
    } catch (error) {
        console.error('Error fetching razones sociales:', error.message);

        // Si SIESA no responde, el formulario de PQRS externas queda bloqueado
        // porque el cliente es obligatorio. Como red de seguridad se ofrecen los
        // clientes que ya tienen PQRS en el portal: es una lista mas corta, pero
        // permite seguir trabajando. La cabecera avisa que no viene de SIESA.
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
                return res.json(lista);
            }
        } catch (e) {
            console.error('Tampoco se pudo leer el historial de clientes:', e.message);
        }

        res.status(502).json({
            message: 'Error al consultar razones sociales desde SIESA',
            detail: error.message,
        });
    }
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
