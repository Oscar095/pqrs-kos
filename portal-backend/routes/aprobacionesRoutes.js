import express from 'express';
import multer from 'multer';
import { verifyToken, requireRole } from '../middleware/auth.js';
import {
    getAprobaciones, getAprobacionById, createAprobacion,
    updateAprobacion, deleteAprobacion, getAdjuntoUrl, getAdjuntoRaw
} from '../controllers/aprobacionesController.js';

const router = express.Router();

// Multer: solo imágenes, max 10 archivos
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 20 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Solo se permiten imágenes (JPEG, PNG, GIF, WebP)'));
        }
    }
});

router.use(verifyToken);

// Adjunto URL (antes de /:id para evitar conflicto)
router.get('/adjuntos/:id/url', getAdjuntoUrl);
router.get('/adjuntos/:id/raw', getAdjuntoRaw);

// CRUD
router.get('/', getAprobaciones);
router.get('/:id', getAprobacionById);
router.post('/', requireRole([1, 3, 5]), upload.array('fotos', 10), createAprobacion);
router.put('/:id', requireRole([1, 3]), upload.array('fotos', 10), updateAprobacion);
router.delete('/:id', requireRole([1]), deleteAprobacion);

export default router;
