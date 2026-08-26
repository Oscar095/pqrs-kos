import express from 'express';
import { login, registerAdmin, me } from '../controllers/authController.js';
import { verifyToken } from '../middleware/auth.js';

const router = express.Router();

router.post('/login', login);

// Refresca permisos y token en cada carga de la aplicacion
router.get('/me', verifyToken, me);
// Ruta oculta o protegida para registrar al primer admin (en un sistema real iría protegida por token temporal o shell config)
router.post('/setup-admin', registerAdmin);

export default router;
