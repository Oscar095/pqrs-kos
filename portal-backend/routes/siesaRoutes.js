import express from 'express';
import { verifyToken } from '../middleware/auth.js';

const router = express.Router();
const SIESA_BASE = 'https://apisiesa.azurewebsites.net/facturas-pqrs';

router.use(verifyToken);

// Proxy: razones sociales
router.get('/razones-sociales', async (req, res) => {
    try {
        const response = await fetch(`${SIESA_BASE}/razones-sociales`);
        if (!response.ok) throw new Error(`SIESA API error: ${response.status}`);
        const data = await response.json();
        res.json(data);
    } catch (error) {
        console.error('Error fetching razones sociales:', error);
        res.status(502).json({ message: 'Error al consultar razones sociales desde SIESA' });
    }
});

// Proxy: facturas por razon social
router.get('/facturas', async (req, res) => {
    try {
        const { razon_social } = req.query;
        if (!razon_social) {
            return res.status(400).json({ message: 'El parámetro razon_social es obligatorio' });
        }
        const url = `${SIESA_BASE}?razon_social=${encodeURIComponent(razon_social)}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`SIESA API error: ${response.status}`);
        const data = await response.json();
        res.json(data);
    } catch (error) {
        console.error('Error fetching facturas:', error);
        res.status(502).json({ message: 'Error al consultar facturas desde SIESA' });
    }
});

// Proxy: OPS por número de docto
const OPS_BASE = process.env.SIESA_API_URL || 'http://localhost:8000';

router.get('/ops', async (req, res) => {
    try {
        const { op } = req.query;
        if (!op) return res.status(400).json({ message: 'El parámetro op es obligatorio' });
        const url = `${OPS_BASE}/ops?op=${encodeURIComponent(op)}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`OPS API error: ${response.status}`);
        const data = await response.json();
        res.json(data);
    } catch (error) {
        console.error('Error fetching OPS:', error);
        res.status(502).json({ message: 'Error al consultar OPS' });
    }
});

export default router;
