import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
dotenv.config();

export const verifyToken = (req, res, next) => {
    const token = req.headers['authorization']?.split(' ')[1]; // Bearer <token>

    if (!token) {
        return res.status(403).json({ message: 'Token requerido para autenticación.' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;
    } catch (err) {
        return res.status(401).json({ message: 'Token inválido o expirado.' });
    }
    return next();
};

export const requireRole = (allowedRoles) => {
    return (req, res, next) => {
        // allowedRoles is an array of IDs: [1, 2, 3] etc.
        if (!req.user || !allowedRoles.includes(req.user.roleId)) {
            return res.status(403).json({ message: 'No tienes permisos para realizar esta acción.' });
        }
        next();
    };
};

// Permite el acceso a Admin (rol 1) o a quien tenga concedido el modulo indicado.
// Los modulos viajan en el token como lista separada por comas.
export const requireModule = (moduleKey) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(403).json({ message: 'No tienes permisos para realizar esta acción.' });
        }
        if (req.user.roleId === 1) return next();

        const modules = typeof req.user.modules === 'string'
            ? req.user.modules.split(',').map(m => m.trim())
            : (req.user.modules || []);

        if (modules.includes(moduleKey)) return next();
        return res.status(403).json({ message: 'No tienes permisos para realizar esta acción.' });
    };
};
