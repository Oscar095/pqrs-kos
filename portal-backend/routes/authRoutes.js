import express from 'express';
import { login, registerAdmin } from '../controllers/authController.js';

const router = express.Router();

router.post('/login', login);
// Ruta oculta o protegida para registrar al primer admin (en un sistema real iría protegida por token temporal o shell config)
router.post('/setup-admin', registerAdmin);

export default router;
