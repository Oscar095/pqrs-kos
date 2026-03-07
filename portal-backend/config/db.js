import sql from 'mssql';
import dotenv from 'dotenv';

dotenv.config();

const dbConfig = {
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    options: {
        encrypt: true,
        trustServerCertificate: true,
        connectTimeout: 30000
    },
    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
    }
};

let poolPromise;

export const connectDB = async () => {
    try {
        poolPromise = await sql.connect(dbConfig);
        console.log('Connected to Azure SQL Database successfully');
        return poolPromise;
    } catch (err) {
        console.error('Database connection failed!', err);
        throw err;
    }
};

export { sql, poolPromise };
