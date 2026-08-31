import { sql, connectDB } from '../config/db.js';
import { BlobServiceClient, BlobSASPermissions } from '@azure/storage-blob';
import crypto from 'crypto';
import dotenv from 'dotenv';
dotenv.config();

const getBlobContainerClient = () => {
    const blobServiceClient = BlobServiceClient.fromConnectionString(
        process.env.AZURE_STORAGE_CONNECTION_STRING
    );
    return blobServiceClient.getContainerClient(
        process.env.AZURE_PQRS_CONTAINER || 'pqrs-attachments'
    );
};

const cargarAdjuntos = async (pool, planId) => {
    const r = await pool.request()
        .input('Id', sql.Int, planId)
        .query(`
            SELECT a.Id, a.FileName, a.MimeType, a.FileSize, a.CreatedAt,
                   a.UploadedByUserId, u.Name AS UploadedByName
            FROM PQRS_PlanesAccionAdjuntos a
            LEFT JOIN PQRS_Users u ON a.UploadedByUserId = u.Id
            WHERE a.PlanAccionId = @Id
            ORDER BY a.CreatedAt ASC
        `);
    return r.recordset;
};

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

        const plan = result.recordset[0];
        plan.adjuntos = await cargarAdjuntos(pool, plan.Id);
        res.json(plan);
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


// ── Evidencias del plan de accion ────────────────────────────────────────────

// POST /api/planes-accion/:id/adjuntos
export const subirAdjuntos = async (req, res) => {
    try {
        const { id } = req.params;
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ message: 'No se recibio ningun archivo' });
        }

        const pool = await connectDB();
        const existe = await pool.request()
            .input('Id', sql.Int, id)
            .query('SELECT Id FROM PQRS_PlanesAccion WHERE Id = @Id AND IsActive = 1');
        if (!existe.recordset.length) return res.status(404).json({ message: 'Plan no encontrado' });

        const containerClient = getBlobContainerClient();
        await containerClient.createIfNotExists({ access: 'blob' });

        for (const file of req.files) {
            const storedName = `planes/${id}/${crypto.randomUUID()}-${file.originalname}`;
            await containerClient.getBlockBlobClient(storedName).uploadData(file.buffer, {
                blobHTTPHeaders: { blobContentType: file.mimetype }
            });

            await pool.request()
                .input('PlanAccionId', sql.Int, id)
                .input('UploadedByUserId', sql.Int, req.user.userId)
                .input('FileName', sql.NVarChar, file.originalname)
                .input('StoredName', sql.NVarChar, storedName)
                .input('MimeType', sql.NVarChar, file.mimetype)
                .input('FileSize', sql.Int, file.size)
                .query(`INSERT INTO PQRS_PlanesAccionAdjuntos
                            (PlanAccionId, UploadedByUserId, FileName, StoredName, MimeType, FileSize)
                        VALUES (@PlanAccionId, @UploadedByUserId, @FileName, @StoredName, @MimeType, @FileSize)`);
        }

        res.json({ message: 'Evidencia cargada', adjuntos: await cargarAdjuntos(pool, id) });
    } catch (error) {
        console.error('subirAdjuntos error:', error);
        res.status(500).json({ message: 'Error al subir la evidencia' });
    }
};

// GET /api/planes-accion/adjuntos/:adjuntoId/url
export const getAdjuntoUrl = async (req, res) => {
    try {
        const pool = await connectDB();
        const r = await pool.request()
            .input('Id', sql.Int, req.params.adjuntoId)
            .query('SELECT StoredName, FileName, MimeType FROM PQRS_PlanesAccionAdjuntos WHERE Id = @Id');

        if (!r.recordset.length) return res.status(404).json({ message: 'Adjunto no encontrado' });
        const { StoredName, FileName, MimeType } = r.recordset[0];

        const expiresOn = new Date();
        expiresOn.setMinutes(expiresOn.getMinutes() + (parseInt(process.env.AZURE_SAS_EXPIRY_MIN) || 15));

        const sasUrl = await getBlobContainerClient()
            .getBlockBlobClient(StoredName)
            .generateSasUrl({ permissions: BlobSASPermissions.parse('r'), expiresOn });

        res.json({ url: sasUrl, fileName: FileName, mimeType: MimeType });
    } catch (error) {
        console.error('getAdjuntoUrl error:', error);
        res.status(500).json({ message: 'Error al generar el enlace' });
    }
};

// DELETE /api/planes-accion/adjuntos/:adjuntoId
// Solo quien lo subio o un Admin; el archivo se borra tambien del contenedor.
export const eliminarAdjunto = async (req, res) => {
    try {
        const pool = await connectDB();
        const r = await pool.request()
            .input('Id', sql.Int, req.params.adjuntoId)
            .query('SELECT StoredName, UploadedByUserId FROM PQRS_PlanesAccionAdjuntos WHERE Id = @Id');

        if (!r.recordset.length) return res.status(404).json({ message: 'Adjunto no encontrado' });
        const adjunto = r.recordset[0];

        if (adjunto.UploadedByUserId !== req.user.userId && req.user.roleId !== 1) {
            return res.status(403).json({ message: 'Solo quien la subio puede eliminar esta evidencia' });
        }

        try {
            await getBlobContainerClient().getBlockBlobClient(adjunto.StoredName).deleteIfExists();
        } catch (e) {
            console.error('No se pudo borrar el blob:', e.message);
        }

        await pool.request()
            .input('Id', sql.Int, req.params.adjuntoId)
            .query('DELETE FROM PQRS_PlanesAccionAdjuntos WHERE Id = @Id');

        res.json({ message: 'Evidencia eliminada' });
    } catch (error) {
        console.error('eliminarAdjunto error:', error);
        res.status(500).json({ message: 'Error al eliminar la evidencia' });
    }
};
