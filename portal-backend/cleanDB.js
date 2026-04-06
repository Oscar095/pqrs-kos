import { connectDB } from './config/db.js';
import { fileURLToPath } from 'url';

const cleanDatabase = async () => {
    const pool = await connectDB();

    console.log('\n=== LIMPIEZA DE BASE DE DATOS PARA PRODUCCIÓN ===\n');

    const tables = [
        'PQRS_RegistrosAdjuntos',
        'PQRS_AprobacionesAdjuntos',
        'PQRS_History',
        'PQRS_Attachments',
        'PQRS_Registros',
        'PQRS_Aprobaciones',
        'PQRS_Tickets',
    ];

    for (const table of tables) {
        const result = await pool.request().query(`DELETE FROM ${table}`);
        console.log(`✓ ${table}: ${result.rowsAffected[0]} filas eliminadas`);
    }

    console.log('\n--- Reseteando contadores IDENTITY ---\n');

    for (const table of tables) {
        await pool.request().query(`DBCC CHECKIDENT ('${table}', RESEED, 0)`);
        console.log(`✓ ${table}: IDENTITY reseteado a 0`);
    }

    console.log('\n=== LIMPIEZA COMPLETADA ===');
    console.log('Tablas conservadas: PQRS_Roles, PQRS_Users, PQRS_TiposSolicitud,');
    console.log('  PQRS_MotivosMaestros, PQRS_MotivosDetalle, PQRS_Areas,');
    console.log('  PQRS_Aprobadores, PQRS_TiposDefecto\n');
    console.log('AVISO: Los archivos en Azure Blob Storage NO fueron eliminados.');
    console.log('  Limpia manualmente los contenedores pqrs-attachments e images desde el portal de Azure si es necesario.\n');
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    cleanDatabase()
        .then(() => process.exit(0))
        .catch(e => { console.error('Error durante la limpieza:', e); process.exit(1); });
}
