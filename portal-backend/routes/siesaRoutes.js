import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { CacheStore } from '../utils/cache.js';

const router = express.Router();
const SIESA_BASE = 'https://apisiesa.azurewebsites.net/facturas-pqrs';
const OPS_BASE = process.env.SIESA_API_URL || 'http://localhost:8000';

// Cache instances
const razonesCache  = new CacheStore(10 * 60 * 1000); // 10 min
const facturasCache = new CacheStore(5 * 60 * 1000);  // 5 min
const opsCache      = new CacheStore(5 * 60 * 1000);  // 5 min

// Store de OPs recientes (últimas 20 buscadas exitosamente)
const recentOpsStore = [];
const MAX_RECENT_OPS = 20;

router.use(verifyToken);

// Proxy: razones sociales (cached 10 min)
router.get('/razones-sociales', async (req, res) => {
    try {
        const cached = razonesCache.get('razones-sociales');
        if (cached) return res.json(cached);

        const response = await fetch(`${SIESA_BASE}/razones-sociales`);
        if (!response.ok) throw new Error(`SIESA API error: ${response.status}`);
        const data = await response.json();
        razonesCache.set('razones-sociales', data);
        res.json(data);
    } catch (error) {
        console.error('Error fetching razones sociales:', error);
        res.status(502).json({ message: 'Error al consultar razones sociales desde SIESA' });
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
        const response = await fetch(url);
        if (!response.ok) throw new Error(`SIESA API error: ${response.status}`);
        const data = await response.json();
        facturasCache.set(cacheKey, data);
        res.json(data);
    } catch (error) {
        console.error('Error fetching facturas:', error);
        res.status(502).json({ message: 'Error al consultar facturas desde SIESA' });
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

        const url = `${OPS_BASE}/ops?op=${encodeURIComponent(op)}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`OPS API error: ${response.status}`);
        const data = await response.json();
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
        console.error('Error fetching OPS:', error);
        res.status(502).json({ message: 'Error al consultar OPS' });
    }
});

export default router;
