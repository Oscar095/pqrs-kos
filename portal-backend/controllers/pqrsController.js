import { sql, connectDB } from '../config/db.js';

export const createPqrs = async (req, res) => {
    try {
        const {
            Tipo, Prioridad = 'Media', Titulo, Descripcion,
            Cliente_Nombre = null, Cliente_Documento = null, OrdenCompra = null,
            LoteProduccion = null, AreaDetecta = null
        } = req.body;
        const userId = req.user.userId;

        if (!Tipo || !Titulo || !Descripcion) {
            return res.status(400).json({ message: 'Tipo, Titulo y Descripcion son obligatorios' });
        }

        const pool = await connectDB();
        const result = await pool.request()
            .input('Tipo', sql.NVARCHAR, Tipo)
            .input('Prioridad', sql.NVARCHAR, Prioridad)
            .input('Titulo', sql.NVARCHAR, Titulo)
            .input('Descripcion', sql.NVARCHAR, Descripcion)
            .input('Cliente_Nombre', sql.NVARCHAR, Cliente_Nombre)
            .input('Cliente_Documento', sql.NVARCHAR, Cliente_Documento)
            .input('OrdenCompra', sql.NVARCHAR, OrdenCompra)
            .input('LoteProduccion', sql.NVARCHAR, LoteProduccion)
            .input('AreaDetecta', sql.NVARCHAR, AreaDetecta)
            .input('CreatedByUserId', sql.INT, userId)
            .query(`
        INSERT INTO PQRS_Tickets (Tipo, Prioridad, Titulo, Descripcion, Cliente_Nombre, Cliente_Documento, OrdenCompra, LoteProduccion, AreaDetecta, CreatedByUserId)
        OUTPUT INSERTED.Id
        VALUES (@Tipo, @Prioridad, @Titulo, @Descripcion, @Cliente_Nombre, @Cliente_Documento, @OrdenCompra, @LoteProduccion, @AreaDetecta, @CreatedByUserId)
      `);

        const ticketId = result.recordset[0].Id;

        // Log in history
        await pool.request()
            .input('TicketId', sql.INT, ticketId)
            .input('UserId', sql.INT, userId)
            .input('ActionType', sql.NVARCHAR, 'Creación')
            .input('Comment', sql.NVARCHAR, 'Ticket creado en sistema.')
            .query(`
        INSERT INTO PQRS_History (TicketId, UserId, ActionType, Comment)
        VALUES (@TicketId, @UserId, @ActionType, @Comment)
      `);

        res.status(201).json({ message: 'PQRS creada exitosamente', ticketId });
    } catch (error) {
        console.error('Error creating PQRS:', error);
        res.status(500).json({ message: 'Error al crear la PQRS' });
    }
};

export const getPqrsList = async (req, res) => {
    try {
        const { tipo, estado } = req.query;
        let queryParams = '';
        const pool = await connectDB();
        const request = pool.request();

        let sqlQuery = `
      SELECT t.*, u.Name as CreatedByName, a.Name as AssignedToName 
      FROM PQRS_Tickets t
      LEFT JOIN PQRS_Users u ON t.CreatedByUserId = u.Id
      LEFT JOIN PQRS_Users a ON t.AssignedToUserId = a.Id
      WHERE 1=1
    `;

        // Filtros basados en el rol (opcionalmente) -> aquí todos ven todo si llegan hasta el endpoint, 
        // peo podríamos filtrar si es Operador para que solo vea los de él
        if (req.user.roleId === 5) { // Operador
            sqlQuery += ` AND t.CreatedByUserId = @UserId `;
            request.input('UserId', sql.INT, req.user.userId);
        }

        if (tipo) {
            sqlQuery += ` AND t.Tipo = @Tipo `;
            request.input('Tipo', sql.NVARCHAR, tipo);
        }

        if (estado) {
            sqlQuery += ` AND t.Estado = @Estado `;
            request.input('Estado', sql.NVARCHAR, estado);
        }

        sqlQuery += ` ORDER BY t.CreatedAt DESC`;

        const result = await request.query(sqlQuery);
        res.json(result.recordset);
    } catch (error) {
        console.error('Error fetching PQRS:', error);
        res.status(500).json({ message: 'Error al obtener tickets' });
    }
};

export const getPqrsById = async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();

        const ticketRes = await pool.request()
            .input('Id', sql.INT, id)
            .query(`
        SELECT t.*, u.Name as CreatedByName, a.Name as AssignedToName 
        FROM PQRS_Tickets t
        LEFT JOIN PQRS_Users u ON t.CreatedByUserId = u.Id
        LEFT JOIN PQRS_Users a ON t.AssignedToUserId = a.Id
        WHERE t.Id = @Id
      `);

        if (ticketRes.recordset.length === 0) {
            return res.status(404).json({ message: 'Ticket no encontrado' });
        }

        const historyRes = await pool.request()
            .input('Id', sql.INT, id)
            .query(`
        SELECT h.*, u.Name as UserName, u.Email 
        FROM PQRS_History h
        JOIN PQRS_Users u ON h.UserId = u.Id
        WHERE h.TicketId = @Id
        ORDER BY h.CreatedAt ASC
      `);

        res.json({
            ticket: ticketRes.recordset[0],
            history: historyRes.recordset
        });
    } catch (error) {
        console.error('Error fetching PQRS Details:', error);
        res.status(500).json({ message: 'Error al obtener detalle del ticket' });
    }
};

export const updatePqrsStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { Estado, Comment } = req.body;
        const userId = req.user.userId;

        if (!Estado) {
            return res.status(400).json({ message: 'El nuevo Estado es obligatorio' });
        }

        const pool = await connectDB();

        // Check ticket exists
        const checkItem = await pool.request().input('Id', sql.INT, id).query('SELECT Estado FROM PQRS_Tickets WHERE Id = @Id');
        if (checkItem.recordset.length === 0) return res.status(404).json({ message: 'Ticket no encontrado' });

        let ClosedAtQuery = '';
        if (Estado === 'Cerrado') {
            ClosedAtQuery = ', ClosedAt = GETDATE()';
        }

        await pool.request()
            .input('Estado', sql.NVARCHAR, Estado)
            .input('Id', sql.INT, id)
            .query(`UPDATE PQRS_Tickets SET Estado = @Estado, UpdatedAt = GETDATE() ${ClosedAtQuery} WHERE Id = @Id`);

        // Log history
        await pool.request()
            .input('TicketId', sql.INT, id)
            .input('UserId', sql.INT, userId)
            .input('ActionType', sql.NVARCHAR, 'Cambio de Estado')
            .input('Comment', sql.NVARCHAR, Comment || `Cambio de estado a: ${Estado}`)
            .query(`
        INSERT INTO PQRS_History (TicketId, UserId, ActionType, Comment)
        VALUES (@TicketId, @UserId, @ActionType, @Comment)
      `);

        res.json({ message: 'Estado actualizado correctamente' });
    } catch (error) {
        console.error('Error updating status:', error);
        res.status(500).json({ message: 'Error al actualizar el ticket' });
    }
};

export const addComment = async (req, res) => {
    try {
        const { id } = req.params;
        const { Comment } = req.body;
        const userId = req.user.userId;

        if (!Comment) return res.status(400).json({ message: 'Comentario no puede estar vacío' });

        const pool = await connectDB();
        await pool.request()
            .input('TicketId', sql.INT, id)
            .input('UserId', sql.INT, userId)
            .input('ActionType', sql.NVARCHAR, 'Comentario')
            .input('Comment', sql.NVARCHAR, Comment)
            .query(`
        INSERT INTO PQRS_History (TicketId, UserId, ActionType, Comment)
        VALUES (@TicketId, @UserId, @ActionType, @Comment)
      `);

        res.json({ message: 'Comentario agregado' });
    } catch (error) {
        console.error('Error adding comment:', error);
        res.status(500).json({ message: 'Error al agregar comentario' });
    }
}
