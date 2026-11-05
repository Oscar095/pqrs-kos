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

export const getAprobaciones = async (req, res) => {
    try {
        const { search, tipoDefectoId } = req.query;
        const pool = await connectDB();
        const request = pool.request();

        let query = `
            SELECT a.Id, a.FechaAprobacion, a.Observaciones, a.IsActive, a.CreatedAt,
                   a.AprobadorId, a.TipoDefectoId,
                   td.Nombre AS TipoDefectoNombre,
                   COALESCE(ap.Nombre, ua.Name) AS AprobadoPorNombre,
                   uc.Name AS CreatedByNombre,
                   (SELECT COUNT(*) FROM PQRS_AprobacionesAdjuntos adj WHERE adj.AprobacionId = a.Id) AS NumFotos,
                   fa.Id AS PrimerAdjuntoId
            FROM PQRS_Aprobaciones a
            LEFT JOIN PQRS_TiposDefecto td ON a.TipoDefectoId = td.Id
            LEFT JOIN PQRS_Aprobadores ap ON a.AprobadorId = ap.Id
            LEFT JOIN PQRS_Users ua ON a.AprobadoPorUserId = ua.Id
            LEFT JOIN PQRS_Users uc ON a.CreatedByUserId = uc.Id
            OUTER APPLY (
                SELECT TOP 1 adj.Id
                FROM PQRS_AprobacionesAdjuntos adj
                WHERE adj.AprobacionId = a.Id
                ORDER BY adj.CreatedAt ASC
            ) fa
            WHERE a.IsActive = 1
        `;

        if (search) {
            query += ` AND (td.Nombre LIKE @Search OR ap.Nombre LIKE @Search OR ua.Name LIKE @Search OR a.Observaciones LIKE @Search)`;
            request.input('Search', sql.NVarChar, `%${search}%`);
        }

        if (tipoDefectoId) {
            query += ` AND a.TipoDefectoId = @TipoDefectoId`;
            request.input('TipoDefectoId', sql.Int, tipoDefectoId);
        }

        query += ` ORDER BY a.CreatedAt DESC`;

        const result = await request.query(query);
        res.json(result.recordset);
    } catch (error) {
        console.error('getAprobaciones error:', error);
        res.status(500).json({ message: 'Error al obtener aprobaciones' });
    }
};

export const getAprobacionById = async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();

        const aprobacionRes = await pool.request()
            .input('Id', sql.Int, id)
            .query(`
                SELECT a.*, td.Nombre AS TipoDefectoNombre,
                       COALESCE(ap.Nombre, ua.Name) AS AprobadoPorNombre,
                       uc.Name AS CreatedByNombre
                FROM PQRS_Aprobaciones a
                LEFT JOIN PQRS_TiposDefecto td ON a.TipoDefectoId = td.Id
                LEFT JOIN PQRS_Aprobadores ap ON a.AprobadorId = ap.Id
                LEFT JOIN PQRS_Users ua ON a.AprobadoPorUserId = ua.Id
                LEFT JOIN PQRS_Users uc ON a.CreatedByUserId = uc.Id
                WHERE a.Id = @Id
            `);

        if (aprobacionRes.recordset.length === 0) {
            return res.status(404).json({ message: 'Aprobación no encontrada' });
        }

        const adjuntosRes = await pool.request()
            .input('Id', sql.Int, id)
            .query(`
                SELECT adj.Id, adj.FileName, adj.StoredName, adj.MimeType, adj.FileSize, adj.CreatedAt,
                       u.Name AS UploadedByName
                FROM PQRS_AprobacionesAdjuntos adj
                LEFT JOIN PQRS_Users u ON adj.UploadedByUserId = u.Id
                WHERE adj.AprobacionId = @Id
                ORDER BY adj.CreatedAt ASC
            `);

        res.json({
            aprobacion: aprobacionRes.recordset[0],
            adjuntos: adjuntosRes.recordset
        });
    } catch (error) {
        console.error('getAprobacionById error:', error);
        res.status(500).json({ message: 'Error al obtener detalle de aprobación' });
    }
};

export const createAprobacion = async (req, res) => {
    try {
        const { TipoDefectoId, AprobadorId, FechaAprobacion, Observaciones } = req.body;
        const userId = req.user.userId;

        if (!TipoDefectoId) {
            return res.status(400).json({ message: 'El tipo de defecto es requerido' });
        }
        if (!AprobadorId) {
            return res.status(400).json({ message: 'El aprobador es requerido' });
        }
        if (!FechaAprobacion) {
            return res.status(400).json({ message: 'La fecha de aprobación es requerida' });
        }
        if (!Observaciones?.trim()) {
            return res.status(400).json({ message: 'Las observaciones son requeridas' });
        }

        const pool = await connectDB();
        const result = await pool.request()
            .input('TipoDefectoId', sql.Int, TipoDefectoId || null)
            .input('AprobadorId', sql.Int, parseInt(AprobadorId))
            .input('FechaAprobacion', sql.Date, FechaAprobacion)
            .input('Observaciones', sql.NVarChar, Observaciones || null)
            .input('CreatedByUserId', sql.Int, userId)
            .query(`
                INSERT INTO PQRS_Aprobaciones (TipoDefectoId, AprobadorId, FechaAprobacion, Observaciones, CreatedByUserId)
                OUTPUT INSERTED.Id
                VALUES (@TipoDefectoId, @AprobadorId, @FechaAprobacion, @Observaciones, @CreatedByUserId)
            `);

        const aprobacionId = result.recordset[0].Id;

        // Upload fotos a Azure Blob
        if (req.files && req.files.length > 0) {
            const containerClient = getBlobContainerClient();
            await containerClient.createIfNotExists({ access: 'blob' });

            for (const file of req.files) {
                const storedName = `aprobaciones/${aprobacionId}/${crypto.randomUUID()}-${file.originalname}`;
                const blockBlobClient = containerClient.getBlockBlobClient(storedName);

                await blockBlobClient.uploadData(file.buffer, {
                    blobHTTPHeaders: { blobContentType: file.mimetype }
                });

                await pool.request()
                    .input('AprobacionId', sql.Int, aprobacionId)
                    .input('UploadedByUserId', sql.Int, userId)
                    .input('FileName', sql.NVarChar, file.originalname)
                    .input('StoredName', sql.NVarChar, storedName)
                    .input('MimeType', sql.NVarChar, file.mimetype)
                    .input('FileSize', sql.Int, file.size)
                    .query(`
                        INSERT INTO PQRS_AprobacionesAdjuntos (AprobacionId, UploadedByUserId, FileName, StoredName, MimeType, FileSize)
                        VALUES (@AprobacionId, @UploadedByUserId, @FileName, @StoredName, @MimeType, @FileSize)
                    `);
            }
        }

        res.status(201).json({ message: 'Aprobación creada exitosamente', aprobacionId });
    } catch (error) {
        console.error('createAprobacion error:', error);
        res.status(500).json({ message: 'Error al crear la aprobación', detail: error.message });
    }
};

export const updateAprobacion = async (req, res) => {
    try {
        const { id } = req.params;
        const { TipoDefectoId, AprobadorId, FechaAprobacion, Observaciones } = req.body;
        const userId = req.user.userId;

        const pool = await connectDB();

        // Verificar que existe y que el usuario puede editar (creador o Admin)
        const check = await pool.request()
            .input('Id', sql.Int, id)
            .query('SELECT CreatedByUserId FROM PQRS_Aprobaciones WHERE Id = @Id AND IsActive = 1');

        if (check.recordset.length === 0) {
            return res.status(404).json({ message: 'Aprobación no encontrada' });
        }

        if (check.recordset[0].CreatedByUserId !== userId && req.user.roleId !== 1) {
            return res.status(403).json({ message: 'No tienes permisos para editar esta aprobación' });
        }

        if (!TipoDefectoId) {
            return res.status(400).json({ message: 'El tipo de defecto es requerido' });
        }
        if (!AprobadorId) {
            return res.status(400).json({ message: 'El aprobador es requerido' });
        }
        if (!FechaAprobacion) {
            return res.status(400).json({ message: 'La fecha de aprobación es requerida' });
        }
        if (!Observaciones?.trim()) {
            return res.status(400).json({ message: 'Las observaciones son requeridas' });
        }

        await pool.request()
            .input('Id', sql.Int, id)
            .input('TipoDefectoId', sql.Int, TipoDefectoId || null)
            .input('AprobadorId', sql.Int, parseInt(AprobadorId))
            .input('FechaAprobacion', sql.Date, FechaAprobacion)
            .input('Observaciones', sql.NVarChar, Observaciones || null)
            .query(`
                UPDATE PQRS_Aprobaciones
                SET TipoDefectoId=@TipoDefectoId, AprobadorId=@AprobadorId,
                    FechaAprobacion=@FechaAprobacion, Observaciones=@Observaciones, UpdatedAt=GETDATE()
                WHERE Id=@Id
            `);

        // Upload new photos if provided
        if (req.files && req.files.length > 0) {
            const containerClient = getBlobContainerClient();
            await containerClient.createIfNotExists({ access: 'blob' });

            for (const file of req.files) {
                const storedName = `aprobaciones/${id}/${crypto.randomUUID()}-${file.originalname}`;
                const blockBlobClient = containerClient.getBlockBlobClient(storedName);

                await blockBlobClient.uploadData(file.buffer, {
                    blobHTTPHeaders: { blobContentType: file.mimetype }
                });

                await pool.request()
                    .input('AprobacionId', sql.Int, id)
                    .input('UploadedByUserId', sql.Int, userId)
                    .input('FileName', sql.NVarChar, file.originalname)
                    .input('StoredName', sql.NVarChar, storedName)
                    .input('MimeType', sql.NVarChar, file.mimetype)
                    .input('FileSize', sql.Int, file.size)
                    .query(`
                        INSERT INTO PQRS_AprobacionesAdjuntos (AprobacionId, UploadedByUserId, FileName, StoredName, MimeType, FileSize)
                        VALUES (@AprobacionId, @UploadedByUserId, @FileName, @StoredName, @MimeType, @FileSize)
                    `);
            }
        }

        res.json({ message: 'Aprobación actualizada correctamente' });
    } catch (error) {
        console.error('updateAprobacion error:', error);
        res.status(500).json({ message: 'Error al actualizar la aprobación' });
    }
};

export const deleteAprobacion = async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .query('UPDATE PQRS_Aprobaciones SET IsActive=0, UpdatedAt=GETDATE() WHERE Id=@Id');
        res.json({ message: 'Aprobación desactivada correctamente' });
    } catch (error) {
        console.error('deleteAprobacion error:', error);
        res.status(500).json({ message: 'Error al desactivar la aprobación' });
    }
};

export const getAdjuntoUrl = async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();

        const result = await pool.request()
            .input('Id', sql.Int, id)
            .query('SELECT StoredName, FileName, MimeType FROM PQRS_AprobacionesAdjuntos WHERE Id = @Id');

        if (result.recordset.length === 0) {
            return res.status(404).json({ message: 'Adjunto no encontrado' });
        }

        const { StoredName, FileName, MimeType } = result.recordset[0];
        const containerClient = getBlobContainerClient();
        const blockBlobClient = containerClient.getBlockBlobClient(StoredName);

        const expiresOn = new Date();
        expiresOn.setMinutes(expiresOn.getMinutes() + (parseInt(process.env.AZURE_SAS_EXPIRY_MIN) || 15));

        const sasUrl = await blockBlobClient.generateSasUrl({
            permissions: BlobSASPermissions.parse('r'),
            expiresOn
        });

        res.json({ url: sasUrl, fileName: FileName, mimeType: MimeType });
    } catch (error) {
        console.error('getAdjuntoUrl error:', error);
        res.status(500).json({ message: 'Error al obtener el adjunto' });
    }
};

// GET .../adjuntos/:id/raw — entrega el archivo desde el propio portal para que
// el boton "Descargar" del visor lo guarde con su nombre original (con la URL
// de Azure, que es de otro dominio, el navegador lo abre en vez de bajarlo).
export const getAdjuntoRaw = async (req, res) => {
    try {
        const pool = await connectDB();
        const r = await pool.request()
            .input('Id', sql.Int, req.params.id)
            .query('SELECT StoredName, FileName, MimeType FROM PQRS_AprobacionesAdjuntos WHERE Id = @Id');
        if (r.recordset.length === 0) return res.status(404).json({ message: 'Adjunto no encontrado' });

        const { StoredName, MimeType } = r.recordset[0];
        const descarga = await getBlobContainerClient().getBlockBlobClient(StoredName).download();
        res.setHeader('Content-Type', MimeType || 'application/octet-stream');
        res.setHeader('Cache-Control', 'private, max-age=300');
        descarga.readableStreamBody.pipe(res);
    } catch (error) {
        console.error('getAdjuntoRaw error:', error);
        res.status(500).json({ message: 'Error al leer el adjunto' });
    }
};
