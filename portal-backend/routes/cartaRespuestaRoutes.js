import { Router } from 'express';
import { verifyToken, requireRole, requireModule } from '../middleware/auth.js';
import { getCartaByTicket, saveCarta } from '../controllers/cartaRespuestaController.js';

const router = Router();
router.use(verifyToken);

router.get('/ticket/:ticketId', requireRole([1, 2, 3, 4, 5]), getCartaByTicket);
router.put('/ticket/:ticketId', requireModule('investigacion'), saveCarta);

export default router;
