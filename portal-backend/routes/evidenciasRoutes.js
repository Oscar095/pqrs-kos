import express from 'express';
import multer from 'multer';
import { verifyToken, requireRole } from '../middleware/auth.js';
import {
    getEvidencias, getEvidenciaById, createEvidencia,
    updateEvidencia, deleteEvidencia, getAdjuntoUrl, getAdjuntoRaw
} from '../controllers/evidenciasController.js';

const router = express.Router();

// Multer: imágenes y videos, max 10 archivos. El límite es por archivo y es
// holgado porque un video pesa mucho más que una foto.
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 100 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowed = [
            'image/jpeg', 'image/png', 'image/gif', 'image/webp',
            'video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'video/x-msvideo', 'video/3gpp',
        ];
        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Solo se permiten imágenes (JPEG, PNG, GIF, WebP) y videos (MP4, MOV, WebM, AVI, MKV)'));
        }
    }
});

router.use(verifyToken);

// Adjunto URL (antes de /:id para evitar conflicto)
router.get('/adjuntos/:id/url', getAdjuntoUrl);
router.get('/adjuntos/:id/raw', getAdjuntoRaw);

// CRUD
router.get('/', getEvidencias);
router.get('/:id', getEvidenciaById);
router.post('/', requireRole([1, 3, 5]), upload.array('fotos', 10), createEvidencia);
router.put('/:id', requireRole([1, 3]), updateEvidencia);
router.delete('/:id', requireRole([1]), deleteEvidencia);

export default router;
