import { sql, connectDB } from '../config/db.js';

// ── TIPOS DE SOLICITUD ────────────────────────────────────────────────────────

export const getTipos = async (req, res) => {
    try {
        const pool = await connectDB();
        const result = await pool.request().query(
            `SELECT Id, Nombre, Descripcion, IsActive FROM PQRS_TiposSolicitud WHERE IsActive=1 ORDER BY Nombre`
        );
        res.json(result.recordset);
    } catch (e) {
        console.error('getTipos error:', e);
        res.status(500).json({ message: 'Error al obtener tipos de solicitud' });
    }
};

export const createTipo = async (req, res) => {
    const { Nombre, Descripcion } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        const result = await pool.request()
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('Descripcion', sql.NVarChar, Descripcion?.trim() || null)
            .query(`INSERT INTO PQRS_TiposSolicitud (Nombre, Descripcion)
                    OUTPUT INSERTED.Id, INSERTED.Nombre, INSERTED.Descripcion, INSERTED.IsActive
                    VALUES (@Nombre, @Descripcion)`);
        res.status(201).json(result.recordset[0]);
    } catch (e) {
        console.error('createTipo error:', e);
        res.status(500).json({ message: 'Error al crear tipo de solicitud' });
    }
};

export const updateTipo = async (req, res) => {
    const { id } = req.params;
    const { Nombre, Descripcion, IsActive } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('Descripcion', sql.NVarChar, Descripcion?.trim() || null)
            .input('IsActive', sql.Bit, IsActive ?? 1)
            .query(`UPDATE PQRS_TiposSolicitud SET Nombre=@Nombre, Descripcion=@Descripcion, IsActive=@IsActive WHERE Id=@Id`);
        res.json({ message: 'Actualizado correctamente' });
    } catch (e) {
        res.status(500).json({ message: 'Error al actualizar tipo de solicitud' });
    }
};

export const deleteTipo = async (req, res) => {
    const { id } = req.params;
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .query(`DELETE FROM PQRS_TiposSolicitud WHERE Id=@Id`);
        res.json({ message: 'Eliminado correctamente' });
    } catch (e) {
        if (e.number === 547) return res.status(409).json({ message: 'No se puede eliminar porque tiene registros asociados' });
        res.status(500).json({ message: 'Error al eliminar tipo de solicitud' });
    }
};

// ── MOTIVOS MAESTROS ──────────────────────────────────────────────────────────

export const getMotivosMaestros = async (req, res) => {
    try {
        const pool = await connectDB();
        const result = await pool.request().query(`
            SELECT Id, Nombre, IsActive FROM PQRS_MotivosMaestros WHERE IsActive=1 ORDER BY Nombre
        `);
        res.json(result.recordset);
    } catch (e) {
        console.error('getMotivosMaestros error:', e);
        res.status(500).json({ message: 'Error al obtener motivos maestros' });
    }
};

export const createMotivoMaestro = async (req, res) => {
    const { Nombre } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        const result = await pool.request()
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .query(`INSERT INTO PQRS_MotivosMaestros (Nombre)
                    OUTPUT INSERTED.Id, INSERTED.Nombre, INSERTED.IsActive
                    VALUES (@Nombre)`);
        res.status(201).json(result.recordset[0]);
    } catch (e) {
        console.error('createMotivoMaestro error:', e);
        res.status(500).json({ message: 'Error al crear motivo maestro' });
    }
};

export const updateMotivoMaestro = async (req, res) => {
    const { id } = req.params;
    const { Nombre, IsActive } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('IsActive', sql.Bit, IsActive ?? 1)
            .query(`UPDATE PQRS_MotivosMaestros SET Nombre=@Nombre, IsActive=@IsActive WHERE Id=@Id`);
        res.json({ message: 'Actualizado correctamente' });
    } catch (e) {
        console.error('updateMotivoMaestro error:', e);
        res.status(500).json({ message: 'Error al actualizar motivo maestro' });
    }
};

export const deleteMotivoMaestro = async (req, res) => {
    const { id } = req.params;
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .query(`DELETE FROM PQRS_MotivosMaestros WHERE Id=@Id`);
        res.json({ message: 'Eliminado correctamente' });
    } catch (e) {
        if (e.number === 547) return res.status(409).json({ message: 'No se puede eliminar porque tiene motivos detalle asociados' });
        res.status(500).json({ message: 'Error al eliminar motivo maestro' });
    }
};

// ── MOTIVOS DETALLE ───────────────────────────────────────────────────────────

export const getMotivosDetalle = async (req, res) => {
    try {
        const pool = await connectDB();
        const result = await pool.request().query(`
            SELECT d.Id, d.Nombre, d.MotivoMaestroId, d.IsActive,
                   m.Nombre AS MaestroNombre
            FROM PQRS_MotivosDetalle d
            INNER JOIN PQRS_MotivosMaestros m ON d.MotivoMaestroId = m.Id
            WHERE d.IsActive=1
            ORDER BY m.Nombre, d.Nombre
        `);
        res.json(result.recordset);
    } catch (e) {
        res.status(500).json({ message: 'Error al obtener motivos detalle' });
    }
};

export const createMotivoDetalle = async (req, res) => {
    const { Nombre, MotivoMaestroId } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    if (!MotivoMaestroId) return res.status(400).json({ message: 'El motivo maestro es requerido' });
    try {
        const pool = await connectDB();
        const result = await pool.request()
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('MotivoMaestroId', sql.Int, MotivoMaestroId)
            .query(`INSERT INTO PQRS_MotivosDetalle (Nombre, MotivoMaestroId)
                    OUTPUT INSERTED.Id, INSERTED.Nombre, INSERTED.MotivoMaestroId, INSERTED.IsActive
                    VALUES (@Nombre, @MotivoMaestroId)`);
        res.status(201).json(result.recordset[0]);
    } catch (e) {
        res.status(500).json({ message: 'Error al crear motivo detalle' });
    }
};

export const updateMotivoDetalle = async (req, res) => {
    const { id } = req.params;
    const { Nombre, MotivoMaestroId, IsActive } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('MotivoMaestroId', sql.Int, MotivoMaestroId)
            .input('IsActive', sql.Bit, IsActive ?? 1)
            .query(`UPDATE PQRS_MotivosDetalle SET Nombre=@Nombre, MotivoMaestroId=@MotivoMaestroId, IsActive=@IsActive WHERE Id=@Id`);
        res.json({ message: 'Actualizado correctamente' });
    } catch (e) {
        res.status(500).json({ message: 'Error al actualizar motivo detalle' });
    }
};

export const deleteMotivoDetalle = async (req, res) => {
    const { id } = req.params;
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .query(`DELETE FROM PQRS_MotivosDetalle WHERE Id=@Id`);
        res.json({ message: 'Eliminado correctamente' });
    } catch (e) {
        if (e.number === 547) return res.status(409).json({ message: 'No se puede eliminar porque tiene registros asociados' });
        res.status(500).json({ message: 'Error al eliminar motivo detalle' });
    }
};

// ── TIPOS DE DEFECTO ─────────────────────────────────────────────────────────

export const getTiposDefecto = async (req, res) => {
    try {
        const pool = await connectDB();
        const result = await pool.request().query(
            `SELECT Id, Nombre, Descripcion, IsActive FROM PQRS_TiposDefecto WHERE IsActive=1 ORDER BY Nombre`
        );
        res.json(result.recordset);
    } catch (e) {
        console.error('getTiposDefecto error:', e);
        res.status(500).json({ message: 'Error al obtener tipos de defecto' });
    }
};

export const createTipoDefecto = async (req, res) => {
    const { Nombre, Descripcion } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        const result = await pool.request()
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('Descripcion', sql.NVarChar, Descripcion?.trim() || null)
            .query(`INSERT INTO PQRS_TiposDefecto (Nombre, Descripcion)
                    OUTPUT INSERTED.Id, INSERTED.Nombre, INSERTED.Descripcion, INSERTED.IsActive
                    VALUES (@Nombre, @Descripcion)`);
        res.status(201).json(result.recordset[0]);
    } catch (e) {
        console.error('createTipoDefecto error:', e);
        res.status(500).json({ message: 'Error al crear tipo de defecto' });
    }
};

export const updateTipoDefecto = async (req, res) => {
    const { id } = req.params;
    const { Nombre, Descripcion, IsActive } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('Descripcion', sql.NVarChar, Descripcion?.trim() || null)
            .input('IsActive', sql.Bit, IsActive ?? 1)
            .query(`UPDATE PQRS_TiposDefecto SET Nombre=@Nombre, Descripcion=@Descripcion, IsActive=@IsActive WHERE Id=@Id`);
        res.json({ message: 'Actualizado correctamente' });
    } catch (e) {
        res.status(500).json({ message: 'Error al actualizar tipo de defecto' });
    }
};

export const deleteTipoDefecto = async (req, res) => {
    const { id } = req.params;
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .query(`DELETE FROM PQRS_TiposDefecto WHERE Id=@Id`);
        res.json({ message: 'Eliminado correctamente' });
    } catch (e) {
        if (e.number === 547) return res.status(409).json({ message: 'No se puede eliminar porque tiene registros asociados' });
        res.status(500).json({ message: 'Error al eliminar tipo de defecto' });
    }
};

// ── AREAS ─────────────────────────────────────────────────────────────────────

export const getAreas = async (req, res) => {
    try {
        const pool = await connectDB();
        const result = await pool.request().query(
            `SELECT Id, Nombre, Descripcion, IsActive FROM PQRS_Areas WHERE IsActive=1 ORDER BY Nombre`
        );
        res.json(result.recordset);
    } catch (e) {
        res.status(500).json({ message: 'Error al obtener áreas' });
    }
};

export const createArea = async (req, res) => {
    const { Nombre, Descripcion } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        const result = await pool.request()
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('Descripcion', sql.NVarChar, Descripcion?.trim() || null)
            .query(`INSERT INTO PQRS_Areas (Nombre, Descripcion)
                    OUTPUT INSERTED.Id, INSERTED.Nombre, INSERTED.Descripcion, INSERTED.IsActive
                    VALUES (@Nombre, @Descripcion)`);
        res.status(201).json(result.recordset[0]);
    } catch (e) {
        res.status(500).json({ message: 'Error al crear área' });
    }
};

export const updateArea = async (req, res) => {
    const { id } = req.params;
    const { Nombre, Descripcion, IsActive } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('Descripcion', sql.NVarChar, Descripcion?.trim() || null)
            .input('IsActive', sql.Bit, IsActive ?? 1)
            .query(`UPDATE PQRS_Areas SET Nombre=@Nombre, Descripcion=@Descripcion, IsActive=@IsActive WHERE Id=@Id`);
        res.json({ message: 'Actualizado correctamente' });
    } catch (e) {
        res.status(500).json({ message: 'Error al actualizar área' });
    }
};

export const deleteArea = async (req, res) => {
    const { id } = req.params;
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .query(`DELETE FROM PQRS_Areas WHERE Id=@Id`);
        res.json({ message: 'Eliminado correctamente' });
    } catch (e) {
        if (e.number === 547) return res.status(409).json({ message: 'No se puede eliminar porque tiene registros asociados' });
        res.status(500).json({ message: 'Error al eliminar área' });
    }
};

// ── APROBADORES ──────────────────────────────────────────────────────────────

export const getAprobadores = async (req, res) => {
    try {
        const pool = await connectDB();
        const result = await pool.request().query(
            `SELECT Id, Nombre, Cargo, IsActive FROM PQRS_Aprobadores WHERE IsActive=1 ORDER BY Nombre`
        );
        res.json(result.recordset);
    } catch (e) {
        console.error('getAprobadores error:', e);
        res.status(500).json({ message: 'Error al obtener aprobadores' });
    }
};

export const createAprobador = async (req, res) => {
    const { Nombre, Cargo } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        const result = await pool.request()
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('Cargo', sql.NVarChar, Cargo?.trim() || null)
            .query(`INSERT INTO PQRS_Aprobadores (Nombre, Cargo)
                    OUTPUT INSERTED.Id, INSERTED.Nombre, INSERTED.Cargo, INSERTED.IsActive
                    VALUES (@Nombre, @Cargo)`);
        res.status(201).json(result.recordset[0]);
    } catch (e) {
        console.error('createAprobador error:', e);
        res.status(500).json({ message: 'Error al crear aprobador' });
    }
};

export const updateAprobador = async (req, res) => {
    const { id } = req.params;
    const { Nombre, Cargo, IsActive } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('Cargo', sql.NVarChar, Cargo?.trim() || null)
            .input('IsActive', sql.Bit, IsActive ?? 1)
            .query(`UPDATE PQRS_Aprobadores SET Nombre=@Nombre, Cargo=@Cargo, IsActive=@IsActive WHERE Id=@Id`);
        res.json({ message: 'Actualizado correctamente' });
    } catch (e) {
        res.status(500).json({ message: 'Error al actualizar aprobador' });
    }
};

export const deleteAprobador = async (req, res) => {
    const { id } = req.params;
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .query(`DELETE FROM PQRS_Aprobadores WHERE Id=@Id`);
        res.json({ message: 'Eliminado correctamente' });
    } catch (e) {
        if (e.number === 547) return res.status(409).json({ message: 'No se puede eliminar porque tiene registros asociados' });
        res.status(500).json({ message: 'Error al eliminar aprobador' });
    }
};

// ── REFERENCIAS (Ítems) ──────────────────────────────────────────────────────

export const getReferencias = async (req, res) => {
    try {
        const pool = await connectDB();
        const result = await pool.request().query(
            `SELECT Id, Nombre, Descripcion, IsActive FROM PQRS_Referencias WHERE IsActive=1 ORDER BY Nombre`
        );
        res.json(result.recordset);
    } catch (e) {
        res.status(500).json({ message: 'Error al obtener referencias' });
    }
};

export const createReferencia = async (req, res) => {
    const { Nombre, Descripcion } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        const result = await pool.request()
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('Descripcion', sql.NVarChar, Descripcion?.trim() || null)
            .query(`INSERT INTO PQRS_Referencias (Nombre, Descripcion)
                    OUTPUT INSERTED.Id, INSERTED.Nombre, INSERTED.Descripcion, INSERTED.IsActive
                    VALUES (@Nombre, @Descripcion)`);
        res.status(201).json(result.recordset[0]);
    } catch (e) {
        res.status(500).json({ message: 'Error al crear referencia' });
    }
};

export const updateReferencia = async (req, res) => {
    const { id } = req.params;
    const { Nombre, Descripcion, IsActive } = req.body;
    if (!Nombre?.trim()) return res.status(400).json({ message: 'El nombre es requerido' });
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .input('Nombre', sql.NVarChar, Nombre.trim())
            .input('Descripcion', sql.NVarChar, Descripcion?.trim() || null)
            .input('IsActive', sql.Bit, IsActive ?? 1)
            .query(`UPDATE PQRS_Referencias SET Nombre=@Nombre, Descripcion=@Descripcion, IsActive=@IsActive WHERE Id=@Id`);
        res.json({ message: 'Actualizado correctamente' });
    } catch (e) {
        res.status(500).json({ message: 'Error al actualizar referencia' });
    }
};

export const deleteReferencia = async (req, res) => {
    const { id } = req.params;
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .query(`DELETE FROM PQRS_Referencias WHERE Id=@Id`);
        res.json({ message: 'Eliminado correctamente' });
    } catch (e) {
        if (e.number === 547) return res.status(409).json({ message: 'No se puede eliminar porque tiene registros asociados' });
        res.status(500).json({ message: 'Error al eliminar referencia' });
    }
};
