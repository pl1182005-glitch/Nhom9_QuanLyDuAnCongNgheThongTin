IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    CREATE TABLE [InventoryTransactions] (
        [Id] bigint NOT NULL IDENTITY,
        [InventoryVehicleId] uniqueidentifier NOT NULL,
        [ShowroomId] uniqueidentifier NOT NULL,
        [OrderId] uniqueidentifier NULL,
        [ActorUserId] uniqueidentifier NULL,
        [TransactionType] nvarchar(25) NOT NULL,
        [Note] nvarchar(400) NOT NULL,
        [CorrelationId] nvarchar(100) NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_InventoryTransactions] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    CREATE TABLE [OutboxMessages] (
        [Id] uniqueidentifier NOT NULL,
        [MessageId] uniqueidentifier NOT NULL,
        [EventType] nvarchar(150) NOT NULL,
        [EventVersion] nvarchar(16) NOT NULL,
        [CorrelationId] nvarchar(100) NOT NULL,
        [Producer] nvarchar(100) NOT NULL,
        [PayloadJson] nvarchar(max) NOT NULL,
        [OccurredAtUtc] datetime2(7) NOT NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        [ProcessedAtUtc] datetime2(7) NULL,
        [RetryCount] int NOT NULL,
        [NextAttemptAtUtc] datetime2(7) NOT NULL,
        [LastError] nvarchar(1000) NULL,
        CONSTRAINT [PK_OutboxMessages] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    CREATE TABLE [ProcessedMessages] (
        [MessageId] uniqueidentifier NOT NULL,
        [ConsumerName] nvarchar(150) NOT NULL,
        [EventType] nvarchar(150) NOT NULL,
        [ProcessedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_ProcessedMessages] PRIMARY KEY ([MessageId], [ConsumerName])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    CREATE TABLE [Showrooms] (
        [Id] uniqueidentifier NOT NULL,
        [Code] nvarchar(40) NOT NULL,
        [Name] nvarchar(150) NOT NULL,
        [City] nvarchar(80) NOT NULL,
        [Address] nvarchar(300) NOT NULL,
        [Phone] nvarchar(30) NOT NULL,
        [OpeningHours] nvarchar(120) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        CONSTRAINT [PK_Showrooms] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    CREATE TABLE [InventoryVehicles] (
        [Id] uniqueidentifier NOT NULL,
        [Vin] nvarchar(17) NOT NULL,
        [ShowroomId] uniqueidentifier NOT NULL,
        [CarVariantId] uniqueidentifier NULL,
        [BrandName] nvarchar(100) NOT NULL,
        [ModelName] nvarchar(150) NOT NULL,
        [ModelSlug] nvarchar(180) NOT NULL,
        [VariantName] nvarchar(150) NOT NULL,
        [ExteriorColor] nvarchar(100) NOT NULL,
        [ModelYear] int NOT NULL,
        [SellingPrice] decimal(19,2) NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [IsDeleted] bit NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_InventoryVehicles] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_InventoryVehicles_SellingPrice] CHECK ([SellingPrice] >= 0),
        CONSTRAINT [FK_InventoryVehicles_Showrooms_ShowroomId] FOREIGN KEY ([ShowroomId]) REFERENCES [Showrooms] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    CREATE TABLE [VehicleReservations] (
        [Id] uniqueidentifier NOT NULL,
        [InventoryVehicleId] uniqueidentifier NOT NULL,
        [OrderId] uniqueidentifier NOT NULL,
        [CustomerId] uniqueidentifier NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [ReservedAtUtc] datetime2(7) NOT NULL,
        [ExpiresAtUtc] datetime2(7) NOT NULL,
        [ReleasedAtUtc] datetime2(7) NULL,
        [ReleaseReason] nvarchar(250) NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_VehicleReservations] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_VehicleReservations_InventoryVehicles_InventoryVehicleId] FOREIGN KEY ([InventoryVehicleId]) REFERENCES [InventoryVehicles] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    CREATE INDEX [IX_InventoryTransactions_CreatedAtUtc] ON [InventoryTransactions] ([CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_InventoryVehicles_ShowroomModelStatus] ON [InventoryVehicles] ([ShowroomId], [ModelSlug], [Status]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_InventoryVehicles_Vin] ON [InventoryVehicles] ([Vin]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_OutboxMessages_MessageId] ON [OutboxMessages] ([MessageId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    CREATE INDEX [IX_OutboxMessages_Pending] ON [OutboxMessages] ([ProcessedAtUtc], [NextAttemptAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Showrooms_Code] ON [Showrooms] ([Code]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    CREATE INDEX [IX_VehicleReservations_OrderId] ON [VehicleReservations] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    CREATE INDEX [IX_VehicleReservations_Status_ExpiresAtUtc] ON [VehicleReservations] ([Status], [ExpiresAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UX_VehicleReservations_ActiveVehicle] ON [VehicleReservations] ([InventoryVehicleId]) WHERE [Status] = ''Active''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127140928_InitialInventoryCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127140928_InitialInventoryCreate', N'10.0.15');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143845_InventoryReviewHardening'
)
BEGIN
    DROP INDEX [IX_VehicleReservations_OrderId] ON [VehicleReservations];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143845_InventoryReviewHardening'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UX_VehicleReservations_ActiveOrder] ON [VehicleReservations] ([OrderId]) WHERE [Status] = ''Active''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143845_InventoryReviewHardening'
)
BEGIN
    CREATE INDEX [IX_InventoryTransactions_InventoryVehicleId_CreatedAtUtc] ON [InventoryTransactions] ([InventoryVehicleId], [CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143845_InventoryReviewHardening'
)
BEGIN
    CREATE INDEX [IX_InventoryTransactions_ShowroomId_CreatedAtUtc] ON [InventoryTransactions] ([ShowroomId], [CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143845_InventoryReviewHardening'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127143845_InventoryReviewHardening', N'10.0.15');
END;

COMMIT;
GO

