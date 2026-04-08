import { Router } from 'express';
import { verifyToken, requireRole } from '../middleware/auth.js';
import {
    getPlanes, getPlanesByTicket, getPlanById,
    createPlan, updatePlan, deletePlan
} from '../controllers/planesAccionController.js';

const router = Router();
router.use(verifyToken);

router.get('/', requireRole([1, 2, 3, 4]), getPlanes);
router.get('/ticket/:ticketId', requireRole([1, 2, 3, 4, 5]), getPlanesByTicket);
router.get('/:id', requireRole([1, 2, 3, 4]), getPlanById);
router.post('/', requireRole([1, 2, 3]), createPlan);
router.put('/:id', requireRole([1, 2, 3]), updatePlan);
router.delete('/:id', requireRole([1]), deletePlan);

export default router;
