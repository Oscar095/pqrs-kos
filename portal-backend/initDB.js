import { sql, connectDB } from './config/db.js';

const initTables = async () => {
    try {
        const pool = await connectDB();

        // Create PQRS_Roles Table
        await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_Roles' AND xtype='U')
      CREATE TABLE PQRS_Roles (
        Id INT PRIMARY KEY IDENTITY(1,1),
        Name NVARCHAR(50) NOT NULL,
        Description NVARCHAR(255)
      );
    `);
        console.log('PQRS_Roles table ensured.');

        // Insert Default Roles
        await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM PQRS_Roles WHERE Id = 1)
      BEGIN
        SET IDENTITY_INSERT PQRS_Roles ON;
        INSERT INTO PQRS_Roles (Id, Name, Description) VALUES 
          (1, 'Admin', 'Acceso total al sistema'),
          (2, 'Gestor Externo', 'Gestiona las PQRS de clientes'),
          (3, 'Gestor Interno', 'Gestiona reportes de calidad interna'),
          (4, 'Consulta', 'Solo lectura y metricas'),
          (5, 'Operador', 'Solo puede crear reportes internos');
        SET IDENTITY_INSERT PQRS_Roles OFF;
      END
    `);
        console.log('Default Roles seeded.');

        // Create PQRS_Users Table
        await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_Users' AND xtype='U')
      CREATE TABLE PQRS_Users (
        Id INT PRIMARY KEY IDENTITY(1,1),
        Name NVARCHAR(100) NOT NULL,
        Email NVARCHAR(100) UNIQUE NOT NULL,
        PasswordHash NVARCHAR(255) NOT NULL,
        RoleId INT FOREIGN KEY REFERENCES PQRS_Roles(Id),
        Modules NVARCHAR(500) NULL,
        IsActive BIT DEFAULT 1,
        CreatedAt DATETIME DEFAULT GETDATE()
      );
    `);

        // Add Modules column if it doesn't exist (for existing DBs)
        await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='PQRS_Users' AND COLUMN_NAME='Modules')
        ALTER TABLE PQRS_Users ADD Modules NVARCHAR(500) NULL;
    `);
        console.log('PQRS_Users table ensured.');

        // Create PQRS_Tickets Table
        await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_Tickets' AND xtype='U')
      CREATE TABLE PQRS_Tickets (
        Id INT PRIMARY KEY IDENTITY(1,1),
        Tipo NVARCHAR(50) NOT NULL CHECK (Tipo IN ('Interna', 'Externa')),
        Estado NVARCHAR(50) NOT NULL DEFAULT 'Abierto' CHECK (Estado IN ('Abierto', 'En Revisión', 'Resuelto', 'Cerrado')),
        Prioridad NVARCHAR(50) NOT NULL DEFAULT 'Media' CHECK (Prioridad IN ('Alta', 'Media', 'Baja')),
        Titulo NVARCHAR(200) NOT NULL,
        Descripcion NVARCHAR(MAX) NOT NULL,
        -- Campos Externos (pueden ser nulos si es interna)
        Cliente_Nombre NVARCHAR(100),
        Cliente_Documento NVARCHAR(50),
        OrdenCompra NVARCHAR(50),
        -- Campos Internos (pueden ser nulos si es externa)
        LoteProduccion NVARCHAR(100),
        AreaDetecta NVARCHAR(100),
        -- Asignación y Fechas
        AssignedToUserId INT FOREIGN KEY REFERENCES PQRS_Users(Id) NULL,
        CreatedByUserId INT FOREIGN KEY REFERENCES PQRS_Users(Id) NULL,
        CreatedAt DATETIME DEFAULT GETDATE(),
        UpdatedAt DATETIME DEFAULT GETDATE(),
        ClosedAt DATETIME NULL
      );
    `);
        console.log('PQRS_Tickets table ensured.');

        // Create PQRS_History Table
        await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_History' AND xtype='U')
      CREATE TABLE PQRS_History (
        Id INT PRIMARY KEY IDENTITY(1,1),
        TicketId INT FOREIGN KEY REFERENCES PQRS_Tickets(Id) NOT NULL,
        UserId INT FOREIGN KEY REFERENCES PQRS_Users(Id) NOT NULL,
        ActionType NVARCHAR(100) NOT NULL,
        Comment NVARCHAR(MAX),
        CreatedAt DATETIME DEFAULT GETDATE()
      );
    `);
        console.log('PQRS_History table ensured.');

        // Create PQRS_Attachments Table
        await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_Attachments' AND xtype='U')
      CREATE TABLE PQRS_Attachments (
        Id INT PRIMARY KEY IDENTITY(1,1),
        TicketId INT FOREIGN KEY REFERENCES PQRS_Tickets(Id) NOT NULL,
        UploadedByUserId INT FOREIGN KEY REFERENCES PQRS_Users(Id) NOT NULL,
        FileName NVARCHAR(255) NOT NULL,
        StoredName NVARCHAR(255) NOT NULL,
        MimeType NVARCHAR(100),
        FileSize INT,
        CreatedAt DATETIME DEFAULT GETDATE()
      );
    `);
        console.log('PQRS_Attachments table ensured.');

        // ── Configuracion Tables ──────────────────────────────────────────

        // Tipos de Solicitud
        await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_TiposSolicitud' AND xtype='U')
      CREATE TABLE PQRS_TiposSolicitud (
        Id INT PRIMARY KEY IDENTITY(1,1),
        Nombre NVARCHAR(100) NOT NULL,
        Descripcion NVARCHAR(255),
        IsActive BIT DEFAULT 1,
        CreatedAt DATETIME DEFAULT GETDATE()
      );
    `);
        console.log('PQRS_TiposSolicitud table ensured.');

        // Motivos Maestros
        await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_MotivosMaestros' AND xtype='U')
      CREATE TABLE PQRS_MotivosMaestros (
        Id INT PRIMARY KEY IDENTITY(1,1),
        Nombre NVARCHAR(100) NOT NULL,
        TipoSolicitudId INT FOREIGN KEY REFERENCES PQRS_TiposSolicitud(Id) NULL,
        IsActive BIT DEFAULT 1,
        CreatedAt DATETIME DEFAULT GETDATE()
      );
    `);
        console.log('PQRS_MotivosMaestros table ensured.');

        // Motivos Detalle
        await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_MotivosDetalle' AND xtype='U')
      CREATE TABLE PQRS_MotivosDetalle (
        Id INT PRIMARY KEY IDENTITY(1,1),
        Nombre NVARCHAR(100) NOT NULL,
        MotivoMaestroId INT FOREIGN KEY REFERENCES PQRS_MotivosMaestros(Id) NOT NULL,
        IsActive BIT DEFAULT 1,
        CreatedAt DATETIME DEFAULT GETDATE()
      );
    `);
        console.log('PQRS_MotivosDetalle table ensured.');

        // Areas
        await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_Areas' AND xtype='U')
      CREATE TABLE PQRS_Areas (
        Id INT PRIMARY KEY IDENTITY(1,1),
        Nombre NVARCHAR(100) NOT NULL,
        Descripcion NVARCHAR(255),
        IsActive BIT DEFAULT 1,
        CreatedAt DATETIME DEFAULT GETDATE()
      );
    `);
        console.log('PQRS_Areas table ensured.');

        console.log('All Database Schema initialization complete.');
        process.exit(0);
    } catch (error) {
        console.error('Error initializing tables:', error);
        process.exit(1);
    }
};

initTables();
