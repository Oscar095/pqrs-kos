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
        const url = `${SIESA_BASE}/facturas-pqrs?razon_social=${encodeURIComponent(razon_social)}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`SIESA API error: ${response.status}`);
        const data = await response.json();
        res.json(data);
    } catch (error) {
        console.error('Error fetching facturas:', error);
        res.status(502).json({ message: 'Error al consultar facturas desde SIESA' });
    }
});

export default router;
