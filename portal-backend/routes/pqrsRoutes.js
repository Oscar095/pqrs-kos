import express from 'express';
import multer from 'multer';
import { createPqrs, getPqrsList, getPqrsById, updatePqrsStatus, updateMotivoDetalle, updateTipoSolicitud, addComment, getAttachmentUrl, getAttachmentUrls, getAttachmentRaw, deleteHistoryRecord, updateHistoryComment, deleteAttachment, updatePqrsInfo, deletePqrs } from '../controllers/pqrsController.js';
import { verifyToken, requireRole } from '../middleware/auth.js';

const router = express.Router();

// Multer con memory storage - archivos se suben directamente a Azure Blob
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB max por archivo
    fileFilter: (req, file, cb) => {
        const allowed = [
            'image/jpeg', 'image/png', 'image/gif', 'image/webp',
            'application/pdf', 'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'text/plain'
        ];
        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Tipo de archivo no permitido'));
        }
    }
});

router.use(verifyToken);

// Attachment URLs (antes de /:id para evitar conflicto de rutas)
router.get('/attachments/:id/url', getAttachmentUrl);
router.post('/attachments/batch-urls', getAttachmentUrls);
router.get('/attachments/:id/raw', getAttachmentRaw);
router.delete('/history/:historyId', deleteHistoryRecord);
// Editar un comentario propio (el controlador valida autor y ventana de 1 hora)
router.put('/history/:historyId', updateHistoryComment);
router.delete('/attachments/:attachmentId', deleteAttachment);

// Create PQRS con adjuntos opcionales
router.post('/', requireRole([1, 2, 3, 5]), upload.array('attachments', 10), createPqrs);

router.get('/', getPqrsList);
router.get('/:id', getPqrsById);
router.delete('/:id', deletePqrs);
router.put('/:id/status', requireRole([1, 2, 3]), updatePqrsStatus);
router.put('/:id/motivo', requireRole([1, 2, 3]), updateMotivoDetalle);
router.put('/:id/tipo-solicitud', requireRole([1]), updateTipoSolicitud);
router.put('/:id/info', updatePqrsInfo);
router.post('/:id/comment', requireRole([1, 2, 3, 5]), upload.array('attachments', 5), addComment);

export default router;
