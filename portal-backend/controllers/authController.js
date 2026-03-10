import { sql, connectDB } from '../config/db.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
dotenv.config();

export const login = async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        return res.status(400).json({ message: 'Email y contraseña son requeridos' });
    }

    try {
        const pool = await connectDB();
        const result = await pool.request()
            .input('Email', sql.NVARCHAR, email)
            .query(`
        SELECT u.Id, u.Name, u.Email, u.PasswordHash, u.RoleId, r.Name as RoleName, u.IsActive, u.Modules
        FROM PQRS_Users u
        INNER JOIN PQRS_Roles r ON u.RoleId = r.Id
        WHERE u.Email = @Email
      `);

        const user = result.recordset[0];

        if (!user) {
            return res.status(404).json({ message: 'Usuario no encontrado' });
        }

        if (!user.IsActive) {
            return res.status(403).json({ message: 'La cuenta está desactivada' });
        }

        const isValid = await bcrypt.compare(password, user.PasswordHash);
        if (!isValid) {
            return res.status(401).json({ message: 'Credenciales inválidas' });
        }

        // Admin siempre tiene todos los modulos
        const ALL_MODULES = ['dashboard', 'pqrs_externas', 'pqrs_internas', 'usuarios', 'configuracion', 'analisis', 'motivos'];
        const modules = user.RoleId === 1
            ? ALL_MODULES
            : (user.Modules ? user.Modules.split(',').map(m => m.trim()).filter(Boolean) : []);

        // Generate token
        const token = jwt.sign(
            { userId: user.Id, roleId: user.RoleId, email: user.Email, roleName: user.RoleName, name: user.Name, modules },
            process.env.JWT_SECRET,
            { expiresIn: '12h' }
        );

        res.json({
            token,
            user: { id: user.Id, name: user.Name, email: user.Email, roleId: user.RoleId, roleName: user.RoleName, modules }
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
};

export const registerAdmin = async (req, res) => {
    // Solo util para crear el primer admin si no existe. 
    // En producción real, esto debería estar protegido.
    const { name, email, password } = req.body;

    try {
        const pool = await connectDB();

        // Check if admin exists
        const checkUser = await pool.request()
            .input('Email', sql.NVARCHAR, email)
            .query('SELECT Id FROM PQRS_Users WHERE Email = @Email');

        if (checkUser.recordset.length > 0) {
            return res.status(400).json({ message: 'El usuario ya existe' });
        }

        const salt = await bcrypt.genSalt(10);
        const hash = await bcrypt.hash(password, salt);

        await pool.request()
            .input('Name', sql.NVARCHAR, name)
            .input('Email', sql.NVARCHAR, email)
            .input('PasswordHash', sql.NVARCHAR, hash)
            .input('RoleId', sql.INT, 1) // 1 = Admin
            .query(`
        INSERT INTO PQRS_Users (Name, Email, PasswordHash, RoleId) 
        VALUES (@Name, @Email, @PasswordHash, @RoleId)
      `);

        res.status(201).json({ message: 'Admin registrado exitosamente' });
    } catch (error) {
        console.error('Register error:', error);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
};
