import { sql, connectDB } from '../config/db.js';

// Firma digital del usuario.
//
// Regla de acceso: ninguno de estos endpoints recibe un identificador de
// usuario. Todos operan contra req.user.userId, tomado del token. Asi es
// imposible pedir la firma de otra persona, ni siquiera siendo Admin, porque no
// existe forma de nombrarla en la peticion.

const MAX_BYTES = 500 * 1024;   // 500 KB: una firma recortada pesa mucho menos

// GET /api/firma  — la firma del usuario autenticado
export const getMiFirma = async (req, res) => {
    try {
        const pool = await connectDB();
        const r = await pool.request()
            .input('UserId', sql.Int, req.user.userId)
            .query(`SELECT ImagenData, FileName, FileSize, UpdatedAt
                    FROM PQRS_Firmas WHERE UserId = @UserId`);

        res.json(r.recordset[0] || null);
    } catch (error) {
        console.error('Error fetching firma:', error);
        res.status(500).json({ message: 'Error al obtener la firma' });
    }
};

// PUT /api/firma  — guarda o reemplaza la firma propia
export const guardarMiFirma = async (req, res) => {
    try {
        const { ImagenData, FileName } = req.body;

        if (typeof ImagenData !== 'string' || !ImagenData.startsWith('data:image/png;base64,')) {
            return res.status(400).json({ message: 'La firma debe ser una imagen PNG' });
        }

        const base64 = ImagenData.slice('data:image/png;base64,'.length);
        // Longitud real en bytes de lo que representa el base64
        const bytes = Math.floor(base64.length * 3 / 4);
        if (bytes > MAX_BYTES) {
            return res.status(400).json({ message: 'La firma supera los 500 KB' });
        }
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
            return res.status(400).json({ message: 'La imagen no es valida' });
        }

        const pool = await connectDB();
        const existe = await pool.request()
            .input('UserId', sql.Int, req.user.userId)
            .query(`SELECT Id FROM PQRS_Firmas WHERE UserId = @UserId`);

        const request = pool.request()
            .input('UserId', sql.Int, req.user.userId)
            .input('ImagenData', sql.NVarChar(sql.MAX), ImagenData)
            .input('FileName', sql.NVarChar, FileName || 'firma.png')
            .input('FileSize', sql.Int, bytes);

        if (existe.recordset.length === 0) {
            await request.query(`INSERT INTO PQRS_Firmas (UserId, ImagenData, FileName, FileSize)
                                 VALUES (@UserId, @ImagenData, @FileName, @FileSize)`);
        } else {
            await request.query(`UPDATE PQRS_Firmas
                                 SET ImagenData = @ImagenData, FileName = @FileName,
                                     FileSize = @FileSize, UpdatedAt = GETDATE()
                                 WHERE UserId = @UserId`);
        }

        res.json({ message: 'Firma guardada' });
    } catch (error) {
        console.error('Error saving firma:', error);
        res.status(500).json({ message: 'Error al guardar la firma' });
    }
};

// DELETE /api/firma  — elimina la firma propia
export const eliminarMiFirma = async (req, res) => {
    try {
        const pool = await connectDB();
        await pool.request()
            .input('UserId', sql.Int, req.user.userId)
            .query(`DELETE FROM PQRS_Firmas WHERE UserId = @UserId`);
        res.json({ message: 'Firma eliminada' });
    } catch (error) {
        console.error('Error deleting firma:', error);
        res.status(500).json({ message: 'Error al eliminar la firma' });
    }
};
