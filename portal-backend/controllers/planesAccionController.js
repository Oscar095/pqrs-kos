import { sql, connectDB } from '../config/db.js';

export const getPlanes = async (req, res) => {
    try {
        const { ticketId, estado, tipo, search, orden } = req.query;
        const pool = await connectDB();
        const request = pool.request();

        let query = `
            SELECT pa.Id, pa.TicketId, pa.Que, pa.Quien, pa.FechaCreacion,
                   pa.FechaCompromiso, pa.FechaCierreReal, pa.Observaciones,
                   pa.Estado, pa.CreatedAt,
                   t.Titulo AS TicketTitulo, t.Tipo AS TicketTipo, t.Estado AS TicketEstado,
                   u.Name AS CreatedByName
            FROM PQRS_PlanesAccion pa
            INNER JOIN PQRS_Tickets t ON pa.TicketId = t.Id
            LEFT JOIN PQRS_Users u ON pa.CreatedByUserId = u.Id
            WHERE pa.IsActive = 1
        `;

        if (ticketId) {
            query += ` AND pa.TicketId = @TicketId`;
            request.input('TicketId', sql.Int, ticketId);
        }
        if (estado) {
            query += ` AND pa.Estado = @Estado`;
            request.input('Estado', sql.NVarChar, estado);
        }
        if (tipo) {
            query += ` AND t.Tipo = @Tipo`;
            request.input('Tipo', sql.NVarChar, tipo);
        }
        if (search) {
            query += ` AND (pa.Que LIKE @Search OR pa.Quien LIKE @Search OR t.Titulo LIKE @Search OR pa.Observaciones LIKE @Search)`;
            request.input('Search', sql.NVarChar, `%${search}%`);
        }

        if (orden === 'compromiso_asc') query += ` ORDER BY pa.FechaCompromiso ASC`;
        else if (orden === 'compromiso_desc') query += ` ORDER BY pa.FechaCompromiso DESC`;
        else if (orden === 'creacion_asc') query += ` ORDER BY pa.CreatedAt ASC`;
        else query += ` ORDER BY pa.CreatedAt DESC`;

        const result = await request.query(query);
        res.json(result.recordset);
    } catch (error) {
        console.error('getPlanes error:', error);
        res.status(500).json({ message: 'Error al obtener planes de acción' });
    }
};

export const getPlanesByTicket = async (req, res) => {
    try {
        const pool = await connectDB();
        const result = await pool.request()
            .input('TicketId', sql.Int, req.params.ticketId)
            .query(`
                SELECT pa.Id, pa.Que, pa.Quien, pa.FechaCompromiso, pa.FechaCierreReal,
                       pa.Observaciones, pa.Estado, pa.CreatedAt,
                       u.Name AS CreatedByName
                FROM PQRS_PlanesAccion pa
                LEFT JOIN PQRS_Users u ON pa.CreatedByUserId = u.Id
                WHERE pa.TicketId = @TicketId AND pa.IsActive = 1
                ORDER BY pa.CreatedAt DESC
            `);
        res.json(result.recordset);
    } catch (error) {
        console.error('getPlanesByTicket error:', error);
        res.status(500).json({ message: 'Error al obtener planes del ticket' });
    }
};

export const getPlanById = async (req, res) => {
    try {
        const pool = await connectDB();
        const result = await pool.request()
            .input('Id', sql.Int, req.params.id)
            .query(`
                SELECT pa.*, t.Titulo AS TicketTitulo, t.Tipo AS TicketTipo,
                       t.Estado AS TicketEstado, u.Name AS CreatedByName
                FROM PQRS_PlanesAccion pa
                INNER JOIN PQRS_Tickets t ON pa.TicketId = t.Id
                LEFT JOIN PQRS_Users u ON pa.CreatedByUserId = u.Id
                WHERE pa.Id = @Id AND pa.IsActive = 1
            `);
        if (!result.recordset.length) return res.status(404).json({ message: 'Plan no encontrado' });
        res.json(result.recordset[0]);
    } catch (error) {
        console.error('getPlanById error:', error);
        res.status(500).json({ message: 'Error al obtener plan' });
    }
};

export const createPlan = async (req, res) => {
    try {
        const { TicketId, Que, Quien, FechaCompromiso, Observaciones } = req.body;
        if (!TicketId || !Que || !Quien || !FechaCompromiso) {
            return res.status(400).json({ message: 'TicketId, Que, Quien y FechaCompromiso son obligatorios' });
        }
        const pool = await connectDB();
        const result = await pool.request()
            .input('TicketId', sql.Int, TicketId)
            .input('Que', sql.NVarChar, Que)
            .input('Quien', sql.NVarChar, Quien)
            .input('FechaCompromiso', sql.Date, FechaCompromiso)
            .input('Observaciones', sql.NVarChar, Observaciones || null)
            .input('CreatedByUserId', sql.Int, req.user.userId)
            .query(`
                INSERT INTO PQRS_PlanesAccion (TicketId, Que, Quien, FechaCompromiso, Observaciones, CreatedByUserId)
                OUTPUT INSERTED.Id
                VALUES (@TicketId, @Que, @Quien, @FechaCompromiso, @Observaciones, @CreatedByUserId)
            `);
        res.status(201).json({ Id: result.recordset[0].Id, message: 'Plan creado exitosamente' });
    } catch (error) {
        console.error('createPlan error:', error);
        res.status(500).json({ message: 'Error al crear plan de acción' });
    }
};

export const updatePlan = async (req, res) => {
    try {
        const { Que, Quien, FechaCompromiso, FechaCierreReal, Observaciones, Estado } = req.body;
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, req.params.id)
            .input('Que', sql.NVarChar, Que)
            .input('Quien', sql.NVarChar, Quien)
            .input('FechaCompromiso', sql.Date, FechaCompromiso)
            .input('FechaCierreReal', sql.Date, FechaCierreReal || null)
            .input('Observaciones', sql.NVarChar, Observaciones || null)
            .input('Estado', sql.NVarChar, Estado || 'Pendiente')
            .query(`
                UPDATE PQRS_PlanesAccion
                SET Que = @Que, Quien = @Quien, FechaCompromiso = @FechaCompromiso,
                    FechaCierreReal = @FechaCierreReal, Observaciones = @Observaciones,
                    Estado = @Estado, UpdatedAt = GETDATE()
                WHERE Id = @Id AND IsActive = 1
            `);
        res.json({ message: 'Plan actualizado' });
    } catch (error) {
        console.error('updatePlan error:', error);
        res.status(500).json({ message: 'Error al actualizar plan' });
    }
};

export const deletePlan = async (req, res) => {
    try {
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, req.params.id)
            .query(`UPDATE PQRS_PlanesAccion SET IsActive = 0, UpdatedAt = GETDATE() WHERE Id = @Id`);
        res.json({ message: 'Plan eliminado' });
    } catch (error) {
        console.error('deletePlan error:', error);
        res.status(500).json({ message: 'Error al eliminar plan' });
    }
};
