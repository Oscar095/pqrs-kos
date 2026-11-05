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

export const getEvidencias = async (req, res) => {
    try {
        const { search, tipoDefectoId, areaId, responsableUserId, fechaDesde, fechaHasta } = req.query;
        const pool = await connectDB();
        const request = pool.request();

        let query = `
            SELECT r.Id, r.Titulo, r.FechaRegistro, r.Descripcion, r.IsActive, r.CreatedAt,
                   r.AreaId, r.TipoDefectoId, r.ResponsableUserId, r.AprobacionId,
                   a.Nombre AS AreaNombre,
                   td.Nombre AS TipoDefectoNombre,
                   ur.Name AS ResponsableNombre,
                   uc.Name AS CreatedByNombre,
                   (SELECT COUNT(*) FROM PQRS_RegistrosAdjuntos adj WHERE adj.RegistroId = r.Id) AS NumFotos
            FROM PQRS_Registros r
            LEFT JOIN PQRS_Areas a ON r.AreaId = a.Id
            LEFT JOIN PQRS_TiposDefecto td ON r.TipoDefectoId = td.Id
            LEFT JOIN PQRS_Users ur ON r.ResponsableUserId = ur.Id
            LEFT JOIN PQRS_Users uc ON r.CreatedByUserId = uc.Id
            WHERE r.IsActive = 1
        `;

        if (search) {
            query += ` AND (r.Titulo LIKE @Search OR td.Nombre LIKE @Search OR ur.Name LIKE @Search OR r.Descripcion LIKE @Search)`;
            request.input('Search', sql.NVarChar, `%${search}%`);
        }
        if (tipoDefectoId) {
            query += ` AND r.TipoDefectoId = @TipoDefectoId`;
            request.input('TipoDefectoId', sql.Int, tipoDefectoId);
        }
        if (areaId) {
            query += ` AND r.AreaId = @AreaId`;
            request.input('AreaId', sql.Int, areaId);
        }
        if (responsableUserId) {
            query += ` AND r.ResponsableUserId = @ResponsableUserId`;
            request.input('ResponsableUserId', sql.Int, responsableUserId);
        }
        if (fechaDesde) {
            query += ` AND r.FechaRegistro >= @FechaDesde`;
            request.input('FechaDesde', sql.Date, fechaDesde);
        }
        if (fechaHasta) {
            query += ` AND r.FechaRegistro <= @FechaHasta`;
            request.input('FechaHasta', sql.Date, fechaHasta);
        }

        query += ` ORDER BY r.CreatedAt DESC`;

        const result = await request.query(query);
        res.json(result.recordset);
    } catch (error) {
        console.error('getEvidencias error:', error);
        res.status(500).json({ message: 'Error al obtener registros' });
    }
};

export const getEvidenciaById = async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();

        const registroRes = await pool.request()
            .input('Id', sql.Int, id)
            .query(`
                SELECT r.*, a.Nombre AS AreaNombre, td.Nombre AS TipoDefectoNombre,
                       ur.Name AS ResponsableNombre, uc.Name AS CreatedByNombre
                FROM PQRS_Registros r
                LEFT JOIN PQRS_Areas a ON r.AreaId = a.Id
                LEFT JOIN PQRS_TiposDefecto td ON r.TipoDefectoId = td.Id
                LEFT JOIN PQRS_Users ur ON r.ResponsableUserId = ur.Id
                LEFT JOIN PQRS_Users uc ON r.CreatedByUserId = uc.Id
                WHERE r.Id = @Id
            `);

        if (registroRes.recordset.length === 0) {
            return res.status(404).json({ message: 'Registro no encontrado' });
        }

        const adjuntosRes = await pool.request()
            .input('Id', sql.Int, id)
            .query(`
                SELECT adj.Id, adj.FileName, adj.StoredName, adj.MimeType, adj.FileSize, adj.CreatedAt,
                       u.Name AS UploadedByName
                FROM PQRS_RegistrosAdjuntos adj
                LEFT JOIN PQRS_Users u ON adj.UploadedByUserId = u.Id
                WHERE adj.RegistroId = @Id
                ORDER BY adj.CreatedAt ASC
            `);

        res.json({
            registro: registroRes.recordset[0],
            adjuntos: adjuntosRes.recordset
        });
    } catch (error) {
        console.error('getEvidenciaById error:', error);
        res.status(500).json({ message: 'Error al obtener detalle del registro' });
    }
};

export const createEvidencia = async (req, res) => {
    try {
        const { AreaId, TipoDefectoId, ResponsableUserId, AprobacionId, FechaRegistro, Titulo, Descripcion } = req.body;
        const userId = req.user.userId;

        if (!ResponsableUserId) {
            return res.status(400).json({ message: 'El responsable es requerido' });
        }
        if (!FechaRegistro) {
            return res.status(400).json({ message: 'La fecha del registro es requerida' });
        }
        if (!Titulo) {
            return res.status(400).json({ message: 'El título es requerido' });
        }

        const pool = await connectDB();
        const result = await pool.request()
            .input('AreaId', sql.Int, AreaId || null)
            .input('TipoDefectoId', sql.Int, TipoDefectoId || null)
            .input('ResponsableUserId', sql.Int, parseInt(ResponsableUserId))
            .input('AprobacionId', sql.Int, AprobacionId || null)
            .input('FechaRegistro', sql.Date, FechaRegistro)
            .input('Titulo', sql.NVarChar, Titulo)
            .input('Descripcion', sql.NVarChar, Descripcion || null)
            .input('CreatedByUserId', sql.Int, userId)
            .query(`
                INSERT INTO PQRS_Registros (AreaId, TipoDefectoId, ResponsableUserId, AprobacionId, FechaRegistro, Titulo, Descripcion, CreatedByUserId)
                OUTPUT INSERTED.Id
                VALUES (@AreaId, @TipoDefectoId, @ResponsableUserId, @AprobacionId, @FechaRegistro, @Titulo, @Descripcion, @CreatedByUserId)
            `);

        const registroId = result.recordset[0].Id;

        // Upload fotos a Azure Blob
        if (req.files && req.files.length > 0) {
            const containerClient = getBlobContainerClient();
            await containerClient.createIfNotExists({ access: 'blob' });

            for (const file of req.files) {
                const storedName = `evidencias/${registroId}/${crypto.randomUUID()}-${file.originalname}`;
                const blockBlobClient = containerClient.getBlockBlobClient(storedName);

                await blockBlobClient.uploadData(file.buffer, {
                    blobHTTPHeaders: { blobContentType: file.mimetype }
                });

                await pool.request()
                    .input('RegistroId', sql.Int, registroId)
                    .input('UploadedByUserId', sql.Int, userId)
                    .input('FileName', sql.NVarChar, file.originalname)
                    .input('StoredName', sql.NVarChar, storedName)
                    .input('MimeType', sql.NVarChar, file.mimetype)
                    .input('FileSize', sql.Int, file.size)
                    .query(`
                        INSERT INTO PQRS_RegistrosAdjuntos (RegistroId, UploadedByUserId, FileName, StoredName, MimeType, FileSize)
                        VALUES (@RegistroId, @UploadedByUserId, @FileName, @StoredName, @MimeType, @FileSize)
                    `);
            }
        }

        res.status(201).json({ message: 'Registro creado exitosamente', registroId });
    } catch (error) {
        console.error('createEvidencia error:', error);
        res.status(500).json({ message: 'Error al crear el registro' });
    }
};

export const updateEvidencia = async (req, res) => {
    try {
        const { id } = req.params;
        const { AreaId, TipoDefectoId, ResponsableUserId, AprobacionId, FechaRegistro, Titulo, Descripcion } = req.body;
        const userId = req.user.userId;

        const pool = await connectDB();

        const check = await pool.request()
            .input('Id', sql.Int, id)
            .query('SELECT CreatedByUserId FROM PQRS_Registros WHERE Id = @Id AND IsActive = 1');

        if (check.recordset.length === 0) {
            return res.status(404).json({ message: 'Registro no encontrado' });
        }

        if (check.recordset[0].CreatedByUserId !== userId && req.user.roleId !== 1) {
            return res.status(403).json({ message: 'No tienes permisos para editar este registro' });
        }

        if (!ResponsableUserId) {
            return res.status(400).json({ message: 'El responsable es requerido' });
        }
        if (!FechaRegistro) {
            return res.status(400).json({ message: 'La fecha del registro es requerida' });
        }
        if (!Titulo) {
            return res.status(400).json({ message: 'El título es requerido' });
        }

        await pool.request()
            .input('Id', sql.Int, id)
            .input('AreaId', sql.Int, AreaId || null)
            .input('TipoDefectoId', sql.Int, TipoDefectoId || null)
            .input('ResponsableUserId', sql.Int, parseInt(ResponsableUserId))
            .input('AprobacionId', sql.Int, AprobacionId || null)
            .input('FechaRegistro', sql.Date, FechaRegistro)
            .input('Titulo', sql.NVarChar, Titulo)
            .input('Descripcion', sql.NVarChar, Descripcion || null)
            .query(`
                UPDATE PQRS_Registros
                SET AreaId=@AreaId, TipoDefectoId=@TipoDefectoId, ResponsableUserId=@ResponsableUserId,
                    AprobacionId=@AprobacionId, FechaRegistro=@FechaRegistro, Titulo=@Titulo,
                    Descripcion=@Descripcion, UpdatedAt=GETDATE()
                WHERE Id=@Id
            `);

        res.json({ message: 'Registro actualizado correctamente' });
    } catch (error) {
        console.error('updateEvidencia error:', error);
        res.status(500).json({ message: 'Error al actualizar el registro' });
    }
};

export const deleteEvidencia = async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .query('UPDATE PQRS_Registros SET IsActive=0, UpdatedAt=GETDATE() WHERE Id=@Id');
        res.json({ message: 'Registro desactivado correctamente' });
    } catch (error) {
        console.error('deleteEvidencia error:', error);
        res.status(500).json({ message: 'Error al desactivar el registro' });
    }
};

export const getAdjuntoUrl = async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();

        const result = await pool.request()
            .input('Id', sql.Int, id)
            .query('SELECT StoredName, FileName, MimeType FROM PQRS_RegistrosAdjuntos WHERE Id = @Id');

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
            .query('SELECT StoredName, FileName, MimeType FROM PQRS_RegistrosAdjuntos WHERE Id = @Id');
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
