import express from 'express';
import { verifyToken, requireModule } from '../middleware/auth.js';
import { getBdReclamos } from '../controllers/bdReclamosController.js';

const router = express.Router();

router.use(verifyToken);

// Solo lectura: la informacion se captura en la PQRS y en su investigacion.
router.get('/', requireModule('bd_reclamos'), getBdReclamos);

export default router;
