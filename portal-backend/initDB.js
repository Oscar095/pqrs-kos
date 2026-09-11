import { sql, connectDB } from './config/db.js';
import { fileURLToPath } from 'url';

export const initTables = async () => {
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

    // Add TipoSolicitudId column to PQRS_Tickets if it doesn't exist (migration for existing DBs)
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='PQRS_Tickets' AND COLUMN_NAME='TipoSolicitudId')
        ALTER TABLE PQRS_Tickets ADD TipoSolicitudId INT NULL;
    `);

    // Add MotivoDetalleId column to PQRS_Tickets if it doesn't exist (migration for existing DBs)
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='PQRS_Tickets' AND COLUMN_NAME='MotivoDetalleId')
        ALTER TABLE PQRS_Tickets ADD MotivoDetalleId INT NULL;
    `);

    // Add NumeroFactura column to PQRS_Tickets if it doesn't exist
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='PQRS_Tickets' AND COLUMN_NAME='NumeroFactura')
        ALTER TABLE PQRS_Tickets ADD NumeroFactura NVARCHAR(100) NULL;
    `);

    // Add OrdenProduccion column to PQRS_Tickets if it doesn't exist
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='PQRS_Tickets' AND COLUMN_NAME='OrdenProduccion')
        ALTER TABLE PQRS_Tickets ADD OrdenProduccion NVARCHAR(100) NULL;
    `);

    // Add ValorReclamo column to PQRS_Tickets if it doesn't exist
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='PQRS_Tickets' AND COLUMN_NAME='ValorReclamo')
        ALTER TABLE PQRS_Tickets ADD ValorReclamo DECIMAL(18,2) NULL;
    `);

    // Add DocumentoTrazabilidad column to PQRS_Tickets if it doesn't exist
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='PQRS_Tickets' AND COLUMN_NAME='DocumentoTrazabilidad')
        ALTER TABLE PQRS_Tickets ADD DocumentoTrazabilidad NVARCHAR(200) NULL;
    `);

    // Create PQRS_Tickets Table
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_Tickets' AND xtype='U')
      CREATE TABLE PQRS_Tickets (
        Id INT PRIMARY KEY IDENTITY(1,1),
        Tipo NVARCHAR(50) NOT NULL CHECK (Tipo IN ('Interna', 'Externa')),
        Estado NVARCHAR(50) NOT NULL DEFAULT 'Abierto' CHECK (Estado IN ('Abierto', 'En Revision', 'En Progreso', 'Resuelto', 'Cerrado')),
        Prioridad NVARCHAR(50) NOT NULL DEFAULT 'Media' CHECK (Prioridad IN ('Alta', 'Media', 'Baja')),
        Titulo NVARCHAR(200) NOT NULL,
        Descripcion NVARCHAR(MAX) NOT NULL,
        Cliente_Nombre NVARCHAR(100),
        Cliente_Documento NVARCHAR(50),
        OrdenCompra NVARCHAR(50),
        NumeroFactura NVARCHAR(100),
        LoteProduccion NVARCHAR(100),
        AreaDetecta NVARCHAR(100),
        OrdenProduccion NVARCHAR(100),
        TipoSolicitudId INT NULL,
        MotivoDetalleId INT NULL,
        ValorReclamo DECIMAL(18,2) NULL,
        DocumentoTrazabilidad NVARCHAR(200) NULL,
        Consecutivo INT NULL,
        ReferenciaId INT NULL,
        Marca NVARCHAR(100) NULL,
        AssignedToUserId INT FOREIGN KEY REFERENCES PQRS_Users(Id) NULL,
        CreatedByUserId INT FOREIGN KEY REFERENCES PQRS_Users(Id) NULL,
        CreatedAt DATETIME DEFAULT GETDATE(),
        UpdatedAt DATETIME DEFAULT GETDATE(),
        ClosedAt DATETIME NULL
      );
    `);

    // Migration: normalize accented 'En Revisión' rows to 'En Revision' (matches the
    // frontend, which never used the accent) and widen the Estado CHECK constraint to
    // also allow 'En Progreso' (for existing DBs created before these states existed)
    await pool.request().query(`
      UPDATE PQRS_Tickets SET Estado = 'En Revision' WHERE Estado = N'En Revisión';
    `);
    await pool.request().query(`
      IF NOT EXISTS (
        SELECT 1 FROM sys.check_constraints cc
        JOIN sys.tables t ON cc.parent_object_id = t.object_id
        WHERE t.name = 'PQRS_Tickets' AND cc.definition LIKE '%En Progreso%'
      )
      BEGIN
        DECLARE @oldConstraint NVARCHAR(200);
        SELECT @oldConstraint = cc.name
        FROM sys.check_constraints cc
        JOIN sys.tables t ON cc.parent_object_id = t.object_id
        JOIN sys.columns col ON col.object_id = t.object_id AND col.column_id = cc.parent_column_id
        WHERE t.name = 'PQRS_Tickets' AND col.name = 'Estado';

        IF @oldConstraint IS NOT NULL
          EXEC('ALTER TABLE PQRS_Tickets DROP CONSTRAINT [' + @oldConstraint + ']');

        ALTER TABLE PQRS_Tickets ADD CONSTRAINT CK_PQRS_Tickets_Estado
          CHECK (Estado IN ('Abierto', 'En Revision', 'En Progreso', 'Resuelto', 'Cerrado'));
      END
    `);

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

    // Migration: marca de la ultima edicion de un comentario. El autor puede
    // corregir lo que escribio durante la primera hora (ver updateHistoryComment);
    // la fecha queda registrada para que el historial no mienta.
    await pool.request().query(`
      IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_NAME='PQRS_History' AND COLUMN_NAME='EditedAt'
      )
      ALTER TABLE PQRS_History ADD EditedAt DATETIME NULL;
    `);

    // Migration: Add HistoryId column to PQRS_Attachments
    await pool.request().query(`
      IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_NAME='PQRS_Attachments' AND COLUMN_NAME='HistoryId'
      )
      ALTER TABLE PQRS_Attachments ADD HistoryId INT NULL;
    `);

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

    // Motivos Maestros (independientes, sin FK a TiposSolicitud)
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_MotivosMaestros' AND xtype='U')
      CREATE TABLE PQRS_MotivosMaestros (
        Id INT PRIMARY KEY IDENTITY(1,1),
        Nombre NVARCHAR(100) NOT NULL,
        IsActive BIT DEFAULT 1,
        CreatedAt DATETIME DEFAULT GETDATE()
      );
    `);

    // Motivos Detalle (anidados bajo Maestros)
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

    // Aprobadores (catálogo de personas que aprueban)
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_Aprobadores' AND xtype='U')
      CREATE TABLE PQRS_Aprobadores (
        Id INT PRIMARY KEY IDENTITY(1,1),
        Nombre NVARCHAR(150) NOT NULL,
        Cargo NVARCHAR(100),
        IsActive BIT DEFAULT 1,
        CreatedAt DATETIME DEFAULT GETDATE()
      );
    `);

    // ── Aprobaciones de Defectos Tables ────────────────────────────────────────

    // Tipos de Defecto (configuración)
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_TiposDefecto' AND xtype='U')
      CREATE TABLE PQRS_TiposDefecto (
        Id INT PRIMARY KEY IDENTITY(1,1),
        Nombre NVARCHAR(100) NOT NULL,
        Descripcion NVARCHAR(255),
        IsActive BIT DEFAULT 1,
        CreatedAt DATETIME DEFAULT GETDATE()
      );
    `);

    // Aprobaciones (registros principales)
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_Aprobaciones' AND xtype='U')
      CREATE TABLE PQRS_Aprobaciones (
        Id INT PRIMARY KEY IDENTITY(1,1),
        TipoDefectoId INT FOREIGN KEY REFERENCES PQRS_TiposDefecto(Id),
        AprobadoPorUserId INT FOREIGN KEY REFERENCES PQRS_Users(Id) NOT NULL,
        FechaAprobacion DATE NOT NULL,
        Observaciones NVARCHAR(MAX),
        CreatedByUserId INT FOREIGN KEY REFERENCES PQRS_Users(Id),
        IsActive BIT DEFAULT 1,
        CreatedAt DATETIME DEFAULT GETDATE(),
        UpdatedAt DATETIME DEFAULT GETDATE()
      );
    `);

    // Aprobaciones Adjuntos (fotos del defecto)
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_AprobacionesAdjuntos' AND xtype='U')
      CREATE TABLE PQRS_AprobacionesAdjuntos (
        Id INT PRIMARY KEY IDENTITY(1,1),
        AprobacionId INT FOREIGN KEY REFERENCES PQRS_Aprobaciones(Id),
        UploadedByUserId INT FOREIGN KEY REFERENCES PQRS_Users(Id),
        FileName NVARCHAR(255),
        StoredName NVARCHAR(255),
        MimeType NVARCHAR(100),
        FileSize INT,
        CreatedAt DATETIME DEFAULT GETDATE()
      );
    `);

    // ── Registros y Evidencias Tables ─────────────────────────────────────────

    // PQRS_Registros: registros de evidencia por área y tipo de defecto
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_Registros' AND xtype='U')
      CREATE TABLE PQRS_Registros (
        Id                INT PRIMARY KEY IDENTITY(1,1),
        AreaId            INT NULL FOREIGN KEY REFERENCES PQRS_Areas(Id),
        TipoDefectoId     INT NULL FOREIGN KEY REFERENCES PQRS_TiposDefecto(Id),
        ResponsableUserId INT NOT NULL FOREIGN KEY REFERENCES PQRS_Users(Id),
        AprobacionId      INT NULL FOREIGN KEY REFERENCES PQRS_Aprobaciones(Id),
        FechaRegistro     DATE NOT NULL,
        Titulo            NVARCHAR(200) NOT NULL,
        Descripcion       NVARCHAR(MAX) NULL,
        CreatedByUserId   INT FOREIGN KEY REFERENCES PQRS_Users(Id),
        IsActive          BIT DEFAULT 1,
        CreatedAt         DATETIME DEFAULT GETDATE(),
        UpdatedAt         DATETIME DEFAULT GETDATE()
      );
    `);

    // PQRS_RegistrosAdjuntos: imágenes del registro (blob path: evidencias/{id}/...)
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_RegistrosAdjuntos' AND xtype='U')
      CREATE TABLE PQRS_RegistrosAdjuntos (
        Id               INT PRIMARY KEY IDENTITY(1,1),
        RegistroId       INT NOT NULL FOREIGN KEY REFERENCES PQRS_Registros(Id),
        UploadedByUserId INT FOREIGN KEY REFERENCES PQRS_Users(Id),
        FileName         NVARCHAR(255),
        StoredName       NVARCHAR(500),
        MimeType         NVARCHAR(100),
        FileSize         INT,
        CreatedAt        DATETIME DEFAULT GETDATE()
      );
    `);

    // Migration: Add AprobadorId column to PQRS_Aprobaciones (nuevo catálogo de aprobadores)
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='PQRS_Aprobaciones' AND COLUMN_NAME='AprobadorId')
        ALTER TABLE PQRS_Aprobaciones ADD AprobadorId INT NULL;
    `);

    // Migration: Make AprobadoPorUserId nullable (ahora se usa AprobadorId del catálogo)
    await pool.request().query(`
      IF EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_NAME='PQRS_Aprobaciones' AND COLUMN_NAME='AprobadoPorUserId' AND IS_NULLABLE='NO'
      )
      ALTER TABLE PQRS_Aprobaciones ALTER COLUMN AprobadoPorUserId INT NULL;
    `);

    // Create PQRS_PlanesAccion Table (Action Plans linked to tickets)
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_PlanesAccion' AND xtype='U')
      CREATE TABLE PQRS_PlanesAccion (
        Id                INT PRIMARY KEY IDENTITY(1,1),
        TicketId          INT NOT NULL FOREIGN KEY REFERENCES PQRS_Tickets(Id),
        Que               NVARCHAR(500) NOT NULL,
        Quien             NVARCHAR(200) NOT NULL,
        FechaCreacion     DATETIME DEFAULT GETDATE(),
        FechaCompromiso   DATE NOT NULL,
        FechaCierreReal   DATE NULL,
        Observaciones     NVARCHAR(MAX) NULL,
        Estado            NVARCHAR(50) DEFAULT 'Pendiente',
        CreatedByUserId   INT FOREIGN KEY REFERENCES PQRS_Users(Id),
        IsActive          BIT DEFAULT 1,
        CreatedAt         DATETIME DEFAULT GETDATE(),
        UpdatedAt         DATETIME DEFAULT GETDATE()
      );
    `);

    // ── Base Capa — Planes de Acción de Auditorías ────────────────────────────

    // Tabla principal
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_BaseCapa' AND xtype='U')
      CREATE TABLE PQRS_BaseCapa (
        Id                  INT PRIMARY KEY IDENTITY(1,1),
        NumeroAuditoria     NVARCHAR(100) NULL,
        TipoHallazgo        NVARCHAR(50) NOT NULL DEFAULT 'No Conformidad'
                              CHECK (TipoHallazgo IN ('No Conformidad','Observacion','Oportunidad de Mejora')),
        Criterio            NVARCHAR(200) NULL,
        Auditor             NVARCHAR(200) NULL,
        Causa               NVARCHAR(MAX) NOT NULL,
        CausaRaiz           NVARCHAR(MAX) NULL,
        Descripcion         NVARCHAR(MAX) NOT NULL,
        AccionCorrectiva    NVARCHAR(MAX) NULL,
        AreaId              INT NULL FOREIGN KEY REFERENCES PQRS_Areas(Id),
        ResponsableUserId   INT NOT NULL FOREIGN KEY REFERENCES PQRS_Users(Id),
        Avance              INT NOT NULL DEFAULT 0 CHECK (Avance BETWEEN 0 AND 100),
        Estado              NVARCHAR(50) NOT NULL DEFAULT 'Abierto'
                              CHECK (Estado IN ('Abierto','En Progreso','Cerrado','Vencido')),
        FechaHallazgo       DATE NULL,
        FechaCompromiso     DATE NULL,
        FechaCierreReal     DATE NULL,
        UltimoSeguimientoId INT NULL,
        CreatedByUserId     INT FOREIGN KEY REFERENCES PQRS_Users(Id),
        IsActive            BIT DEFAULT 1,
        CreatedAt           DATETIME DEFAULT GETDATE(),
        UpdatedAt           DATETIME DEFAULT GETDATE()
      );
    `);

    // Adjuntos de Base Capa
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_BaseCapaAdjuntos' AND xtype='U')
      CREATE TABLE PQRS_BaseCapaAdjuntos (
        Id               INT PRIMARY KEY IDENTITY(1,1),
        BaseCapaId       INT NOT NULL FOREIGN KEY REFERENCES PQRS_BaseCapa(Id),
        UploadedByUserId INT FOREIGN KEY REFERENCES PQRS_Users(Id),
        FileName         NVARCHAR(255) NOT NULL,
        StoredName       NVARCHAR(500) NOT NULL,
        MimeType         NVARCHAR(100),
        FileSize         INT,
        CreatedAt        DATETIME DEFAULT GETDATE()
      );
    `);

    // Seguimientos de Base Capa
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_BaseCapaSeguimientos' AND xtype='U')
      CREATE TABLE PQRS_BaseCapaSeguimientos (
        Id               INT PRIMARY KEY IDENTITY(1,1),
        BaseCapaId       INT NOT NULL FOREIGN KEY REFERENCES PQRS_BaseCapa(Id),
        Comentario       NVARCHAR(MAX) NOT NULL,
        AvanceAnterior   INT NOT NULL DEFAULT 0,
        AvanceNuevo      INT NOT NULL DEFAULT 0,
        FechaSeguimiento DATE NOT NULL,
        CreatedByUserId  INT FOREIGN KEY REFERENCES PQRS_Users(Id),
        CreatedAt        DATETIME DEFAULT GETDATE()
      );
    `);

    // FK circular: UltimoSeguimientoId → PQRS_BaseCapaSeguimientos
    await pool.request().query(`
      IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
        JOIN INFORMATION_SCHEMA.KEY_COLUMN_USAGE kcu ON rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
        WHERE kcu.TABLE_NAME = 'PQRS_BaseCapa' AND kcu.COLUMN_NAME = 'UltimoSeguimientoId'
      )
      ALTER TABLE PQRS_BaseCapa
        ADD CONSTRAINT FK_BaseCapa_UltimoSeguimiento
        FOREIGN KEY (UltimoSeguimientoId) REFERENCES PQRS_BaseCapaSeguimientos(Id);
    `);

    // ── Referencias (Ítems) + Consecutivo por tipo + Marca ────────────────────

    // Catálogo de Referencias (ítems de producto)
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_Referencias' AND xtype='U')
      CREATE TABLE PQRS_Referencias (
        Id INT PRIMARY KEY IDENTITY(1,1),
        Nombre NVARCHAR(100) NOT NULL,
        Descripcion NVARCHAR(255),
        IsActive BIT DEFAULT 1,
        CreatedAt DATETIME DEFAULT GETDATE()
      );
    `);

    // Migration: Add Consecutivo column to PQRS_Tickets
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='PQRS_Tickets' AND COLUMN_NAME='Consecutivo')
        ALTER TABLE PQRS_Tickets ADD Consecutivo INT NULL;
    `);

    // Migration: Add ReferenciaId column to PQRS_Tickets
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='PQRS_Tickets' AND COLUMN_NAME='ReferenciaId')
        ALTER TABLE PQRS_Tickets ADD ReferenciaId INT NULL;
    `);

    // Migration: Add Marca column to PQRS_Tickets
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='PQRS_Tickets' AND COLUMN_NAME='Marca')
        ALTER TABLE PQRS_Tickets ADD Marca NVARCHAR(100) NULL;
    `);

    // FK ReferenciaId → PQRS_Referencias
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name='FK_Tickets_Referencia')
        ALTER TABLE PQRS_Tickets
          ADD CONSTRAINT FK_Tickets_Referencia FOREIGN KEY (ReferenciaId) REFERENCES PQRS_Referencias(Id);
    `);

    // Backfill: renumera los tickets existentes por tipo según orden de creación.
    // Solo corre cuando hay filas sin consecutivo (una única vez tras agregar la columna);
    // después los códigos publicados no se vuelven a renumerar.
    await pool.request().query(`
      IF EXISTS (SELECT 1 FROM PQRS_Tickets WHERE Consecutivo IS NULL)
      BEGIN
        ;WITH cte AS (
          SELECT Id, ROW_NUMBER() OVER (PARTITION BY Tipo ORDER BY CreatedAt ASC, Id ASC) AS rn
          FROM PQRS_Tickets
        )
        UPDATE t SET Consecutivo = cte.rn
        FROM PQRS_Tickets t INNER JOIN cte ON t.Id = cte.Id;
      END
    `);

    // Índice único filtrado: garantiza que no haya consecutivos duplicados por tipo
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='UX_Tickets_Tipo_Consecutivo')
        CREATE UNIQUE INDEX UX_Tickets_Tipo_Consecutivo
          ON PQRS_Tickets (Tipo, Consecutivo) WHERE Consecutivo IS NOT NULL;
    `);

    // ── Investigacion del reclamo (formato F-035, hoja BASE CAPA) ─────────────
    // Una investigacion por ticket. El consecutivo del Excel se reemplaza por el
    // codigo del ticket, que ya es unico por tipo.
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_Investigaciones' AND xtype='U')
      CREATE TABLE PQRS_Investigaciones (
        Id                    INT PRIMARY KEY IDENTITY(1,1),
        TicketId              INT NOT NULL FOREIGN KEY REFERENCES PQRS_Tickets(Id),
        FechaRecepcion        DATE NULL,
        ClienteNombre         NVARCHAR(300) NULL,
        Fuente                NVARCHAR(150) NULL,
        TipoDefecto           NVARCHAR(200) NULL,
        TipoAccion            NVARCHAR(100) NULL,
        ProcesosInvolucrados  NVARCHAR(300) NULL,
        ReportadoPor          NVARCHAR(300) NULL,
        FechaRespuesta        DATE NULL,
        Descripcion           NVARCHAR(MAX) NULL,
        AnalisisCausa         NVARCHAR(MAX) NULL,
        CausaRaiz             NVARCHAR(MAX) NULL,
        ElaboradoPor          NVARCHAR(200) NULL,
        CargoElaborado        NVARCHAR(200) NULL,
        EficaciaMetodo        NVARCHAR(MAX) NULL,
        EficaciaEvidencia     NVARCHAR(MAX) NULL,
        EficaciaFecha         DATE NULL,
        Estado                NVARCHAR(30) DEFAULT 'Borrador',
        FinalizadaAt          DATETIME NULL,
        FinalizadaPorUserId   INT NULL FOREIGN KEY REFERENCES PQRS_Users(Id),
        CreatedByUserId       INT FOREIGN KEY REFERENCES PQRS_Users(Id),
        CreatedAt             DATETIME DEFAULT GETDATE(),
        UpdatedAt             DATETIME DEFAULT GETDATE()
      );
    `);

    // Una sola investigacion por ticket
    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='UX_Investigaciones_TicketId')
        CREATE UNIQUE INDEX UX_Investigaciones_TicketId ON PQRS_Investigaciones (TicketId);
    `);

    // Acciones del formato: Tipo 'Correccion' (inmediata) o 'Correctiva'
    // (correctiva/preventiva). Las 'Correctiva' se vuelcan a PQRS_PlanesAccion
    // al finalizar; PlanAccionId guarda ese vinculo para no duplicarlas.
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_InvestigacionAcciones' AND xtype='U')
      CREATE TABLE PQRS_InvestigacionAcciones (
        Id                INT PRIMARY KEY IDENTITY(1,1),
        InvestigacionId   INT NOT NULL FOREIGN KEY REFERENCES PQRS_Investigaciones(Id),
        Tipo              NVARCHAR(20) NOT NULL,
        Accion            NVARCHAR(1000) NULL,
        Responsable       NVARCHAR(200) NULL,
        Fecha             DATE NULL,
        PlanAccionId      INT NULL FOREIGN KEY REFERENCES PQRS_PlanesAccion(Id),
        Orden             INT DEFAULT 0
      );
    `);

    // Evaluacion de la eficacia: el formato admite varias evaluaciones, no una
    // sola. Las columnas Eficacia* de PQRS_Investigaciones quedan como legado
    // de las investigaciones que se guardaron con una unica evaluacion.
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_InvestigacionEficacia' AND xtype='U')
      CREATE TABLE PQRS_InvestigacionEficacia (
        Id                INT PRIMARY KEY IDENTITY(1,1),
        InvestigacionId   INT NOT NULL FOREIGN KEY REFERENCES PQRS_Investigaciones(Id),
        Metodo            NVARCHAR(MAX) NULL,
        EvidenciaEsperada NVARCHAR(500) NULL,
        FechaEvaluacion   DATE NULL,
        Orden             INT DEFAULT 0
      );
    `);

    // Firma digital: una por usuario. La imagen se guarda como data URI en la
    // propia fila y NUNCA se expone por un identificador de usuario, para que
    // solo el dueno de la cuenta pueda consultarla.
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_Firmas' AND xtype='U')
      CREATE TABLE PQRS_Firmas (
        Id          INT PRIMARY KEY IDENTITY(1,1),
        UserId      INT NOT NULL FOREIGN KEY REFERENCES PQRS_Users(Id),
        ImagenData  NVARCHAR(MAX) NOT NULL,
        FileName    NVARCHAR(255) NULL,
        FileSize    INT NULL,
        CreatedAt   DATETIME DEFAULT GETDATE(),
        UpdatedAt   DATETIME DEFAULT GETDATE()
      );
    `);

    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='UX_Firmas_UserId')
        CREATE UNIQUE INDEX UX_Firmas_UserId ON PQRS_Firmas (UserId);
    `);

    // Firma estampada en la investigacion. Se guarda una copia de la imagen para
    // que el documento quede firmado como un papel: quien lo imprima despues ve
    // la firma de quien la elaboro. Solo el dueno puede estamparla (ver
    // firmarInvestigacion, que no acepta imagenes del cliente).
    await pool.request().query(`
      IF COL_LENGTH('PQRS_Investigaciones', 'FirmaImagen') IS NULL
        ALTER TABLE PQRS_Investigaciones ADD FirmaImagen NVARCHAR(MAX) NULL;
    `);
    await pool.request().query(`
      IF COL_LENGTH('PQRS_Investigaciones', 'FirmaUserId') IS NULL
        ALTER TABLE PQRS_Investigaciones ADD FirmaUserId INT NULL;
    `);
    await pool.request().query(`
      IF COL_LENGTH('PQRS_Investigaciones', 'FirmaNombre') IS NULL
        ALTER TABLE PQRS_Investigaciones ADD FirmaNombre NVARCHAR(200) NULL;
    `);
    await pool.request().query(`
      IF COL_LENGTH('PQRS_Investigaciones', 'FirmaAt') IS NULL
        ALTER TABLE PQRS_Investigaciones ADD FirmaAt DATETIME NULL;
    `);

    // Evidencia fotografica de la investigacion: seleccion de cuales adjuntos
    // del ticket se incluyen en el documento. Las fotos viven en PQRS_Attachments
    // como cualquier otro adjunto; aqui solo se guarda que se eligio y su orden.
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_InvestigacionEvidencias' AND xtype='U')
      CREATE TABLE PQRS_InvestigacionEvidencias (
        Id                INT PRIMARY KEY IDENTITY(1,1),
        InvestigacionId   INT NOT NULL FOREIGN KEY REFERENCES PQRS_Investigaciones(Id),
        AttachmentId      INT NOT NULL FOREIGN KEY REFERENCES PQRS_Attachments(Id),
        Orden             INT DEFAULT 0
      );
    `);

    // Carta de respuesta al cliente (formato del Word "RESPUESTA RECLAMO").
    // Una por ticket.
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_CartasRespuesta' AND xtype='U')
      CREATE TABLE PQRS_CartasRespuesta (
        Id              INT PRIMARY KEY IDENTITY(1,1),
        TicketId        INT NOT NULL FOREIGN KEY REFERENCES PQRS_Tickets(Id),
        Ciudad          NVARCHAR(120) NULL,
        Fecha           DATE NULL,
        Destinatario    NVARCHAR(300) NULL,
        Asunto          NVARCHAR(500) NULL,
        Cuerpo          NVARCHAR(MAX) NULL,
        Despedida       NVARCHAR(120) NULL,
        FirmanteNombre  NVARCHAR(200) NULL,
        FirmanteCargo   NVARCHAR(200) NULL,
        CreatedByUserId INT FOREIGN KEY REFERENCES PQRS_Users(Id),
        CreatedAt       DATETIME DEFAULT GETDATE(),
        UpdatedAt       DATETIME DEFAULT GETDATE()
      );
    `);

    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='UX_CartasRespuesta_TicketId')
        CREATE UNIQUE INDEX UX_CartasRespuesta_TicketId ON PQRS_CartasRespuesta (TicketId);
    `);

    // Evidencias del seguimiento a un plan de accion: imagenes o archivos que
    // respaldan lo que se anota en las observaciones.
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_PlanesAccionAdjuntos' AND xtype='U')
      CREATE TABLE PQRS_PlanesAccionAdjuntos (
        Id               INT PRIMARY KEY IDENTITY(1,1),
        PlanAccionId     INT NOT NULL FOREIGN KEY REFERENCES PQRS_PlanesAccion(Id),
        UploadedByUserId INT FOREIGN KEY REFERENCES PQRS_Users(Id),
        FileName         NVARCHAR(255),
        StoredName       NVARCHAR(255),
        MimeType         NVARCHAR(100),
        FileSize         INT,
        CreatedAt        DATETIME DEFAULT GETDATE()
      );
    `);

    // Area que detecta el hallazgo. Aplica a las investigaciones de PQRS
    // internas, donde no hay cliente sino un area que reporta.
    await pool.request().query(`
      IF COL_LENGTH('PQRS_Investigaciones', 'Area') IS NULL
        ALTER TABLE PQRS_Investigaciones ADD Area NVARCHAR(200) NULL;
    `);

    // Copia persistente del listado de clientes de SIESA. La cache en memoria se
    // pierde en cada reinicio del servicio, y volver a pedirla en frio tarda
    // ~16 segundos: si esa peticion falla, el formulario se quedaba con la
    // lista corta del historial. Con esta tabla siempre hay listado completo.
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='PQRS_ClientesSiesa' AND xtype='U')
      CREATE TABLE PQRS_ClientesSiesa (
        Id            INT PRIMARY KEY IDENTITY(1,1),
        Nombre        NVARCHAR(300) NOT NULL,
        ActualizadoAt DATETIME DEFAULT GETDATE()
      );
    `);

    await pool.request().query(`
      IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='UX_ClientesSiesa_Nombre')
        CREATE UNIQUE INDEX UX_ClientesSiesa_Nombre ON PQRS_ClientesSiesa (Nombre);
    `);

    console.log('Database schema initialization complete.');
};

// Allow standalone execution: node initDB.js
if (process.argv[1] === fileURLToPath(import.meta.url)) {
    initTables()
        .then(() => process.exit(0))
        .catch(e => { console.error(e); process.exit(1); });
}
