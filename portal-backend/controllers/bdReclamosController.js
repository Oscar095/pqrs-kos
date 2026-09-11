import { sql, connectDB } from '../config/db.js';

// BD de Reclamos: la hoja BD_RECLAMOS del F-035 armada con lo que ya vive en el
// portal. No hay tabla propia ni captura aparte; cada fila es una PQRS cruzada
// con su investigacion y sus acciones, para leerla y exportarla como en Excel.
//
// Las fechas se llevan a hora de Colombia (UTC-5) antes de recortarlas a dia:
// la base guarda los sellos de tiempo en UTC y, sin el ajuste, una PQRS creada
// despues de las 7 p.m. aparecia con la fecha del dia siguiente.
const HORAS_UTC_COLOMBIA = -5;

export const getBdReclamos = async (req, res) => {
    try {
        const { search, tipo, estado, anio, fechaDesde, fechaHasta } = req.query;
        const pool = await connectDB();
        const request = pool.request();

        let where = '';
        if (search) {
            where += ` AND (b.Titulo LIKE @Search OR b.Cliente LIKE @Search OR b.DescripcionReclamo LIKE @Search
                        OR b.Referencia LIKE @Search OR b.Marca LIKE @Search OR b.TipoDefecto LIKE @Search
                        OR b.CausaRaiz LIKE @Search)`;
            request.input('Search', sql.NVarChar, `%${search}%`);
        }
        if (tipo) {
            where += ' AND b.Tipo = @Tipo';
            request.input('Tipo', sql.NVarChar, tipo);
        }
        if (estado) {
            where += ' AND b.Estado = @Estado';
            request.input('Estado', sql.NVarChar, estado);
        }
        if (anio) {
            where += ' AND YEAR(b.FechaRecepcion) = @Anio';
            request.input('Anio', sql.Int, parseInt(anio));
        }
        if (fechaDesde) {
            where += ' AND b.FechaRecepcion >= @FechaDesde';
            request.input('FechaDesde', sql.Date, fechaDesde);
        }
        if (fechaHasta) {
            where += ' AND b.FechaRecepcion <= @FechaHasta';
            request.input('FechaHasta', sql.Date, fechaHasta);
        }

        request.input('Horas', sql.Int, HORAS_UTC_COLOMBIA);

        const filas = await request.query(`
            WITH base AS (
                SELECT
                    t.Id AS TicketId, t.Tipo, t.Consecutivo, t.Estado, t.Titulo, t.Marca,
                    t.NumeroFactura, t.OrdenProduccion, t.LoteProduccion, t.ValorReclamo,
                    COALESCE(NULLIF(t.Cliente_Nombre, ''), NULLIF(i.ClienteNombre, ''),
                             NULLIF(t.AreaDetecta, ''), NULLIF(i.Area, '')) AS Cliente,
                    r.Nombre AS Referencia,
                    i.Fuente,
                    i.TipoAccion,
                    COALESCE(NULLIF(i.TipoDefecto, ''), md.Nombre) AS TipoDefecto,
                    COALESCE(NULLIF(i.Descripcion, ''), t.Descripcion) AS DescripcionReclamo,
                    COALESCE(NULLIF(i.CausaRaiz, ''), NULLIF(i.AnalisisCausa, '')) AS CausaRaiz,
                    i.Estado AS EstadoInvestigacion,
                    CAST(COALESCE(i.FechaRecepcion, DATEADD(HOUR, @Horas, t.CreatedAt)) AS DATE) AS FechaRecepcion,
                    CAST(COALESCE(i.FechaRespuesta, DATEADD(HOUR, @Horas, t.ClosedAt)) AS DATE) AS FechaRespuesta,
                    t.CreatedAt
                FROM PQRS_Tickets t
                LEFT JOIN PQRS_Investigaciones i ON i.TicketId = t.Id
                LEFT JOIN PQRS_Referencias r ON t.ReferenciaId = r.Id
                LEFT JOIN PQRS_MotivosDetalle md ON t.MotivoDetalleId = md.Id
            )
            SELECT b.*,
                   DAY(b.FechaRecepcion) AS Dia,
                   MONTH(b.FechaRecepcion) AS Mes,
                   YEAR(b.FechaRecepcion) AS Anio,
                   DATEDIFF(DAY, b.FechaRecepcion, b.FechaRespuesta) AS DiasRespuesta
            FROM base b
            WHERE 1 = 1 ${where}
            ORDER BY b.FechaRecepcion DESC, b.TicketId DESC
        `);

        // Acciones del F-035 y planes de accion del ticket. Un plan generado al
        // finalizar la investigacion queda enlazado en PlanAccionId, asi que solo
        // se suman los planes sueltos para no repetir la misma accion dos veces.
        const accionesRes = await pool.request().query(`
            SELECT i.TicketId, a.Id, a.Tipo, a.Accion, a.Responsable, a.Fecha, a.PlanAccionId, a.Orden
            FROM PQRS_InvestigacionAcciones a
            INNER JOIN PQRS_Investigaciones i ON a.InvestigacionId = i.Id
            ORDER BY i.TicketId, a.Orden, a.Id
        `);

        const planesRes = await pool.request().query(`
            SELECT pa.Id, pa.TicketId, pa.Que, pa.Quien, pa.FechaCompromiso, pa.FechaCierreReal, pa.Estado
            FROM PQRS_PlanesAccion pa
            WHERE pa.IsActive = 1
            ORDER BY pa.TicketId, pa.Id
        `);

        const planesEnlazados = new Set(
            accionesRes.recordset.filter(a => a.PlanAccionId).map(a => a.PlanAccionId)
        );

        const accionesPorTicket = new Map();
        const agregar = (ticketId, accion) => {
            if (!accionesPorTicket.has(ticketId)) accionesPorTicket.set(ticketId, []);
            accionesPorTicket.get(ticketId).push(accion);
        };

        for (const a of accionesRes.recordset) {
            if (!a.Accion || !a.Accion.trim()) continue;
            agregar(a.TicketId, {
                Accion: a.Accion.trim(),
                Responsable: (a.Responsable || '').trim(),
                Fecha: a.Fecha,
                Tipo: a.Tipo === 'Correccion' ? 'Correccion' : 'Correctiva',
                Estado: null
            });
        }
        for (const p of planesRes.recordset) {
            if (planesEnlazados.has(p.Id)) continue;
            if (!p.Que || !p.Que.trim()) continue;
            agregar(p.TicketId, {
                Accion: p.Que.trim(),
                Responsable: (p.Quien || '').trim(),
                Fecha: p.FechaCierreReal || p.FechaCompromiso,
                Tipo: 'Plan de accion',
                Estado: p.Estado
            });
        }

        const codigo = (t) => t.Consecutivo != null
            ? `${t.Tipo === 'Interna' ? 'INT' : 'EXT'}-${String(t.Consecutivo).padStart(3, '0')}`
            : `#${t.TicketId}`;

        const rows = filas.recordset.map(f => {
            const acciones = accionesPorTicket.get(f.TicketId) || [];
            return {
                ...f,
                Codigo: codigo(f),
                Acciones: acciones,
                PlanAccion: acciones.map(a => a.Accion).join('\n'),
                Responsable: acciones.map(a => a.Responsable).filter(Boolean).join('\n')
            };
        });

        res.json(rows);
    } catch (error) {
        console.error('getBdReclamos error:', error);
        res.status(500).json({ message: 'Error al obtener la base de reclamos' });
    }
};
