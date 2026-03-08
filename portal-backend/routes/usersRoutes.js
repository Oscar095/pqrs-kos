import express from 'express';
import { getUsers, getRoles, createUser, updateUser, toggleUserActive } from '../controllers/usersController.js';
import { verifyToken, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(verifyToken);

// Solo Admin puede gestionar usuarios
router.get('/', requireRole([1]), getUsers);
router.get('/roles', requireRole([1]), getRoles);
router.post('/', requireRole([1]), createUser);
router.put('/:id', requireRole([1]), updateUser);
router.patch('/:id/toggle', requireRole([1]), toggleUserActive);

export default router;
