import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync, readdirSync } from 'fs';
import { sql, connectDB } from './config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

// Middleware
app.use(cors());
// El limite por defecto (100 KB) no alcanza para la firma digital, que viaja
// como PNG en base64. El tamano real se valida en el controlador de firmas.
app.use(express.json({ limit: '2mb' }));

import authRoutes from './routes/authRoutes.js';
import pqrsRoutes from './routes/pqrsRoutes.js';
import usersRoutes from './routes/usersRoutes.js';
import configuracionRoutes from './routes/configuracionRoutes.js';
import siesaRoutes from './routes/siesaRoutes.js';
import aprobacionesRoutes from './routes/aprobacionesRoutes.js';
import evidenciasRoutes from './routes/evidenciasRoutes.js';
import planesAccionRoutes from './routes/planesAccionRoutes.js';
import baseCapaRoutes from './routes/baseCapaRoutes.js';
import investigacionRoutes from './routes/investigacionRoutes.js';
import firmaRoutes from './routes/firmaRoutes.js';
import cartaRespuestaRoutes from './routes/cartaRespuestaRoutes.js';
import bdReclamosRoutes from './routes/bdReclamosRoutes.js';

// Health check + deployment diagnostics
app.get('/api/health', (req, res) => {
    const publicDir = join(__dirname, 'public');
    const indexExists = existsSync(join(publicDir, 'index.html'));
    let publicFiles = [];
    try { publicFiles = readdirSync(publicDir); } catch (e) { publicFiles = [`ERROR: ${e.message}`]; }
    res.json({
        status: 'ok',
        message: 'PQRS Portal Backend is running',
        cwd: process.cwd(),
        __dirname,
        publicDir,
        indexHtmlExists: indexExists,
        publicFiles,
        nodeVersion: process.version
    });
});

// Register routes
app.use('/api/auth', authRoutes);
app.use('/api/pqrs', pqrsRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/configuracion', configuracionRoutes);
app.use('/api/siesa', siesaRoutes);
app.use('/api/aprobaciones', aprobacionesRoutes);
app.use('/api/evidencias', evidenciasRoutes);
app.use('/api/planes-accion', planesAccionRoutes);
app.use('/api/base-capa', baseCapaRoutes);
app.use('/api/investigacion', investigacionRoutes);
app.use('/api/firma', firmaRoutes);
app.use('/api/carta-respuesta', cartaRespuestaRoutes);
app.use('/api/bd-reclamos', bdReclamosRoutes);

// Serve React frontend static files
const publicDir = join(__dirname, 'public');
const indexHtml = join(publicDir, 'index.html');

console.log('=== DEPLOYMENT INFO ===');
console.log('__dirname:', __dirname);
console.log('publicDir:', publicDir);
console.log('index.html exists:', existsSync(indexHtml));
try {
    console.log('public/ contents:', readdirSync(publicDir));
} catch (e) {
    console.log('public/ directory NOT FOUND:', e.message);
}
console.log('=======================');

if (existsSync(publicDir)) {
    app.use(express.static(publicDir));
}

// SPA catch-all: serve index.html for any non-API route
app.get('/{*path}', (req, res) => {
    if (existsSync(indexHtml)) {
        res.sendFile(indexHtml);
    } else {
        res.status(404).send('Frontend not deployed. Check /api/health for diagnostics.');
    }
});

// Start HTTP server immediately so Azure health checks pass
import { initTables } from './initDB.js';

app.listen(PORT, async () => {
    console.log(`Server running on port ${PORT}`);
    try {
        await connectDB();
        console.log('Database connected successfully');
        await initTables();
    } catch (error) {
        console.error('Failed to connect to database or init tables:', error);
    }
});
