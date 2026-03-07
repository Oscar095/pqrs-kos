import express from 'express';
import { createPqrs, getPqrsList, getPqrsById, updatePqrsStatus, addComment } from '../controllers/pqrsController.js';
import { verifyToken, requireRole } from '../middleware/auth.js';

const router = express.Router();

// All PQRS routes require authentication
router.use(verifyToken);

// Create PQRS (Everyone except rule 4-Consulta can create in some shape, UI handles specific forms)
// For strict RBAC, you could pass requireRole([1, 2, 3, 5]) 
router.post('/', requireRole([1, 2, 3, 5]), createPqrs);

// Get list (Everyone can view but controller filters based on role)
router.get('/', getPqrsList);

// Get Details & History
router.get('/:id', getPqrsById);

// Update Status (Admin, Gestor Externo, Gestor Interno)
router.put('/:id/status', requireRole([1, 2, 3]), updatePqrsStatus);

// Add Comment (Everyone except Consulta)
router.post('/:id/comment', requireRole([1, 2, 3, 5]), addComment);

export default router;
