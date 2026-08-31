import { sql, connectDB } from '../config/db.js';
import { BlobServiceClient } from '@azure/storage-blob';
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

// Campos de texto/fecha de la cabecera del F-035
const CAMPOS = [
    ['FechaRecepcion', sql.Date], ['ClienteNombre', sql.NVarChar], ['Fuente', sql.NVarChar],
    ['TipoDefecto', sql.NVarChar], ['TipoAccion', sql.NVarChar], ['ProcesosInvolucrados', sql.NVarChar],
    ['ReportadoPor', sql.NVarChar], ['FechaRespuesta', sql.Date], ['Descripcion', sql.NVarChar],
    ['Area', sql.NVarChar],
    ['AnalisisCausa', sql.NVarChar], ['CausaRaiz', sql.NVarChar], ['ElaboradoPor', sql.NVarChar],
    ['CargoElaborado', sql.NVarChar], ['EficaciaMetodo', sql.NVarChar],
    ['EficaciaEvidencia', sql.NVarChar], ['EficaciaFecha', sql.Date],
];

const vacioANull = (v) => (v === '' || v === undefined ? null : v);

const cargarAcciones = async (pool, investigacionId) => {
    const r = await pool.request()
        .input('Id', sql.Int, investigacionId)
        .query(`SELECT Id, Tipo, Accion, Responsable, Fecha, PlanAccionId, Orden
                FROM PQRS_InvestigacionAcciones
                WHERE InvestigacionId = @Id
                ORDER BY Tipo, Orden, Id`);
    return r.recordset;
};

const cargarEficacia = async (pool, investigacion) => {
    const r = await pool.request()
        .input('Id', sql.Int, investigacion.Id)
        .query(`SELECT Id, Metodo, EvidenciaEsperada, FechaEvaluacion, Orden
                FROM PQRS_InvestigacionEficacia
                WHERE InvestigacionId = @Id
                ORDER BY Orden, Id`);

    if (r.recordset.length > 0) return r.recordset;

    // Investigaciones guardadas antes de admitir varias evaluaciones: se
    // presentan como una sola fila para no perder lo ya diligenciado.
    if (investigacion.EficaciaMetodo || investigacion.EficaciaEvidencia || investigacion.EficaciaFecha) {
        return [{
            Id: null,
            Metodo: investigacion.EficaciaMetodo,
            EvidenciaEsperada: investigacion.EficaciaEvidencia,
            FechaEvaluacion: investigacion.EficaciaFecha,
            Orden: 0,
        }];
    }
    return [];
};

const cargarEvidencias = async (pool, investigacionId) => {
    const r = await pool.request()
        .input('Id', sql.Int, investigacionId)
        .query(`SELECT e.AttachmentId, e.Orden, a.FileName, a.MimeType
                FROM PQRS_InvestigacionEvidencias e
                INNER JOIN PQRS_Attachments a ON e.AttachmentId = a.Id
                WHERE e.InvestigacionId = @Id
                ORDER BY e.Orden, e.Id`);
    return r.recordset;
};

// GET /api/investigacion/ticket/:ticketId
export const getInvestigacionByTicket = async (req, res) => {
    try {
        const pool = await connectDB();
        const inv = await pool.request()
            .input('TicketId', sql.Int, req.params.ticketId)
            .query(`SELECT i.*, u.Name AS CreadaPorNombre, f.Name AS FinalizadaPorNombre
                    FROM PQRS_Investigaciones i
                    LEFT JOIN PQRS_Users u ON i.CreatedByUserId = u.Id
                    LEFT JOIN PQRS_Users f ON i.FinalizadaPorUserId = f.Id
                    WHERE i.TicketId = @TicketId`);

        if (inv.recordset.length === 0) return res.json(null);

        const investigacion = inv.recordset[0];
        investigacion.acciones = await cargarAcciones(pool, investigacion.Id);
        investigacion.eficacia = await cargarEficacia(pool, investigacion);
        investigacion.evidencias = await cargarEvidencias(pool, investigacion.Id);
        res.json(investigacion);
    } catch (error) {
        console.error('Error fetching investigacion:', error);
        res.status(500).json({ message: 'Error al obtener la investigacion' });
    }
};

// PUT /api/investigacion/ticket/:ticketId — crea o actualiza el borrador
export const saveInvestigacion = async (req, res) => {
    try {
        const { ticketId } = req.params;
        const { acciones = [], eficacia = [], evidencias = [] } = req.body;
        const pool = await connectDB();

        const existente = await pool.request()
            .input('TicketId', sql.Int, ticketId)
            .query(`SELECT Id, Estado FROM PQRS_Investigaciones WHERE TicketId = @TicketId`);

        const aplicarCampos = (request) => {
            CAMPOS.forEach(([nombre, tipo]) => request.input(nombre, tipo, vacioANull(req.body[nombre])));
            return request;
        };

        let investigacionId;
        if (existente.recordset.length === 0) {
            const r = await aplicarCampos(pool.request())
                .input('TicketId', sql.Int, ticketId)
                .input('CreatedByUserId', sql.Int, req.user.userId)
                .query(`
                    INSERT INTO PQRS_Investigaciones
                        (TicketId, ${CAMPOS.map(c => c[0]).join(', ')}, CreatedByUserId)
                    OUTPUT INSERTED.Id
                    VALUES (@TicketId, ${CAMPOS.map(c => '@' + c[0]).join(', ')}, @CreatedByUserId)
                `);
            investigacionId = r.recordset[0].Id;
        } else {
            investigacionId = existente.recordset[0].Id;
            await aplicarCampos(pool.request())
                .input('Id', sql.Int, investigacionId)
                .query(`
                    UPDATE PQRS_Investigaciones
                    SET ${CAMPOS.map(c => `${c[0]} = @${c[0]}`).join(', ')}, UpdatedAt = GETDATE()
                    WHERE Id = @Id
                `);
        }

        // Las acciones se reescriben completas, pero conservando el vinculo con el
        // plan de accion ya generado para no duplicarlo en PQRS_PlanesAccion.
        const previas = await cargarAcciones(pool, investigacionId);
        const planPorId = new Map(previas.filter(a => a.PlanAccionId).map(a => [a.Id, a.PlanAccionId]));

        await pool.request()
            .input('Id', sql.Int, investigacionId)
            .query(`DELETE FROM PQRS_InvestigacionAcciones WHERE InvestigacionId = @Id`);

        for (const [i, a] of acciones.entries()) {
            if (!a.Accion?.trim() && !a.Responsable?.trim() && !a.Fecha) continue;
            await pool.request()
                .input('InvestigacionId', sql.Int, investigacionId)
                .input('Tipo', sql.NVarChar, a.Tipo === 'Correccion' ? 'Correccion' : 'Correctiva')
                .input('Accion', sql.NVarChar, vacioANull(a.Accion))
                .input('Responsable', sql.NVarChar, vacioANull(a.Responsable))
                .input('Fecha', sql.Date, vacioANull(a.Fecha))
                .input('PlanAccionId', sql.Int, planPorId.get(a.Id) || null)
                .input('Orden', sql.Int, i)
                .query(`INSERT INTO PQRS_InvestigacionAcciones
                            (InvestigacionId, Tipo, Accion, Responsable, Fecha, PlanAccionId, Orden)
                        VALUES (@InvestigacionId, @Tipo, @Accion, @Responsable, @Fecha, @PlanAccionId, @Orden)`);
        }

        await pool.request()
            .input('Id', sql.Int, investigacionId)
            .query(`DELETE FROM PQRS_InvestigacionEficacia WHERE InvestigacionId = @Id`);

        for (const [i, e] of eficacia.entries()) {
            if (!e.Metodo?.trim() && !e.EvidenciaEsperada?.trim() && !e.FechaEvaluacion) continue;
            await pool.request()
                .input('InvestigacionId', sql.Int, investigacionId)
                .input('Metodo', sql.NVarChar, vacioANull(e.Metodo))
                .input('EvidenciaEsperada', sql.NVarChar, vacioANull(e.EvidenciaEsperada))
                .input('FechaEvaluacion', sql.Date, vacioANull(e.FechaEvaluacion))
                .input('Orden', sql.Int, i)
                .query(`INSERT INTO PQRS_InvestigacionEficacia
                            (InvestigacionId, Metodo, EvidenciaEsperada, FechaEvaluacion, Orden)
                        VALUES (@InvestigacionId, @Metodo, @EvidenciaEsperada, @FechaEvaluacion, @Orden)`);
        }

        await pool.request()
            .input('Id', sql.Int, investigacionId)
            .query(`DELETE FROM PQRS_InvestigacionEvidencias WHERE InvestigacionId = @Id`);

        for (const [i, attachmentId] of evidencias.entries()) {
            const id = parseInt(attachmentId, 10);
            if (!id) continue;
            await pool.request()
                .input('InvestigacionId', sql.Int, investigacionId)
                .input('AttachmentId', sql.Int, id)
                .input('Orden', sql.Int, i)
                .query(`INSERT INTO PQRS_InvestigacionEvidencias (InvestigacionId, AttachmentId, Orden)
                        VALUES (@InvestigacionId, @AttachmentId, @Orden)`);
        }

        res.json({ message: 'Investigacion guardada', investigacionId });
    } catch (error) {
        console.error('Error saving investigacion:', error);
        res.status(500).json({ message: 'Error al guardar la investigacion' });
    }
};

// POST /api/investigacion/ticket/:ticketId/finalizar
// Cierra la investigacion y vuelca las acciones correctivas/preventivas a los
// planes de accion del ticket.
export const finalizarInvestigacion = async (req, res) => {
    try {
        const { ticketId } = req.params;
        const pool = await connectDB();

        const inv = await pool.request()
            .input('TicketId', sql.Int, ticketId)
            .query(`SELECT Id, CausaRaiz, Descripcion FROM PQRS_Investigaciones WHERE TicketId = @TicketId`);

        if (inv.recordset.length === 0) {
            return res.status(404).json({ message: 'Primero guarda la investigacion' });
        }
        const investigacion = inv.recordset[0];

        if (!investigacion.Descripcion?.trim() || !investigacion.CausaRaiz?.trim()) {
            return res.status(400).json({
                message: 'La descripcion de la no conformidad y la causa raiz son obligatorias para finalizar'
            });
        }

        const acciones = await cargarAcciones(pool, investigacion.Id);
        const correctivas = acciones.filter(a => a.Tipo === 'Correctiva' && a.Accion?.trim());

        if (correctivas.length === 0) {
            return res.status(400).json({
                message: 'Registra al menos una accion correctiva o preventiva para finalizar'
            });
        }
        if (correctivas.some(a => !a.Responsable?.trim() || !a.Fecha)) {
            return res.status(400).json({
                message: 'Cada accion correctiva o preventiva necesita responsable y fecha'
            });
        }

        let creados = 0;
        for (const a of correctivas) {
            if (a.PlanAccionId) continue;   // ya se genero en una finalizacion previa
            const plan = await pool.request()
                .input('TicketId', sql.Int, ticketId)
                .input('Que', sql.NVarChar, a.Accion)
                .input('Quien', sql.NVarChar, a.Responsable)
                .input('FechaCompromiso', sql.Date, a.Fecha)
                // Observaciones queda vacio a proposito: ese campo es el seguimiento
                // del plan y lo diligencia quien lo gestiona, no el sistema.
                .input('Observaciones', sql.NVarChar, null)
                .input('CreatedByUserId', sql.Int, req.user.userId)
                .query(`INSERT INTO PQRS_PlanesAccion
                            (TicketId, Que, Quien, FechaCompromiso, Observaciones, CreatedByUserId)
                        OUTPUT INSERTED.Id
                        VALUES (@TicketId, @Que, @Quien, @FechaCompromiso, @Observaciones, @CreatedByUserId)`);

            await pool.request()
                .input('Id', sql.Int, a.Id)
                .input('PlanAccionId', sql.Int, plan.recordset[0].Id)
                .query(`UPDATE PQRS_InvestigacionAcciones SET PlanAccionId = @PlanAccionId WHERE Id = @Id`);
            creados += 1;
        }

        await pool.request()
            .input('Id', sql.Int, investigacion.Id)
            .input('UserId', sql.Int, req.user.userId)
            .query(`UPDATE PQRS_Investigaciones
                    SET Estado = 'Finalizada', FinalizadaAt = GETDATE(),
                        FinalizadaPorUserId = @UserId, UpdatedAt = GETDATE()
                    WHERE Id = @Id`);

        await pool.request()
            .input('TicketId', sql.Int, ticketId)
            .input('UserId', sql.Int, req.user.userId)
            .input('Comment', sql.NVarChar,
                `Investigacion del reclamo finalizada. Se generaron ${creados} plan(es) de accion.`)
            .query(`INSERT INTO PQRS_History (TicketId, UserId, ActionType, Comment)
                    VALUES (@TicketId, @UserId, 'Investigacion', @Comment)`);

        res.json({ message: 'Investigacion finalizada', planesCreados: creados });
    } catch (error) {
        console.error('Error finalizing investigacion:', error);
        res.status(500).json({ message: 'Error al finalizar la investigacion' });
    }
};

// POST /api/investigacion/ticket/:ticketId/reabrir
export const reabrirInvestigacion = async (req, res) => {
    try {
        const pool = await connectDB();
        await pool.request()
            .input('TicketId', sql.Int, req.params.ticketId)
            .query(`UPDATE PQRS_Investigaciones
                    SET Estado = 'Borrador', UpdatedAt = GETDATE()
                    WHERE TicketId = @TicketId`);
        res.json({ message: 'Investigacion reabierta para edicion' });
    } catch (error) {
        console.error('Error reopening investigacion:', error);
        res.status(500).json({ message: 'Error al reabrir la investigacion' });
    }
};

// POST /api/investigacion/ticket/:ticketId/firmar
// Estampa la firma del usuario autenticado. A proposito NO recibe ninguna
// imagen: la toma de PQRS_Firmas para su propio userId, asi que nadie puede
// estampar la firma de otra persona ni inyectar una imagen arbitraria.
export const firmarInvestigacion = async (req, res) => {
    try {
        const pool = await connectDB();

        const firma = await pool.request()
            .input('UserId', sql.Int, req.user.userId)
            .query(`SELECT ImagenData FROM PQRS_Firmas WHERE UserId = @UserId`);

        if (firma.recordset.length === 0) {
            return res.status(400).json({
                message: 'Primero carga tu firma en Configuracion > Firmas'
            });
        }

        const r = await pool.request()
            .input('TicketId', sql.Int, req.params.ticketId)
            .input('ImagenData', sql.NVarChar(sql.MAX), firma.recordset[0].ImagenData)
            .input('UserId', sql.Int, req.user.userId)
            .input('Nombre', sql.NVarChar, req.user.name || null)
            .query(`UPDATE PQRS_Investigaciones
                    SET FirmaImagen = @ImagenData, FirmaUserId = @UserId,
                        FirmaNombre = @Nombre, FirmaAt = GETDATE(), UpdatedAt = GETDATE()
                    WHERE TicketId = @TicketId`);

        if (r.rowsAffected[0] === 0) {
            return res.status(404).json({ message: 'Primero guarda la investigacion' });
        }
        res.json({ message: 'Investigacion firmada' });
    } catch (error) {
        console.error('Error signing investigacion:', error);
        res.status(500).json({ message: 'Error al firmar la investigacion' });
    }
};

// DELETE /api/investigacion/ticket/:ticketId/firmar
// Solo quien firmo (o un Admin) puede retirar la firma.
export const quitarFirmaInvestigacion = async (req, res) => {
    try {
        const pool = await connectDB();
        const actual = await pool.request()
            .input('TicketId', sql.Int, req.params.ticketId)
            .query(`SELECT FirmaUserId FROM PQRS_Investigaciones WHERE TicketId = @TicketId`);

        if (actual.recordset.length === 0) {
            return res.status(404).json({ message: 'Investigacion no encontrada' });
        }
        const firmanteId = actual.recordset[0].FirmaUserId;
        if (firmanteId && firmanteId !== req.user.userId && req.user.roleId !== 1) {
            return res.status(403).json({ message: 'Solo quien firmo puede retirar su firma' });
        }

        await pool.request()
            .input('TicketId', sql.Int, req.params.ticketId)
            .query(`UPDATE PQRS_Investigaciones
                    SET FirmaImagen = NULL, FirmaUserId = NULL, FirmaNombre = NULL,
                        FirmaAt = NULL, UpdatedAt = GETDATE()
                    WHERE TicketId = @TicketId`);

        res.json({ message: 'Firma retirada' });
    } catch (error) {
        console.error('Error removing firma:', error);
        res.status(500).json({ message: 'Error al retirar la firma' });
    }
};

// POST /api/investigacion/ticket/:ticketId/evidencias
// Sube fotos nuevas. Quedan como adjuntos normales del ticket (asi se ven en el
// historial y se descargan igual que el resto) y ademas entran seleccionadas en
// la evidencia fotografica de la investigacion.
export const subirEvidencias = async (req, res) => {
    try {
        const { ticketId } = req.params;
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ message: 'No se recibio ninguna imagen' });
        }

        const pool = await connectDB();
        const inv = await pool.request()
            .input('TicketId', sql.Int, ticketId)
            .query(`SELECT Id FROM PQRS_Investigaciones WHERE TicketId = @TicketId`);

        if (inv.recordset.length === 0) {
            return res.status(404).json({ message: 'Primero guarda la investigacion' });
        }
        const investigacionId = inv.recordset[0].Id;

        const orden = await pool.request()
            .input('Id', sql.Int, investigacionId)
            .query(`SELECT ISNULL(MAX(Orden), -1) AS Ultimo
                    FROM PQRS_InvestigacionEvidencias WHERE InvestigacionId = @Id`);
        let siguiente = orden.recordset[0].Ultimo + 1;

        const containerClient = getBlobContainerClient();
        await containerClient.createIfNotExists({ access: 'blob' });

        const creados = [];
        for (const file of req.files) {
            if (!file.mimetype?.startsWith('image/')) continue;

            const storedName = `${ticketId}/${crypto.randomUUID()}-${file.originalname}`;
            await containerClient.getBlockBlobClient(storedName).uploadData(file.buffer, {
                blobHTTPHeaders: { blobContentType: file.mimetype }
            });

            const adjunto = await pool.request()
                .input('TicketId', sql.Int, ticketId)
                .input('UploadedByUserId', sql.Int, req.user.userId)
                .input('FileName', sql.NVarChar, file.originalname)
                .input('StoredName', sql.NVarChar, storedName)
                .input('MimeType', sql.NVarChar, file.mimetype)
                .input('FileSize', sql.Int, file.size)
                .query(`INSERT INTO PQRS_Attachments
                            (TicketId, UploadedByUserId, FileName, StoredName, MimeType, FileSize)
                        OUTPUT INSERTED.Id
                        VALUES (@TicketId, @UploadedByUserId, @FileName, @StoredName, @MimeType, @FileSize)`);

            const attachmentId = adjunto.recordset[0].Id;
            await pool.request()
                .input('InvestigacionId', sql.Int, investigacionId)
                .input('AttachmentId', sql.Int, attachmentId)
                .input('Orden', sql.Int, siguiente++)
                .query(`INSERT INTO PQRS_InvestigacionEvidencias (InvestigacionId, AttachmentId, Orden)
                        VALUES (@InvestigacionId, @AttachmentId, @Orden)`);

            creados.push(attachmentId);
        }

        res.json({ message: 'Evidencia cargada', attachmentIds: creados });
    } catch (error) {
        console.error('Error uploading evidencias:', error);
        res.status(500).json({ message: 'Error al subir la evidencia' });
    }
};
