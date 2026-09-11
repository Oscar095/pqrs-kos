import { sql, connectDB } from '../config/db.js';
import bcrypt from 'bcryptjs';

// Lista de modulos disponibles en el sistema
export const AVAILABLE_MODULES = ['dashboard', 'pqrs_externas', 'pqrs_internas', 'usuarios', 'configuracion', 'analisis', 'motivos', 'aprobaciones', 'evidencias', 'investigacion', 'eliminar_historial', 'editar_pqrs', 'eliminar_pqrs', 'base_capa', 'bd_reclamos'];

export const getUsers = async (req, res) => {
    try {
        const pool = await connectDB();
        const result = await pool.request().query(`
      SELECT u.Id, u.Name, u.Email, u.RoleId, r.Name as RoleName, u.Modules, u.IsActive, u.CreatedAt
      FROM PQRS_Users u
      INNER JOIN PQRS_Roles r ON u.RoleId = r.Id
      ORDER BY u.CreatedAt DESC
    `);
        res.json(result.recordset);
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ message: 'Error al obtener usuarios' });
    }
};

export const getRoles = async (req, res) => {
    try {
        const pool = await connectDB();
        const result = await pool.request().query('SELECT Id, Name, Description FROM PQRS_Roles ORDER BY Id');
        res.json(result.recordset);
    } catch (error) {
        res.status(500).json({ message: 'Error al obtener roles' });
    }
};

export const createUser = async (req, res) => {
    const { name, email, password, roleId, modules } = req.body;

    if (!name || !email || !password || !roleId) {
        return res.status(400).json({ message: 'Nombre, email, contraseña y rol son obligatorios' });
    }

    try {
        const pool = await connectDB();

        const existing = await pool.request()
            .input('Email', sql.NVARCHAR, email)
            .query('SELECT Id FROM PQRS_Users WHERE Email = @Email');

        if (existing.recordset.length > 0) {
            return res.status(400).json({ message: 'El email ya esta registrado' });
        }

        const salt = await bcrypt.genSalt(10);
        const hash = await bcrypt.hash(password, salt);

        // Admin gets all modules by default
        const modulesStr = roleId === 1
            ? AVAILABLE_MODULES.join(',')
            : (Array.isArray(modules) ? modules.join(',') : (modules || ''));

        await pool.request()
            .input('Name', sql.NVARCHAR, name)
            .input('Email', sql.NVARCHAR, email)
            .input('PasswordHash', sql.NVARCHAR, hash)
            .input('RoleId', sql.INT, roleId)
            .input('Modules', sql.NVARCHAR, modulesStr)
            .query(`
        INSERT INTO PQRS_Users (Name, Email, PasswordHash, RoleId, Modules)
        VALUES (@Name, @Email, @PasswordHash, @RoleId, @Modules)
      `);

        res.status(201).json({ message: 'Usuario creado exitosamente' });
    } catch (error) {
        console.error('Error creating user:', error);
        res.status(500).json({ message: 'Error al crear usuario' });
    }
};

export const updateUser = async (req, res) => {
    const { id } = req.params;
    const { name, email, roleId, modules, isActive, password } = req.body;

    try {
        const pool = await connectDB();

        const existing = await pool.request()
            .input('Id', sql.INT, id)
            .query('SELECT Id, RoleId FROM PQRS_Users WHERE Id = @Id');

        if (existing.recordset.length === 0) {
            return res.status(404).json({ message: 'Usuario no encontrado' });
        }

        const effectiveRoleId = roleId ?? existing.recordset[0].RoleId;
        const modulesStr = effectiveRoleId === 1
            ? AVAILABLE_MODULES.join(',')
            : (Array.isArray(modules) ? modules.join(',') : (modules || ''));

        let updateQuery = `
      UPDATE PQRS_Users
      SET Name = @Name, Email = @Email, RoleId = @RoleId, Modules = @Modules, IsActive = @IsActive
      WHERE Id = @Id
    `;

        const request = pool.request()
            .input('Id', sql.INT, id)
            .input('Name', sql.NVARCHAR, name)
            .input('Email', sql.NVARCHAR, email)
            .input('RoleId', sql.INT, effectiveRoleId)
            .input('Modules', sql.NVARCHAR, modulesStr)
            .input('IsActive', sql.BIT, isActive !== undefined ? isActive : 1);

        if (password) {
            const salt = await bcrypt.genSalt(10);
            const hash = await bcrypt.hash(password, salt);
            updateQuery = `
        UPDATE PQRS_Users
        SET Name = @Name, Email = @Email, RoleId = @RoleId, Modules = @Modules, IsActive = @IsActive, PasswordHash = @PasswordHash
        WHERE Id = @Id
      `;
            request.input('PasswordHash', sql.NVARCHAR, hash);
        }

        await request.query(updateQuery);
        res.json({ message: 'Usuario actualizado correctamente' });
    } catch (error) {
        console.error('Error updating user:', error);
        res.status(500).json({ message: 'Error al actualizar usuario' });
    }
};

export const toggleUserActive = async (req, res) => {
    const { id } = req.params;
    try {
        const pool = await connectDB();
        const existing = await pool.request()
            .input('Id', sql.INT, id)
            .query('SELECT IsActive FROM PQRS_Users WHERE Id = @Id');

        if (existing.recordset.length === 0) {
            return res.status(404).json({ message: 'Usuario no encontrado' });
        }

        // Prevent deactivating own account
        if (parseInt(id) === req.user.userId) {
            return res.status(400).json({ message: 'No puedes desactivar tu propia cuenta' });
        }

        const newStatus = existing.recordset[0].IsActive ? 0 : 1;
        await pool.request()
            .input('Id', sql.INT, id)
            .input('IsActive', sql.BIT, newStatus)
            .query('UPDATE PQRS_Users SET IsActive = @IsActive WHERE Id = @Id');

        res.json({ message: newStatus ? 'Usuario activado' : 'Usuario desactivado' });
    } catch (error) {
        console.error('Error toggling user:', error);
        res.status(500).json({ message: 'Error al cambiar estado del usuario' });
    }
};
