import { sql, connectDB } from '../config/db.js';

// Carta de respuesta al cliente. Una por ticket.

const CAMPOS = [
    ['Ciudad', sql.NVarChar], ['Fecha', sql.Date], ['Destinatario', sql.NVarChar],
    ['Asunto', sql.NVarChar], ['Cuerpo', sql.NVarChar], ['Despedida', sql.NVarChar],
    ['FirmanteNombre', sql.NVarChar], ['FirmanteCargo', sql.NVarChar],
];

const vacioANull = (v) => (v === '' || v === undefined ? null : v);

// GET /api/carta-respuesta/ticket/:ticketId
export const getCartaByTicket = async (req, res) => {
    try {
        const pool = await connectDB();
        const r = await pool.request()
            .input('TicketId', sql.Int, req.params.ticketId)
            .query(`SELECT * FROM PQRS_CartasRespuesta WHERE TicketId = @TicketId`);
        res.json(r.recordset[0] || null);
    } catch (error) {
        console.error('Error fetching carta:', error);
        res.status(500).json({ message: 'Error al obtener la carta de respuesta' });
    }
};

// PUT /api/carta-respuesta/ticket/:ticketId
export const saveCarta = async (req, res) => {
    try {
        const { ticketId } = req.params;
        const pool = await connectDB();

        const aplicar = (request) => {
            CAMPOS.forEach(([nombre, tipo]) => request.input(nombre, tipo, vacioANull(req.body[nombre])));
            return request;
        };

        const existe = await pool.request()
            .input('TicketId', sql.Int, ticketId)
            .query(`SELECT Id FROM PQRS_CartasRespuesta WHERE TicketId = @TicketId`);

        if (existe.recordset.length === 0) {
            await aplicar(pool.request())
                .input('TicketId', sql.Int, ticketId)
                .input('CreatedByUserId', sql.Int, req.user.userId)
                .query(`INSERT INTO PQRS_CartasRespuesta
                            (TicketId, ${CAMPOS.map(c => c[0]).join(', ')}, CreatedByUserId)
                        VALUES (@TicketId, ${CAMPOS.map(c => '@' + c[0]).join(', ')}, @CreatedByUserId)`);
        } else {
            await aplicar(pool.request())
                .input('TicketId', sql.Int, ticketId)
                .query(`UPDATE PQRS_CartasRespuesta
                        SET ${CAMPOS.map(c => `${c[0]} = @${c[0]}`).join(', ')}, UpdatedAt = GETDATE()
                        WHERE TicketId = @TicketId`);
        }

        res.json({ message: 'Carta guardada' });
    } catch (error) {
        console.error('Error saving carta:', error);
        res.status(500).json({ message: 'Error al guardar la carta de respuesta' });
    }
};
