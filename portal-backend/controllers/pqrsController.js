import { sql, connectDB } from '../config/db.js';
import { BlobServiceClient, BlobSASPermissions } from '@azure/storage-blob';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { enviarWebhookPQRS } from '../utils/webhook.js';
dotenv.config();

const getBlobContainerClient = () => {
    const blobServiceClient = BlobServiceClient.fromConnectionString(
        process.env.AZURE_STORAGE_CONNECTION_STRING
    );
    return blobServiceClient.getContainerClient(
        process.env.AZURE_PQRS_CONTAINER || 'pqrs-attachments'
    );
};

// Datos de quien radico el ticket en el portal. El aviso de cierre va dirigido
// a esa persona, no a quien ejecuta el cierre.
const datosCreador = async (pool, ticketId) => {
    try {
        const r = await pool.request()
            .input('Id', sql.INT, ticketId)
            .query(`
        SELECT u.Email, u.Name
        FROM PQRS_Tickets t
        INNER JOIN PQRS_Users u ON t.CreatedByUserId = u.Id
        WHERE t.Id = @Id
      `);
        return r.recordset[0] || null;
    } catch (e) {
        console.error('[webhook] No se pudo resolver el creador del ticket:', e.message);
        return null;
    }
};

export const createPqrs = async (req, res) => {
    try {
        const {
            Tipo, Prioridad = 'Media', Titulo, Descripcion,
            Cliente_Nombre = null, Cliente_Documento = null, OrdenCompra = null, NumeroFactura = null,
            LoteProduccion = null, AreaDetecta = null, OrdenProduccion = null,
            TipoSolicitudId = null, ValorReclamo = null, DocumentoTrazabilidad = null,
            ReferenciaId = null, Marca = null
        } = req.body;
        const userId = req.user.userId;

        if (!Tipo || !Titulo || !Descripcion) {
            return res.status(400).json({ message: 'Tipo, Titulo y Descripcion son obligatorios' });
        }
        if (!TipoSolicitudId) {
            return res.status(400).json({ message: 'El Tipo de Solicitud es obligatorio' });
        }
        if (!ReferenciaId) {
            return res.status(400).json({ message: 'El Ítem (Referencia) es obligatorio' });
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
            .input('NumeroFactura', sql.NVARCHAR, NumeroFactura)
            .input('LoteProduccion', sql.NVARCHAR, LoteProduccion)
            .input('AreaDetecta', sql.NVARCHAR, AreaDetecta)
            .input('OrdenProduccion', sql.NVARCHAR, OrdenProduccion)
            .input('TipoSolicitudId', sql.INT, parseInt(TipoSolicitudId) || null)
            .input('ValorReclamo', sql.Decimal(18, 2), ValorReclamo ? parseFloat(ValorReclamo) : null)
            .input('DocumentoTrazabilidad', sql.NVARCHAR, DocumentoTrazabilidad || null)
            .input('ReferenciaId', sql.INT, parseInt(ReferenciaId))
            .input('Marca', sql.NVARCHAR, Marca?.trim() || null)
            .input('CreatedByUserId', sql.INT, userId)
            .query(`
        INSERT INTO PQRS_Tickets (Tipo, Prioridad, Titulo, Descripcion, Cliente_Nombre, Cliente_Documento, OrdenCompra, NumeroFactura, LoteProduccion, AreaDetecta, OrdenProduccion, TipoSolicitudId, ValorReclamo, DocumentoTrazabilidad, ReferenciaId, Marca, CreatedByUserId, Consecutivo)
        OUTPUT INSERTED.Id, INSERTED.Consecutivo
        SELECT @Tipo, @Prioridad, @Titulo, @Descripcion, @Cliente_Nombre, @Cliente_Documento, @OrdenCompra, @NumeroFactura, @LoteProduccion, @AreaDetecta, @OrdenProduccion, @TipoSolicitudId, @ValorReclamo, @DocumentoTrazabilidad, @ReferenciaId, @Marca, @CreatedByUserId,
               ISNULL(MAX(t.Consecutivo), 0) + 1
        FROM PQRS_Tickets t WITH (UPDLOCK, HOLDLOCK)
        WHERE t.Tipo = @Tipo
      `);

        const ticketId = result.recordset[0].Id;
        const consecutivo = result.recordset[0].Consecutivo;
        const codigo = `${Tipo === 'Interna' ? 'INT' : 'EXT'}-${String(consecutivo).padStart(3, '0')}`;

        // Log in history
        const historyResult = await pool.request()
            .input('TicketId', sql.INT, ticketId)
            .input('UserId', sql.INT, userId)
            .input('ActionType', sql.NVARCHAR, 'Creación')
            .input('Comment', sql.NVARCHAR, 'Ticket creado en sistema.')
            .query(`
        INSERT INTO PQRS_History (TicketId, UserId, ActionType, Comment)
        OUTPUT INSERTED.Id
        VALUES (@TicketId, @UserId, @ActionType, @Comment)
      `);
        const historyId = historyResult.recordset[0].Id;

        // Upload attachments to Azure Blob if any
        if (req.files && req.files.length > 0) {
            const containerClient = getBlobContainerClient();
            // Ensure container exists
            await containerClient.createIfNotExists({ access: 'blob' });

            for (const file of req.files) {
                const storedName = `${ticketId}/${crypto.randomUUID()}-${file.originalname}`;
                const blockBlobClient = containerClient.getBlockBlobClient(storedName);

                await blockBlobClient.uploadData(file.buffer, {
                    blobHTTPHeaders: { blobContentType: file.mimetype }
                });

                await pool.request()
                    .input('TicketId', sql.INT, ticketId)
                    .input('UploadedByUserId', sql.INT, userId)
                    .input('FileName', sql.NVARCHAR, file.originalname)
                    .input('StoredName', sql.NVARCHAR, storedName)
                    .input('MimeType', sql.NVARCHAR, file.mimetype)
                    .input('FileSize', sql.INT, file.size)
                    .input('HistoryId', sql.INT, historyId)
                    .query(`
            INSERT INTO PQRS_Attachments (TicketId, UploadedByUserId, FileName, StoredName, MimeType, FileSize, HistoryId)
            VALUES (@TicketId, @UploadedByUserId, @FileName, @StoredName, @MimeType, @FileSize, @HistoryId)
          `);
            }
        }

        // Fire-and-forget — SIN await para no bloquear la respuesta al cliente
        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:4000';
        enviarWebhookPQRS({
            email_creador:  req.user.email,
            nombre_creador: req.user.name || '',
            email_actor:    req.user.email,
            nombre_actor:   req.user.name || '',
            titulo:        Titulo,
            cliente:       Tipo === 'Externa' ? (Cliente_Nombre || '') : (AreaDetecta || ''),
            descripcion:   Descripcion,
            link:          `${frontendUrl}/?ticket=${ticketId}`,
            tipo:          Tipo,
            id:            ticketId,
            metodo:        'Creacion',
        });

        res.status(201).json({ message: `PQRS ${codigo} creada exitosamente`, ticketId, consecutivo, codigo });
    } catch (error) {
        console.error('Error creating PQRS:', error);
        res.status(500).json({ message: 'Error al crear la PQRS' });
    }
};

export const getPqrsList = async (req, res) => {
    try {
        const { tipo, estado } = req.query;
        const pool = await connectDB();
        const request = pool.request();

        let sqlQuery = `
      SELECT t.*, u.Name as CreatedByName, a.Name as AssignedToName, r.Nombre as ReferenciaNombre,
             md.Nombre as MotivoDetalleNombre, mm.Nombre as MotivoMaestroNombre,
             ts.Nombre as TipoSolicitudNombre
      FROM PQRS_Tickets t
      LEFT JOIN PQRS_TiposSolicitud ts ON t.TipoSolicitudId = ts.Id
      LEFT JOIN PQRS_Users u ON t.CreatedByUserId = u.Id
      LEFT JOIN PQRS_Users a ON t.AssignedToUserId = a.Id
      LEFT JOIN PQRS_Referencias r ON t.ReferenciaId = r.Id
      LEFT JOIN PQRS_MotivosDetalle md ON t.MotivoDetalleId = md.Id
      LEFT JOIN PQRS_MotivosMaestros mm ON md.MotivoMaestroId = mm.Id
      WHERE 1=1
    `;

        // El Operador solo ve lo que el mismo creo, SALVO que un administrador le
        // haya concedido el modulo de esa seccion: conceder "PQRS Externas" debe
        // significar que ve las PQRS externas, no una pantalla vacia.
        if (req.user.roleId === 5) {
            const modules = typeof req.user.modules === 'string'
                ? req.user.modules.split(',').map(m => m.trim())
                : (req.user.modules || []);

            const puedeVerTodo =
                (tipo === 'Externa' && modules.includes('pqrs_externas')) ||
                (tipo === 'Interna' && modules.includes('pqrs_internas')) ||
                (!tipo && modules.includes('dashboard'));

            if (!puedeVerTodo) {
                sqlQuery += ` AND t.CreatedByUserId = @UserId `;
                request.input('UserId', sql.INT, req.user.userId);
            }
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
        SELECT t.*, u.Name as CreatedByName, a.Name as AssignedToName, r.Nombre as ReferenciaNombre,
               md.Nombre as MotivoDetalleNombre, mm.Nombre as MotivoMaestroNombre,
               ts.Nombre as TipoSolicitudNombre
        FROM PQRS_Tickets t
        LEFT JOIN PQRS_TiposSolicitud ts ON t.TipoSolicitudId = ts.Id
        LEFT JOIN PQRS_Users u ON t.CreatedByUserId = u.Id
        LEFT JOIN PQRS_Users a ON t.AssignedToUserId = a.Id
        LEFT JOIN PQRS_Referencias r ON t.ReferenciaId = r.Id
        LEFT JOIN PQRS_MotivosDetalle md ON t.MotivoDetalleId = md.Id
        LEFT JOIN PQRS_MotivosMaestros mm ON md.MotivoMaestroId = mm.Id
        WHERE t.Id = @Id
      `);

        if (ticketRes.recordset.length === 0) {
            return res.status(404).json({ message: 'Ticket no encontrado' });
        }

        const historyRes = await pool.request()
            .input('Id', sql.INT, id)
            .query(`
        SELECT h.*, u.Name as UserName, u.Email,
               DATEDIFF(MINUTE, h.CreatedAt, GETDATE()) AS MinutosDesdeCreacion
        FROM PQRS_History h
        JOIN PQRS_Users u ON h.UserId = u.Id
        WHERE h.TicketId = @Id
        ORDER BY h.CreatedAt ASC
      `);

        const attachmentsRes = await pool.request()
            .input('Id', sql.INT, id)
            .query(`
        SELECT a.Id, a.FileName, a.StoredName, a.MimeType, a.FileSize, a.CreatedAt, a.HistoryId, u.Name as UploadedByName
        FROM PQRS_Attachments a
        JOIN PQRS_Users u ON a.UploadedByUserId = u.Id
        WHERE a.TicketId = @Id
        ORDER BY a.CreatedAt ASC
      `);

        res.json({
            ticket: ticketRes.recordset[0],
            history: historyRes.recordset,
            attachments: attachmentsRes.recordset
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

        const checkItem = await pool.request().input('Id', sql.INT, id).query('SELECT Estado, Tipo, Titulo, Descripcion, Cliente_Nombre, AreaDetecta FROM PQRS_Tickets WHERE Id = @Id');
        if (checkItem.recordset.length === 0) return res.status(404).json({ message: 'Ticket no encontrado' });
        const ticketData = checkItem.recordset[0];

        let ClosedAtQuery = '';
        if (Estado === 'Cerrado') {
            ClosedAtQuery = ', ClosedAt = GETDATE()';
        }

        await pool.request()
            .input('Estado', sql.NVARCHAR, Estado)
            .input('Id', sql.INT, id)
            .query(`UPDATE PQRS_Tickets SET Estado = @Estado, UpdatedAt = GETDATE() ${ClosedAtQuery} WHERE Id = @Id`);

        await pool.request()
            .input('TicketId', sql.INT, id)
            .input('UserId', sql.INT, userId)
            .input('ActionType', sql.NVARCHAR, 'Cambio de Estado')
            .input('Comment', sql.NVARCHAR, Comment || `Cambio de estado a: ${Estado}`)
            .query(`
        INSERT INTO PQRS_History (TicketId, UserId, ActionType, Comment)
        VALUES (@TicketId, @UserId, @ActionType, @Comment)
      `);

        // Solo se avisa al CERRAR el ticket: los demas cambios de estado son
        // tramite interno y no ameritan correo. El aviso va dirigido a quien
        // radico la PQRS, no a quien ejecuta el cierre.
        if (Estado === 'Cerrado') {
            const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:4000';
            const creador = await datosCreador(pool, id);

            // Fire-and-forget webhook — SIN await
            enviarWebhookPQRS({
                email_creador:  creador?.Email || req.user.email,
                nombre_creador: creador?.Name || '',
                email_actor:    req.user.email,
                nombre_actor:   req.user.name || '',
                titulo:         ticketData.Titulo,
                cliente:        ticketData.Tipo === 'Externa' ? (ticketData.Cliente_Nombre || '') : (ticketData.AreaDetecta || ''),
                descripcion:    ticketData.Descripcion,
                link:           `${frontendUrl}/?ticket=${id}`,
                tipo:           ticketData.Tipo,
                id:             parseInt(id),
                metodo:         'CambioEstado',
                estado_nuevo:   Estado,
                es_cierre:      true,
            });
        }

        res.json({ message: 'Estado actualizado correctamente' });
    } catch (error) {
        console.error('Error updating status:', error);
        res.status(500).json({ message: 'Error al actualizar el ticket' });
    }
};

export const updateMotivoDetalle = async (req, res) => {
    try {
        const { id } = req.params;
        const { MotivoDetalleId } = req.body;
        const userId = req.user.userId;

        const pool = await connectDB();
        const check = await pool.request().input('Id', sql.INT, id).query('SELECT Id FROM PQRS_Tickets WHERE Id = @Id');
        if (check.recordset.length === 0) return res.status(404).json({ message: 'Ticket no encontrado' });

        await pool.request()
            .input('MotivoDetalleId', sql.INT, MotivoDetalleId || null)
            .input('Id', sql.INT, id)
            .query(`UPDATE PQRS_Tickets SET MotivoDetalleId = @MotivoDetalleId, UpdatedAt = GETDATE() WHERE Id = @Id`);

        await pool.request()
            .input('TicketId', sql.INT, id)
            .input('UserId', sql.INT, userId)
            .input('ActionType', sql.NVARCHAR, 'Motivo Asignado')
            .input('Comment', sql.NVARCHAR, MotivoDetalleId ? `Motivo detalle actualizado (Id: ${MotivoDetalleId})` : 'Motivo detalle removido')
            .query(`INSERT INTO PQRS_History (TicketId, UserId, ActionType, Comment) VALUES (@TicketId, @UserId, @ActionType, @Comment)`);

        res.json({ message: 'Motivo actualizado correctamente' });
    } catch (error) {
        console.error('Error updating motivo:', error);
        res.status(500).json({ message: 'Error al actualizar el motivo' });
    }
};

// Corrige el Tipo de Solicitud de un ticket (solo Admin, ver pqrsRoutes.js).
// Sirve cuando quien lo creo eligio un tipo equivocado; queda en el historial.
export const updateTipoSolicitud = async (req, res) => {
    try {
        const { id } = req.params;
        const tipoId = parseInt(req.body.TipoSolicitudId);
        if (!tipoId) return res.status(400).json({ message: 'El Tipo de Solicitud es obligatorio' });

        const pool = await connectDB();
        const check = await pool.request().input('Id', sql.INT, id).query(`
            SELECT t.Id, ts.Nombre as Anterior
            FROM PQRS_Tickets t
            LEFT JOIN PQRS_TiposSolicitud ts ON t.TipoSolicitudId = ts.Id
            WHERE t.Id = @Id`);
        if (check.recordset.length === 0) return res.status(404).json({ message: 'Ticket no encontrado' });

        const tipo = await pool.request().input('TipoId', sql.INT, tipoId)
            .query('SELECT Nombre FROM PQRS_TiposSolicitud WHERE Id = @TipoId AND IsActive = 1');
        if (tipo.recordset.length === 0) return res.status(400).json({ message: 'Tipo de Solicitud invalido' });

        const anterior = check.recordset[0].Anterior || 'Sin tipo';
        const nuevo = tipo.recordset[0].Nombre;

        await pool.request()
            .input('TipoId', sql.INT, tipoId)
            .input('Id', sql.INT, id)
            .query('UPDATE PQRS_Tickets SET TipoSolicitudId = @TipoId, UpdatedAt = GETDATE() WHERE Id = @Id');

        await pool.request()
            .input('TicketId', sql.INT, id)
            .input('UserId', sql.INT, req.user.userId)
            .input('ActionType', sql.NVARCHAR, 'Tipo Solicitud')
            .input('Comment', sql.NVARCHAR, `Tipo de solicitud cambiado de "${anterior}" a "${nuevo}"`)
            .query('INSERT INTO PQRS_History (TicketId, UserId, ActionType, Comment) VALUES (@TicketId, @UserId, @ActionType, @Comment)');

        res.json({ message: 'Tipo de solicitud actualizado', TipoSolicitudId: tipoId, TipoSolicitudNombre: nuevo });
    } catch (error) {
        console.error('Error updating tipo solicitud:', error);
        res.status(500).json({ message: 'Error al actualizar el tipo de solicitud' });
    }
};

export const addComment = async (req, res) => {
    try {
        const { id } = req.params;
        const { Comment } = req.body;
        const userId = req.user.userId;

        const hasFiles = req.files && req.files.length > 0;
        if (!Comment && !hasFiles) {
            return res.status(400).json({ message: 'El comentario no puede estar vacío' });
        }

        const pool = await connectDB();

        const ticketInfo = await pool.request()
            .input('Id', sql.INT, id)
            .query('SELECT Tipo, Titulo, Descripcion, Cliente_Nombre, AreaDetecta FROM PQRS_Tickets WHERE Id = @Id');
        if (ticketInfo.recordset.length === 0) {
            return res.status(404).json({ message: 'Ticket no encontrado' });
        }
        const ticket = ticketInfo.recordset[0];

        const historyResult = await pool.request()
            .input('TicketId', sql.INT, id)
            .input('UserId', sql.INT, userId)
            .input('ActionType', sql.NVARCHAR, 'Comentario')
            .input('Comment', sql.NVARCHAR, Comment || '')
            .query(`
        INSERT INTO PQRS_History (TicketId, UserId, ActionType, Comment)
        OUTPUT INSERTED.Id
        VALUES (@TicketId, @UserId, @ActionType, @Comment)
      `);
        const historyId = historyResult.recordset[0].Id;

        // Upload adjuntos al comentario si existen
        if (hasFiles) {
            const containerClient = getBlobContainerClient();
            await containerClient.createIfNotExists({ access: 'blob' });

            for (const file of req.files) {
                const storedName = `${id}/${crypto.randomUUID()}-${file.originalname}`;
                const blockBlobClient = containerClient.getBlockBlobClient(storedName);

                await blockBlobClient.uploadData(file.buffer, {
                    blobHTTPHeaders: { blobContentType: file.mimetype }
                });

                await pool.request()
                    .input('TicketId', sql.INT, id)
                    .input('UploadedByUserId', sql.INT, userId)
                    .input('FileName', sql.NVARCHAR, file.originalname)
                    .input('StoredName', sql.NVARCHAR, storedName)
                    .input('MimeType', sql.NVARCHAR, file.mimetype)
                    .input('FileSize', sql.INT, file.size)
                    .input('HistoryId', sql.INT, historyId)
                    .query(`
            INSERT INTO PQRS_Attachments (TicketId, UploadedByUserId, FileName, StoredName, MimeType, FileSize, HistoryId)
            VALUES (@TicketId, @UploadedByUserId, @FileName, @StoredName, @MimeType, @FileSize, @HistoryId)
          `);
            }
        }

        // Sin aviso por correo: un comentario es seguimiento del caso y generaba
        // un correo por cada intervencion.

        res.json({ message: 'Comentario agregado' });
    } catch (error) {
        console.error('Error adding comment:', error);
        res.status(500).json({ message: 'Error al agregar comentario' });
    }
};

// GET /api/pqrs/attachments/:id/raw
// Sirve el archivo desde el propio portal en vez de una URL de Azure. Se usa al
// generar el PDF en el navegador: si la imagen viniera de otro dominio, el
// lienzo quedaria contaminado y html2canvas no podria dibujarla.
export const getAttachmentRaw = async (req, res) => {
    try {
        const pool = await connectDB();
        const r = await pool.request()
            .input('Id', sql.INT, req.params.id)
            .query(`SELECT StoredName, MimeType, FileName FROM PQRS_Attachments WHERE Id = @Id`);

        if (r.recordset.length === 0) {
            return res.status(404).json({ message: 'Adjunto no encontrado' });
        }
        const { StoredName, MimeType } = r.recordset[0];

        const blob = getBlobContainerClient().getBlockBlobClient(StoredName);
        const descarga = await blob.download();

        res.setHeader('Content-Type', MimeType || 'application/octet-stream');
        res.setHeader('Cache-Control', 'private, max-age=300');
        descarga.readableStreamBody.pipe(res);
    } catch (error) {
        console.error('Error streaming attachment:', error);
        res.status(500).json({ message: 'Error al leer el adjunto' });
    }
};

export const getAttachmentUrls = async (req, res) => {
    try {
        const { ids } = req.body;
        if (!Array.isArray(ids) || ids.length === 0) {
            return res.status(400).json({ message: 'Se requiere un array de ids' });
        }

        const pool = await connectDB();
        const placeholders = ids.map((_, i) => `@id${i}`).join(',');
        const request = pool.request();
        ids.forEach((id, i) => request.input(`id${i}`, sql.INT, id));

        const result = await request.query(
            `SELECT Id, StoredName, FileName, MimeType FROM PQRS_Attachments WHERE Id IN (${placeholders})`
        );

        const containerClient = getBlobContainerClient();
        const expiresOn = new Date();
        expiresOn.setMinutes(expiresOn.getMinutes() + (parseInt(process.env.AZURE_SAS_EXPIRY_MIN) || 15));

        const urls = {};
        await Promise.all(result.recordset.map(async (row) => {
            const blockBlobClient = containerClient.getBlockBlobClient(row.StoredName);
            const sasUrl = await blockBlobClient.generateSasUrl({
                permissions: BlobSASPermissions.parse('r'),
                expiresOn
            });
            urls[row.Id] = { url: sasUrl, fileName: row.FileName, mimeType: row.MimeType };
        }));

        res.json({ urls });
    } catch (error) {
        console.error('Error getting batch attachment URLs:', error);
        res.status(500).json({ message: 'Error al obtener los adjuntos' });
    }
};

export const getAttachmentUrl = async (req, res) => {
    try {
        const { id } = req.params; // attachment id
        const pool = await connectDB();

        const result = await pool.request()
            .input('Id', sql.INT, id)
            .query('SELECT StoredName, FileName, MimeType FROM PQRS_Attachments WHERE Id = @Id');

        if (result.recordset.length === 0) {
            return res.status(404).json({ message: 'Adjunto no encontrado' });
        }

        const { StoredName, FileName, MimeType } = result.recordset[0];
        const containerClient = getBlobContainerClient();
        const blockBlobClient = containerClient.getBlockBlobClient(StoredName);

        // Generate SAS URL valid for 15 minutes
        const expiresOn = new Date();
        expiresOn.setMinutes(expiresOn.getMinutes() + (parseInt(process.env.AZURE_SAS_EXPIRY_MIN) || 15));

        const sasUrl = await blockBlobClient.generateSasUrl({
            permissions: BlobSASPermissions.parse('r'),
            expiresOn
        });

        res.json({ url: sasUrl, fileName: FileName, mimeType: MimeType });
    } catch (error) {
        console.error('Error getting attachment URL:', error);
        res.status(500).json({ message: 'Error al obtener el adjunto' });
    }
};

export const deleteHistoryRecord = async (req, res) => {
    try {
        const { historyId } = req.params;
        const userModules = req.user.modules || [];
        if (req.user.roleId !== 1 && !userModules.includes('eliminar_historial')) {
            return res.status(403).json({ message: 'No tienes permisos para eliminar registros del historial.' });
        }

        const pool = await connectDB();

        // Validate record exists and is a deletable type
        const record = await pool.request()
            .input('Id', sql.INT, historyId)
            .query('SELECT Id, ActionType FROM PQRS_History WHERE Id = @Id');

        if (record.recordset.length === 0) {
            return res.status(404).json({ message: 'Registro no encontrado.' });
        }
        if (record.recordset[0].ActionType !== 'Comentario') {
            return res.status(400).json({ message: 'Solo se pueden eliminar registros de tipo Comentario.' });
        }

        // Get associated attachments to delete from Azure
        const attachments = await pool.request()
            .input('HistoryId', sql.INT, historyId)
            .query('SELECT StoredName FROM PQRS_Attachments WHERE HistoryId = @HistoryId');

        // Delete blobs from Azure
        if (attachments.recordset.length > 0) {
            const containerClient = getBlobContainerClient();
            for (const att of attachments.recordset) {
                try {
                    await containerClient.getBlockBlobClient(att.StoredName).deleteIfExists();
                } catch (e) {
                    console.error('Error deleting blob:', att.StoredName, e);
                }
            }
        }

        // Delete attachments from DB
        await pool.request()
            .input('HistoryId', sql.INT, historyId)
            .query('DELETE FROM PQRS_Attachments WHERE HistoryId = @HistoryId');

        // Delete history record
        await pool.request()
            .input('Id', sql.INT, historyId)
            .query('DELETE FROM PQRS_History WHERE Id = @Id');

        res.json({ message: 'Registro eliminado correctamente.' });
    } catch (error) {
        console.error('Error deleting history record:', error);
        res.status(500).json({ message: 'Error al eliminar el registro.' });
    }
};

// Ventana durante la cual el autor puede corregir su propio comentario.
// Pasada la hora el historial queda fijo: es la bitacora del caso.
export const COMMENT_EDIT_WINDOW_MIN = 60;

export const updateHistoryComment = async (req, res) => {
    try {
        const { historyId } = req.params;
        const { Comment } = req.body;

        if (!Comment || !Comment.trim()) {
            return res.status(400).json({ message: 'El comentario no puede estar vacio.' });
        }

        const pool = await connectDB();

        // Los minutos se cuentan con el reloj de la base de datos, el mismo que
        // sello el comentario: asi la ventana no depende de la hora del equipo.
        const record = await pool.request()
            .input('Id', sql.INT, historyId)
            .query(`
                SELECT Id, UserId, ActionType,
                       DATEDIFF(MINUTE, CreatedAt, GETDATE()) AS MinutosDesdeCreacion
                FROM PQRS_History WHERE Id = @Id
            `);

        if (record.recordset.length === 0) {
            return res.status(404).json({ message: 'Registro no encontrado.' });
        }

        const { UserId, ActionType, MinutosDesdeCreacion } = record.recordset[0];

        if (ActionType !== 'Comentario') {
            return res.status(400).json({ message: 'Solo se pueden editar registros de tipo Comentario.' });
        }
        if (UserId !== req.user.userId) {
            return res.status(403).json({ message: 'Solo el autor puede editar su comentario.' });
        }
        if (MinutosDesdeCreacion > COMMENT_EDIT_WINDOW_MIN) {
            return res.status(403).json({
                message: `El comentario solo se puede editar durante la primera hora (lleva ${MinutosDesdeCreacion} minutos).`
            });
        }

        await pool.request()
            .input('Id', sql.INT, historyId)
            .input('Comment', sql.NVARCHAR, Comment.trim())
            .query('UPDATE PQRS_History SET Comment = @Comment, EditedAt = GETDATE() WHERE Id = @Id');

        res.json({ message: 'Comentario actualizado correctamente.' });
    } catch (error) {
        console.error('Error updating history comment:', error);
        res.status(500).json({ message: 'Error al editar el comentario.' });
    }
};

export const updatePqrsInfo = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.userId;
        const userModules = req.user.modules || [];

        if (req.user.roleId !== 1 && !userModules.includes('editar_pqrs')) {
            return res.status(403).json({ message: 'No tienes permisos para editar la información de la PQRS.' });
        }

        const { Titulo, Descripcion, Prioridad, Cliente_Nombre, NumeroFactura, AreaDetecta, OrdenProduccion, ValorReclamo, DocumentoTrazabilidad, Marca } = req.body;

        if (!Titulo || !Titulo.trim()) return res.status(400).json({ message: 'El título es obligatorio.' });
        if (!Descripcion || !Descripcion.trim()) return res.status(400).json({ message: 'La descripción es obligatoria.' });
        if (!['Alta', 'Media', 'Baja'].includes(Prioridad)) return res.status(400).json({ message: 'Prioridad inválida.' });

        const pool = await connectDB();

        const check = await pool.request().input('Id', sql.INT, id).query('SELECT Id, Tipo FROM PQRS_Tickets WHERE Id = @Id');
        if (check.recordset.length === 0) return res.status(404).json({ message: 'Ticket no encontrado.' });
        const Tipo = check.recordset[0].Tipo;

        await pool.request()
            .input('Id', sql.INT, id)
            .input('Titulo', sql.NVARCHAR, Titulo)
            .input('Descripcion', sql.NVARCHAR, Descripcion)
            .input('Prioridad', sql.NVARCHAR, Prioridad)
            .input('Cliente_Nombre', sql.NVARCHAR, Cliente_Nombre || null)
            .input('NumeroFactura', sql.NVARCHAR, NumeroFactura || null)
            .input('AreaDetecta', sql.NVARCHAR, AreaDetecta || null)
            .input('OrdenProduccion', sql.NVARCHAR, OrdenProduccion || null)
            .input('ValorReclamo', sql.Decimal(18, 2), ValorReclamo ? parseFloat(ValorReclamo) : null)
            .input('DocumentoTrazabilidad', sql.NVARCHAR, DocumentoTrazabilidad || null)
            .input('Marca', sql.NVARCHAR, Marca?.trim() || null)
            .query(`
                UPDATE PQRS_Tickets
                SET Titulo = @Titulo,
                    Descripcion = @Descripcion,
                    Prioridad = @Prioridad,
                    Cliente_Nombre = @Cliente_Nombre,
                    NumeroFactura = @NumeroFactura,
                    AreaDetecta = @AreaDetecta,
                    OrdenProduccion = @OrdenProduccion,
                    ValorReclamo = @ValorReclamo,
                    DocumentoTrazabilidad = @DocumentoTrazabilidad,
                    Marca = @Marca,
                    UpdatedAt = GETDATE()
                WHERE Id = @Id
            `);

        await pool.request()
            .input('TicketId', sql.INT, id)
            .input('UserId', sql.INT, userId)
            .input('ActionType', sql.NVARCHAR, 'Edición')
            .input('Comment', sql.NVARCHAR, 'Información de la PQRS actualizada.')
            .query(`
                INSERT INTO PQRS_History (TicketId, UserId, ActionType, Comment)
                VALUES (@TicketId, @UserId, @ActionType, @Comment)
            `);

        // Sin aviso por correo: corregir los datos del ticket no es un hito que
        // deba notificarse.

        res.json({ message: 'Información actualizada correctamente.' });
    } catch (error) {
        console.error('Error updating PQRS info:', error);
        res.status(500).json({ message: 'Error al actualizar la información.' });
    }
};

export const deletePqrs = async (req, res) => {
    try {
        const { id } = req.params;
        const userModules = req.user.modules || [];
        if (req.user.roleId !== 1 && !userModules.includes('eliminar_pqrs')) {
            return res.status(403).json({ message: 'No tienes permisos para eliminar PQRS.' });
        }

        const pool = await connectDB();

        // Verify ticket exists
        const check = await pool.request()
            .input('Id', sql.INT, id)
            .query('SELECT Id FROM PQRS_Tickets WHERE Id = @Id');
        if (check.recordset.length === 0) {
            return res.status(404).json({ message: 'Ticket no encontrado.' });
        }

        // Get all attachments to delete from Azure
        const attachments = await pool.request()
            .input('TicketId', sql.INT, id)
            .query('SELECT StoredName FROM PQRS_Attachments WHERE TicketId = @TicketId');

        if (attachments.recordset.length > 0) {
            const containerClient = getBlobContainerClient();
            for (const att of attachments.recordset) {
                try {
                    await containerClient.getBlockBlobClient(att.StoredName).deleteIfExists();
                } catch (e) {
                    console.error('Error deleting blob:', att.StoredName, e);
                }
            }
        }

        // Delete all related DB records (FK cascade order)
        // Note: PQRS_Aprobaciones is independent (no TicketId FK), not deleted here
        await pool.request().input('TicketId', sql.INT, id).query('DELETE FROM PQRS_Attachments WHERE TicketId = @TicketId');
        await pool.request().input('TicketId', sql.INT, id).query('DELETE FROM PQRS_History WHERE TicketId = @TicketId');
        await pool.request().input('TicketId', sql.INT, id).query('DELETE FROM PQRS_PlanesAccion WHERE TicketId = @TicketId');
        await pool.request().input('Id', sql.INT, id).query('DELETE FROM PQRS_Tickets WHERE Id = @Id');

        // Reset IDENTITY to current max (so next ID continues from highest existing)
        await pool.request().query(`
            DECLARE @maxId INT = ISNULL((SELECT MAX(Id) FROM PQRS_Tickets), 0);
            DBCC CHECKIDENT ('PQRS_Tickets', RESEED, @maxId);
        `);

        res.json({ message: 'PQRS eliminada correctamente.' });
    } catch (error) {
        console.error('Error deleting PQRS:', error);
        res.status(500).json({ message: 'Error al eliminar la PQRS.' });
    }
};

export const deleteAttachment = async (req, res) => {
    try {
        const { attachmentId } = req.params;
        const userModules = req.user.modules || [];
        if (req.user.roleId !== 1 && !userModules.includes('eliminar_historial')) {
            return res.status(403).json({ message: 'No tienes permisos para eliminar adjuntos.' });
        }

        const pool = await connectDB();

        const result = await pool.request()
            .input('Id', sql.INT, attachmentId)
            .query('SELECT StoredName FROM PQRS_Attachments WHERE Id = @Id');

        if (result.recordset.length === 0) {
            return res.status(404).json({ message: 'Adjunto no encontrado.' });
        }

        // Delete blob from Azure
        const containerClient = getBlobContainerClient();
        try {
            await containerClient.getBlockBlobClient(result.recordset[0].StoredName).deleteIfExists();
        } catch (e) {
            console.error('Error deleting blob:', result.recordset[0].StoredName, e);
        }

        // Delete from DB
        await pool.request()
            .input('Id', sql.INT, attachmentId)
            .query('DELETE FROM PQRS_Attachments WHERE Id = @Id');

        res.json({ message: 'Adjunto eliminado correctamente.' });
    } catch (error) {
        console.error('Error deleting attachment:', error);
        res.status(500).json({ message: 'Error al eliminar el adjunto.' });
    }
};
