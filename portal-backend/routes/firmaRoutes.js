import { Router } from 'express';
import { verifyToken } from '../middleware/auth.js';
import { getMiFirma, guardarMiFirma, eliminarMiFirma } from '../controllers/firmaController.js';

const router = Router();
router.use(verifyToken);

// Sin parametro de usuario a proposito: cada quien solo alcanza su propia firma.
router.get('/', getMiFirma);
router.put('/', guardarMiFirma);
router.delete('/', eliminarMiFirma);

export default router;
