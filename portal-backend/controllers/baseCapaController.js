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

export const getBaseCapa = async (req, res) => {
    try {
        const { search, estado, areaId, tipoHallazgo, fechaDesde, fechaHasta } = req.query;
        const pool = await connectDB();
        const request = pool.request();

        let query = `
            SELECT bc.Id, bc.NumeroAuditoria, bc.TipoHallazgo, bc.Criterio, bc.Auditor,
                   bc.Causa, bc.Descripcion, bc.AccionCorrectiva,
                   bc.AreaId, bc.ResponsableUserId, bc.Avance, bc.Estado,
                   bc.FechaHallazgo, bc.FechaCompromiso, bc.FechaCierreReal,
                   bc.UltimoSeguimientoId, bc.CreatedAt, bc.UpdatedAt,
                   a.Nombre AS AreaNombre,
                   u.Name AS ResponsableNombre,
                   uc.Name AS CreatedByNombre,
                   s.Comentario AS UltimoSeguimientoComentario,
                   s.FechaSeguimiento AS UltimoSeguimientoFecha,
                   (SELECT COUNT(*) FROM PQRS_BaseCapaAdjuntos adj WHERE adj.BaseCapaId = bc.Id) AS NumAdjuntos
            FROM PQRS_BaseCapa bc
            LEFT JOIN PQRS_Areas a ON bc.AreaId = a.Id
            LEFT JOIN PQRS_Users u ON bc.ResponsableUserId = u.Id
            LEFT JOIN PQRS_Users uc ON bc.CreatedByUserId = uc.Id
            LEFT JOIN PQRS_BaseCapaSeguimientos s ON bc.UltimoSeguimientoId = s.Id
            WHERE bc.IsActive = 1
        `;

        if (search) {
            query += ` AND (bc.NumeroAuditoria LIKE @Search OR bc.Causa LIKE @Search OR bc.Descripcion LIKE @Search OR u.Name LIKE @Search OR a.Nombre LIKE @Search)`;
            request.input('Search', sql.NVarChar, `%${search}%`);
        }
        if (estado) {
            query += ` AND bc.Estado = @Estado`;
            request.input('Estado', sql.NVarChar, estado);
        }
        if (areaId) {
            query += ` AND bc.AreaId = @AreaId`;
            request.input('AreaId', sql.Int, areaId);
        }
        if (tipoHallazgo) {
            query += ` AND bc.TipoHallazgo = @TipoHallazgo`;
            request.input('TipoHallazgo', sql.NVarChar, tipoHallazgo);
        }
        if (fechaDesde) {
            query += ` AND bc.FechaHallazgo >= @FechaDesde`;
            request.input('FechaDesde', sql.Date, fechaDesde);
        }
        if (fechaHasta) {
            query += ` AND bc.FechaHallazgo <= @FechaHasta`;
            request.input('FechaHasta', sql.Date, fechaHasta);
        }

        query += ` ORDER BY bc.CreatedAt DESC`;

        const result = await request.query(query);
        res.json(result.recordset);
    } catch (error) {
        console.error('getBaseCapa error:', error);
        res.status(500).json({ message: 'Error al obtener registros de Base Capa' });
    }
};

export const getBaseCapaById = async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();

        const registroRes = await pool.request()
            .input('Id', sql.Int, id)
            .query(`
                SELECT bc.*, a.Nombre AS AreaNombre, u.Name AS ResponsableNombre,
                       uc.Name AS CreatedByNombre
                FROM PQRS_BaseCapa bc
                LEFT JOIN PQRS_Areas a ON bc.AreaId = a.Id
                LEFT JOIN PQRS_Users u ON bc.ResponsableUserId = u.Id
                LEFT JOIN PQRS_Users uc ON bc.CreatedByUserId = uc.Id
                WHERE bc.Id = @Id AND bc.IsActive = 1
            `);

        if (registroRes.recordset.length === 0) {
            return res.status(404).json({ message: 'Registro no encontrado' });
        }

        const adjuntosRes = await pool.request()
            .input('Id', sql.Int, id)
            .query(`
                SELECT adj.Id, adj.FileName, adj.StoredName, adj.MimeType, adj.FileSize, adj.CreatedAt,
                       u.Name AS UploadedByName
                FROM PQRS_BaseCapaAdjuntos adj
                LEFT JOIN PQRS_Users u ON adj.UploadedByUserId = u.Id
                WHERE adj.BaseCapaId = @Id
                ORDER BY adj.CreatedAt ASC
            `);

        const seguimientosRes = await pool.request()
            .input('Id', sql.Int, id)
            .query(`
                SELECT s.Id, s.Comentario, s.AvanceAnterior, s.AvanceNuevo,
                       s.FechaSeguimiento, s.CreatedAt, u.Name AS CreadoPorNombre
                FROM PQRS_BaseCapaSeguimientos s
                LEFT JOIN PQRS_Users u ON s.CreatedByUserId = u.Id
                WHERE s.BaseCapaId = @Id
                ORDER BY s.CreatedAt DESC
            `);

        res.json({
            registro: registroRes.recordset[0],
            adjuntos: adjuntosRes.recordset,
            seguimientos: seguimientosRes.recordset
        });
    } catch (error) {
        console.error('getBaseCapaById error:', error);
        res.status(500).json({ message: 'Error al obtener detalle' });
    }
};

export const createBaseCapa = async (req, res) => {
    try {
        const {
            NumeroAuditoria, TipoHallazgo, Criterio, Auditor,
            Causa, CausaRaiz, Descripcion, AccionCorrectiva,
            AreaId, ResponsableUserId, Avance, Estado,
            FechaHallazgo, FechaCompromiso
        } = req.body;

        if (!Causa) return res.status(400).json({ message: 'La causa es obligatoria' });
        if (!Descripcion) return res.status(400).json({ message: 'La descripción es obligatoria' });
        if (!ResponsableUserId) return res.status(400).json({ message: 'El responsable es obligatorio' });

        const pool = await connectDB();
        const result = await pool.request()
            .input('NumeroAuditoria', sql.NVarChar, NumeroAuditoria || null)
            .input('TipoHallazgo', sql.NVarChar, TipoHallazgo || 'No Conformidad')
            .input('Criterio', sql.NVarChar, Criterio || null)
            .input('Auditor', sql.NVarChar, Auditor || null)
            .input('Causa', sql.NVarChar, Causa)
            .input('CausaRaiz', sql.NVarChar, CausaRaiz || null)
            .input('Descripcion', sql.NVarChar, Descripcion)
            .input('AccionCorrectiva', sql.NVarChar, AccionCorrectiva || null)
            .input('AreaId', sql.Int, AreaId || null)
            .input('ResponsableUserId', sql.Int, parseInt(ResponsableUserId))
            .input('Avance', sql.Int, parseInt(Avance) || 0)
            .input('Estado', sql.NVarChar, Estado || 'Abierto')
            .input('FechaHallazgo', sql.Date, FechaHallazgo || null)
            .input('FechaCompromiso', sql.Date, FechaCompromiso || null)
            .input('CreatedByUserId', sql.Int, req.user.userId)
            .query(`
                INSERT INTO PQRS_BaseCapa
                  (NumeroAuditoria, TipoHallazgo, Criterio, Auditor, Causa, CausaRaiz,
                   Descripcion, AccionCorrectiva, AreaId, ResponsableUserId, Avance, Estado,
                   FechaHallazgo, FechaCompromiso, CreatedByUserId)
                OUTPUT INSERTED.Id
                VALUES
                  (@NumeroAuditoria, @TipoHallazgo, @Criterio, @Auditor, @Causa, @CausaRaiz,
                   @Descripcion, @AccionCorrectiva, @AreaId, @ResponsableUserId, @Avance, @Estado,
                   @FechaHallazgo, @FechaCompromiso, @CreatedByUserId)
            `);

        const baseCapaId = result.recordset[0].Id;

        if (req.files && req.files.length > 0) {
            const containerClient = getBlobContainerClient();
            await containerClient.createIfNotExists({ access: 'blob' });

            for (const file of req.files) {
                const storedName = `base-capa/${baseCapaId}/${crypto.randomUUID()}-${file.originalname}`;
                const blockBlobClient = containerClient.getBlockBlobClient(storedName);
                await blockBlobClient.uploadData(file.buffer, {
                    blobHTTPHeaders: { blobContentType: file.mimetype }
                });
                await pool.request()
                    .input('BaseCapaId', sql.Int, baseCapaId)
                    .input('UploadedByUserId', sql.Int, req.user.userId)
                    .input('FileName', sql.NVarChar, file.originalname)
                    .input('StoredName', sql.NVarChar, storedName)
                    .input('MimeType', sql.NVarChar, file.mimetype)
                    .input('FileSize', sql.Int, file.size)
                    .query(`
                        INSERT INTO PQRS_BaseCapaAdjuntos (BaseCapaId, UploadedByUserId, FileName, StoredName, MimeType, FileSize)
                        VALUES (@BaseCapaId, @UploadedByUserId, @FileName, @StoredName, @MimeType, @FileSize)
                    `);
            }
        }

        res.status(201).json({ message: 'Registro creado exitosamente', baseCapaId });
    } catch (error) {
        console.error('createBaseCapa error:', error);
        res.status(500).json({ message: 'Error al crear el registro' });
    }
};

export const updateBaseCapa = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            NumeroAuditoria, TipoHallazgo, Criterio, Auditor,
            Causa, CausaRaiz, Descripcion, AccionCorrectiva,
            AreaId, ResponsableUserId, Avance, Estado,
            FechaHallazgo, FechaCompromiso, FechaCierreReal
        } = req.body;

        if (!Causa) return res.status(400).json({ message: 'La causa es obligatoria' });
        if (!Descripcion) return res.status(400).json({ message: 'La descripción es obligatoria' });
        if (!ResponsableUserId) return res.status(400).json({ message: 'El responsable es obligatorio' });

        const pool = await connectDB();

        const check = await pool.request()
            .input('Id', sql.Int, id)
            .query('SELECT Id FROM PQRS_BaseCapa WHERE Id = @Id AND IsActive = 1');
        if (check.recordset.length === 0) {
            return res.status(404).json({ message: 'Registro no encontrado' });
        }

        await pool.request()
            .input('Id', sql.Int, id)
            .input('NumeroAuditoria', sql.NVarChar, NumeroAuditoria || null)
            .input('TipoHallazgo', sql.NVarChar, TipoHallazgo || 'No Conformidad')
            .input('Criterio', sql.NVarChar, Criterio || null)
            .input('Auditor', sql.NVarChar, Auditor || null)
            .input('Causa', sql.NVarChar, Causa)
            .input('CausaRaiz', sql.NVarChar, CausaRaiz || null)
            .input('Descripcion', sql.NVarChar, Descripcion)
            .input('AccionCorrectiva', sql.NVarChar, AccionCorrectiva || null)
            .input('AreaId', sql.Int, AreaId || null)
            .input('ResponsableUserId', sql.Int, parseInt(ResponsableUserId))
            .input('Avance', sql.Int, parseInt(Avance) || 0)
            .input('Estado', sql.NVarChar, Estado || 'Abierto')
            .input('FechaHallazgo', sql.Date, FechaHallazgo || null)
            .input('FechaCompromiso', sql.Date, FechaCompromiso || null)
            .input('FechaCierreReal', sql.Date, FechaCierreReal || null)
            .query(`
                UPDATE PQRS_BaseCapa
                SET NumeroAuditoria=@NumeroAuditoria, TipoHallazgo=@TipoHallazgo, Criterio=@Criterio,
                    Auditor=@Auditor, Causa=@Causa, CausaRaiz=@CausaRaiz, Descripcion=@Descripcion,
                    AccionCorrectiva=@AccionCorrectiva, AreaId=@AreaId, ResponsableUserId=@ResponsableUserId,
                    Avance=@Avance, Estado=@Estado, FechaHallazgo=@FechaHallazgo,
                    FechaCompromiso=@FechaCompromiso, FechaCierreReal=@FechaCierreReal,
                    UpdatedAt=GETDATE()
                WHERE Id=@Id
            `);

        res.json({ message: 'Registro actualizado correctamente' });
    } catch (error) {
        console.error('updateBaseCapa error:', error);
        res.status(500).json({ message: 'Error al actualizar el registro' });
    }
};

export const deleteBaseCapa = async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();
        await pool.request()
            .input('Id', sql.Int, id)
            .query('UPDATE PQRS_BaseCapa SET IsActive=0, UpdatedAt=GETDATE() WHERE Id=@Id');
        res.json({ message: 'Registro eliminado correctamente' });
    } catch (error) {
        console.error('deleteBaseCapa error:', error);
        res.status(500).json({ message: 'Error al eliminar el registro' });
    }
};

export const getAdjuntoUrl = async (req, res) => {
    try {
        const { adjuntoId } = req.params;
        const pool = await connectDB();

        const result = await pool.request()
            .input('Id', sql.Int, adjuntoId)
            .query('SELECT StoredName, FileName, MimeType FROM PQRS_BaseCapaAdjuntos WHERE Id = @Id');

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

export const deleteAdjunto = async (req, res) => {
    try {
        const { adjuntoId } = req.params;
        const pool = await connectDB();

        const result = await pool.request()
            .input('Id', sql.Int, adjuntoId)
            .query('SELECT StoredName FROM PQRS_BaseCapaAdjuntos WHERE Id = @Id');

        if (result.recordset.length === 0) {
            return res.status(404).json({ message: 'Adjunto no encontrado' });
        }

        const { StoredName } = result.recordset[0];
        try {
            const containerClient = getBlobContainerClient();
            await containerClient.getBlockBlobClient(StoredName).delete();
        } catch (blobErr) {
            console.warn('Blob delete warning:', blobErr.message);
        }

        await pool.request()
            .input('Id', sql.Int, adjuntoId)
            .query('DELETE FROM PQRS_BaseCapaAdjuntos WHERE Id = @Id');

        res.json({ message: 'Adjunto eliminado' });
    } catch (error) {
        console.error('deleteAdjunto error:', error);
        res.status(500).json({ message: 'Error al eliminar el adjunto' });
    }
};

export const uploadAdjuntos = async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();

        const check = await pool.request()
            .input('Id', sql.Int, id)
            .query('SELECT Id FROM PQRS_BaseCapa WHERE Id = @Id AND IsActive = 1');
        if (check.recordset.length === 0) {
            return res.status(404).json({ message: 'Registro no encontrado' });
        }

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ message: 'No se enviaron archivos' });
        }

        const containerClient = getBlobContainerClient();
        await containerClient.createIfNotExists({ access: 'blob' });

        for (const file of req.files) {
            const storedName = `base-capa/${id}/${crypto.randomUUID()}-${file.originalname}`;
            const blockBlobClient = containerClient.getBlockBlobClient(storedName);
            await blockBlobClient.uploadData(file.buffer, {
                blobHTTPHeaders: { blobContentType: file.mimetype }
            });
            await pool.request()
                .input('BaseCapaId', sql.Int, id)
                .input('UploadedByUserId', sql.Int, req.user.userId)
                .input('FileName', sql.NVarChar, file.originalname)
                .input('StoredName', sql.NVarChar, storedName)
                .input('MimeType', sql.NVarChar, file.mimetype)
                .input('FileSize', sql.Int, file.size)
                .query(`
                    INSERT INTO PQRS_BaseCapaAdjuntos (BaseCapaId, UploadedByUserId, FileName, StoredName, MimeType, FileSize)
                    VALUES (@BaseCapaId, @UploadedByUserId, @FileName, @StoredName, @MimeType, @FileSize)
                `);
        }

        res.status(201).json({ message: 'Adjuntos subidos correctamente' });
    } catch (error) {
        console.error('uploadAdjuntos error:', error);
        res.status(500).json({ message: 'Error al subir adjuntos' });
    }
};

export const getSeguimientos = async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await connectDB();
        const result = await pool.request()
            .input('Id', sql.Int, id)
            .query(`
                SELECT s.Id, s.Comentario, s.AvanceAnterior, s.AvanceNuevo,
                       s.FechaSeguimiento, s.CreatedAt, u.Name AS CreadoPorNombre
                FROM PQRS_BaseCapaSeguimientos s
                LEFT JOIN PQRS_Users u ON s.CreatedByUserId = u.Id
                WHERE s.BaseCapaId = @Id
                ORDER BY s.CreatedAt DESC
            `);
        res.json(result.recordset);
    } catch (error) {
        console.error('getSeguimientos error:', error);
        res.status(500).json({ message: 'Error al obtener seguimientos' });
    }
};

export const createSeguimiento = async (req, res) => {
    try {
        const { id } = req.params;
        const { Comentario, AvanceNuevo, FechaSeguimiento } = req.body;

        if (!Comentario) return res.status(400).json({ message: 'El comentario es obligatorio' });
        if (AvanceNuevo === undefined || AvanceNuevo === null) {
            return res.status(400).json({ message: 'El avance es obligatorio' });
        }
        if (!FechaSeguimiento) return res.status(400).json({ message: 'La fecha de seguimiento es obligatoria' });

        const pool = await connectDB();

        const check = await pool.request()
            .input('Id', sql.Int, id)
            .query('SELECT Avance FROM PQRS_BaseCapa WHERE Id = @Id AND IsActive = 1');
        if (check.recordset.length === 0) {
            return res.status(404).json({ message: 'Registro no encontrado' });
        }

        const avanceAnterior = check.recordset[0].Avance;
        const avanceNuevo = parseInt(AvanceNuevo);

        const seguimientoRes = await pool.request()
            .input('BaseCapaId', sql.Int, id)
            .input('Comentario', sql.NVarChar, Comentario)
            .input('AvanceAnterior', sql.Int, avanceAnterior)
            .input('AvanceNuevo', sql.Int, avanceNuevo)
            .input('FechaSeguimiento', sql.Date, FechaSeguimiento)
            .input('CreatedByUserId', sql.Int, req.user.userId)
            .query(`
                INSERT INTO PQRS_BaseCapaSeguimientos
                  (BaseCapaId, Comentario, AvanceAnterior, AvanceNuevo, FechaSeguimiento, CreatedByUserId)
                OUTPUT INSERTED.Id
                VALUES (@BaseCapaId, @Comentario, @AvanceAnterior, @AvanceNuevo, @FechaSeguimiento, @CreatedByUserId)
            `);

        const nuevoSeguimientoId = seguimientoRes.recordset[0].Id;

        const nuevoEstado = avanceNuevo >= 100 ? 'Cerrado' : (avanceNuevo > 0 ? 'En Progreso' : 'Abierto');
        const fechaCierreReal = avanceNuevo >= 100 ? new Date().toISOString().split('T')[0] : null;

        await pool.request()
            .input('Id', sql.Int, id)
            .input('Avance', sql.Int, avanceNuevo)
            .input('Estado', sql.NVarChar, nuevoEstado)
            .input('FechaCierreReal', sql.Date, fechaCierreReal)
            .input('UltimoSeguimientoId', sql.Int, nuevoSeguimientoId)
            .query(`
                UPDATE PQRS_BaseCapa
                SET Avance = @Avance,
                    Estado = @Estado,
                    FechaCierreReal = @FechaCierreReal,
                    UltimoSeguimientoId = @UltimoSeguimientoId,
                    UpdatedAt = GETDATE()
                WHERE Id = @Id
            `);

        res.status(201).json({ message: 'Seguimiento agregado', seguimientoId: nuevoSeguimientoId });
    } catch (error) {
        console.error('createSeguimiento error:', error);
        res.status(500).json({ message: 'Error al crear el seguimiento' });
    }
};
