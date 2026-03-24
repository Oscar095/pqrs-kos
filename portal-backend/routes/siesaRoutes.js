import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { CacheStore } from '../utils/cache.js';
import { fetchAllPages } from '../utils/siesaClient.js';

const router = express.Router();

const URL_PQRS = process.env.URL_PQRS;
const URL_OPS = process.env.URL_OPS;

// Cache: dataset completo de PQRS y OPS (evita re-fetchear todas las paginas)
const pqrsDataCache = new CacheStore(10 * 60 * 1000); // 10 min
const opsDataCache  = new CacheStore(5 * 60 * 1000);  // 5 min

// Store de OPs recientes (últimas 20 buscadas exitosamente)
const recentOpsStore = [];
const MAX_RECENT_OPS = 20;

router.use(verifyToken);

// Helper: obtener dataset PQRS completo (cacheado)
async function getPqrsData() {
    const cached = pqrsDataCache.get('pqrs-full');
    if (cached) return cached;

    const datos = await fetchAllPages(URL_PQRS);
    pqrsDataCache.set('pqrs-full', datos);
    return datos;
}

// Helper: obtener dataset OPS completo (cacheado)
async function getOpsData() {
    const cached = opsDataCache.get('ops-full');
    if (cached) return cached;

    const datos = await fetchAllPages(URL_OPS);
    opsDataCache.set('ops-full', datos);
    return datos;
}

// Razones sociales: valores únicos de f200_razon_social
router.get('/razones-sociales', async (req, res) => {
    try {
        const datos = await getPqrsData();
        const unique = [...new Set(
            datos.map(d => d.f200_razon_social).filter(Boolean)
        )];
        res.json(unique);
    } catch (error) {
        console.error('Error fetching razones sociales:', error);
        res.status(502).json({ message: 'Error al consultar razones sociales desde SIESA' });
    }
});

// Facturas filtradas por razon social (coincidencia parcial, case-insensitive)
router.get('/facturas', async (req, res) => {
    try {
        const { razon_social } = req.query;
        if (!razon_social) {
            return res.status(400).json({ message: 'El parámetro razon_social es obligatorio' });
        }

        const datos = await getPqrsData();
        const lower = razon_social.toLowerCase();
        const filtrado = datos.filter(d =>
            d.f200_razon_social && d.f200_razon_social.toLowerCase().includes(lower)
        );

        res.json({ Datos: filtrado, total: filtrado.length });
    } catch (error) {
        console.error('Error fetching facturas:', error);
        res.status(502).json({ message: 'Error al consultar facturas desde SIESA' });
    }
});

// OPs recientes (últimas 20 buscadas)
router.get('/ops/recientes', (req, res) => {
    res.json(recentOpsStore);
});

// OPS filtradas por campo docto (coincidencia parcial, case-insensitive)
router.get('/ops', async (req, res) => {
    try {
        const { op } = req.query;
        if (!op) return res.status(400).json({ message: 'El parámetro op es obligatorio' });

        const datos = await getOpsData();
        const lower = op.toLowerCase();
        const filtrado = datos.filter(d =>
            d.docto && d.docto.toLowerCase().includes(lower)
        );

        const result = { Datos: filtrado, total: filtrado.length };

        // Guardar en store de OPs recientes
        if (filtrado.length) {
            const idx = recentOpsStore.findIndex(r => r.op === op);
            if (idx !== -1) recentOpsStore.splice(idx, 1);
            recentOpsStore.unshift({ op, data: result, timestamp: Date.now() });
            if (recentOpsStore.length > MAX_RECENT_OPS) recentOpsStore.pop();
        }

        res.json(result);
    } catch (error) {
        console.error('Error fetching OPS:', error);
        res.status(502).json({ message: 'Error al consultar OPS' });
    }
});

export default router;
