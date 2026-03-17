import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import dotenv from 'dotenv';
dotenv.config();

const router = express.Router();
const SIESA_API_URL = process.env.SIESA_API_URL || 'http://localhost:8000';

router.use(verifyToken);

// Proxy: obtener razones sociales únicas
router.get('/razones-sociales', async (req, res) => {
    try {
        const response = await fetch(`${SIESA_API_URL}/facturas-pqrs/razones-sociales`);
        if (!response.ok) {
            return res.status(response.status).json({ message: 'Error al consultar razones sociales' });
        }
        const data = await response.json();
        res.json(data);
    } catch (error) {
        console.error('Error fetching razones sociales:', error);
        res.status(502).json({ message: 'No se pudo conectar con la API de SIESA' });
    }
});

// Proxy: obtener facturas filtradas por razón social
router.get('/', async (req, res) => {
    try {
        const { razon_social } = req.query;
        if (!razon_social) {
            return res.status(400).json({ message: 'El parámetro razon_social es obligatorio' });
        }
        const url = `${SIESA_API_URL}/facturas-pqrs?razon_social=${encodeURIComponent(razon_social)}`;
        const response = await fetch(url);
        if (!response.ok) {
            return res.status(response.status).json({ message: 'Error al consultar facturas' });
        }
        const data = await response.json();
        res.json(data);
    } catch (error) {
        console.error('Error fetching facturas:', error);
        res.status(502).json({ message: 'No se pudo conectar con la API de SIESA' });
    }
});

export default router;
