import { Router } from 'express';
import { verifyToken, requireRole, requireModule } from '../middleware/auth.js';
import {
    getInvestigacionByTicket, saveInvestigacion,
    finalizarInvestigacion, reabrirInvestigacion
} from '../controllers/investigacionController.js';

const router = Router();
router.use(verifyToken);

// Ver la investigacion (y su PDF) lo puede hacer cualquiera que vea el ticket
router.get('/ticket/:ticketId', requireRole([1, 2, 3, 4, 5]), getInvestigacionByTicket);

// Diligenciarla queda restringido a Admin y a quien tenga el modulo 'investigacion'
router.put('/ticket/:ticketId', requireModule('investigacion'), saveInvestigacion);
router.post('/ticket/:ticketId/finalizar', requireModule('investigacion'), finalizarInvestigacion);
router.post('/ticket/:ticketId/reabrir', requireModule('investigacion'), reabrirInvestigacion);

export default router;
