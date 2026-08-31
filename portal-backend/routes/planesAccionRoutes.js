import { Router } from 'express';
import multer from 'multer';
import { verifyToken, requireRole } from '../middleware/auth.js';
import {
    getPlanes, getPlanesByTicket, getPlanById,
    createPlan, updatePlan, deletePlan,
    subirAdjuntos, getAdjuntoUrl, eliminarAdjunto
} from '../controllers/planesAccionController.js';

const router = Router();
router.use(verifyToken);

// Evidencias del seguimiento: imagenes y documentos de respaldo
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 20 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const permitidos = [
            'image/jpeg', 'image/png', 'image/gif', 'image/webp',
            'application/pdf', 'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'text/plain',
        ];
        const ok = permitidos.includes(file.mimetype);
        cb(ok ? null : new Error('Tipo de archivo no permitido'), ok);
    },
});

router.get('/', requireRole([1, 2, 3, 4]), getPlanes);
router.get('/ticket/:ticketId', requireRole([1, 2, 3, 4, 5]), getPlanesByTicket);
router.get('/:id', requireRole([1, 2, 3, 4]), getPlanById);
router.post('/', requireRole([1, 2, 3]), createPlan);
router.put('/:id', requireRole([1, 2, 3]), updatePlan);
router.delete('/:id', requireRole([1]), deletePlan);

router.post('/:id/adjuntos', requireRole([1, 2, 3]), upload.array('archivos', 10), subirAdjuntos);
router.get('/adjuntos/:adjuntoId/url', requireRole([1, 2, 3, 4, 5]), getAdjuntoUrl);
router.delete('/adjuntos/:adjuntoId', requireRole([1, 2, 3]), eliminarAdjunto);

export default router;
