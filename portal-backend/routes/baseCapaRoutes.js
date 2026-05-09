import express from 'express';
import multer from 'multer';
import { verifyToken } from '../middleware/auth.js';
import {
    getBaseCapa, getBaseCapaById, createBaseCapa, updateBaseCapa, deleteBaseCapa,
    getAdjuntoUrl, deleteAdjunto, uploadAdjuntos,
    getSeguimientos, createSeguimiento
} from '../controllers/baseCapaController.js';

const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 30 * 1024 * 1024 }
});

router.use(verifyToken);

// Adjuntos — rutas específicas antes de /:id para evitar conflictos
router.get('/adjuntos/:adjuntoId/url', getAdjuntoUrl);
router.delete('/adjuntos/:adjuntoId', deleteAdjunto);

// CRUD principal
router.get('/', getBaseCapa);
router.get('/:id', getBaseCapaById);
router.post('/', upload.array('adjuntos', 10), createBaseCapa);
router.put('/:id', updateBaseCapa);
router.delete('/:id', deleteBaseCapa);

// Adjuntos adicionales a un registro existente
router.post('/:id/adjuntos', upload.array('adjuntos', 10), uploadAdjuntos);

// Seguimientos
router.get('/:id/seguimientos', getSeguimientos);
router.post('/:id/seguimientos', createSeguimiento);

export default router;
