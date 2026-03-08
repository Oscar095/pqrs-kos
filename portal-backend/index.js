import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';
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

// Routes Placeholder
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: 'PQRS Portal Backend is running' });
});

// Register routes
app.use('/api/auth', authRoutes);
app.use('/api/pqrs', pqrsRoutes);
app.use('/api/users', usersRoutes);

// Serve React frontend static files
const publicDir = join(__dirname, 'public');
const indexHtml = join(publicDir, 'index.html');
app.use(express.static(publicDir));
app.get('*', (req, res) => {
    if (existsSync(indexHtml)) {
        res.sendFile(indexHtml);
    } else {
        res.status(503).json({ error: 'Frontend not built. Please check deployment configuration.' });
    }
});

// Start server and connect to DB
const startServer = async () => {
    try {
        await connectDB();
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
};

startServer();
