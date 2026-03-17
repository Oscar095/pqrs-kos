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
app.use(express.json());

import authRoutes from './routes/authRoutes.js';
import pqrsRoutes from './routes/pqrsRoutes.js';
import usersRoutes from './routes/usersRoutes.js';
import configuracionRoutes from './routes/configuracionRoutes.js';
<<<<<<< HEAD
import facturasRoutes from './routes/facturasRoutes.js';
=======
import siesaRoutes from './routes/siesaRoutes.js';
>>>>>>> 3034972a282a00038c2c1a663c14a8ff7680246e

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
<<<<<<< HEAD
app.use('/api/facturas', facturasRoutes);
=======
app.use('/api/siesa', siesaRoutes);
>>>>>>> 3034972a282a00038c2c1a663c14a8ff7680246e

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
