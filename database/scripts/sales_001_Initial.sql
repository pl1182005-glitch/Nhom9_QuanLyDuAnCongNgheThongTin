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
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE TABLE [Orders] (
        [Id] uniqueidentifier NOT NULL,
        [OrderCode] nvarchar(40) NOT NULL,
        [CustomerId] uniqueidentifier NOT NULL,
        [CustomerNameSnapshot] nvarchar(160) NOT NULL,
        [CustomerEmailSnapshot] nvarchar(200) NOT NULL,
        [CustomerPhone] nvarchar(32) NULL,
        [ShowroomId] uniqueidentifier NOT NULL,
        [ShowroomCodeSnapshot] nvarchar(32) NOT NULL,
        [ShowroomNameSnapshot] nvarchar(160) NOT NULL,
        [QuotationId] uniqueidentifier NULL,
        [SavedConfigurationId] uniqueidentifier NULL,
        [ShareCodeSnapshot] nvarchar(32) NULL,
        [CarVariantId] uniqueidentifier NOT NULL,
        [BrandNameSnapshot] nvarchar(100) NOT NULL,
        [ModelNameSnapshot] nvarchar(160) NOT NULL,
        [ModelSlugSnapshot] nvarchar(180) NOT NULL,
        [VariantNameSnapshot] nvarchar(160) NOT NULL,
        [FulfillmentType] nvarchar(24) NOT NULL,
        [ReservationId] uniqueidentifier NULL,
        [InventoryVehicleId] uniqueidentifier NULL,
        [VinSnapshot] nvarchar(32) NULL,
        [ReservationExpiresAtUtc] datetime2 NULL,
        [PaymentId] uniqueidentifier NULL,
        [PaymentCodeSnapshot] nvarchar(40) NULL,
        [BasePrice] decimal(18,2) NOT NULL,
        [OptionsTotal] decimal(18,2) NOT NULL,
        [PackageSavings] decimal(18,2) NOT NULL,
        [GrandTotal] decimal(18,2) NOT NULL,
        [DepositAmount] decimal(18,2) NOT NULL,
        [Status] nvarchar(32) NOT NULL,
        [Notes] nvarchar(600) NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NOT NULL,
        [IsDeleted] bit NOT NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_Orders] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Orders_DepositAmount] CHECK ([DepositAmount] > 0),
        CONSTRAINT [CK_Orders_GrandTotal] CHECK ([GrandTotal] >= 0)
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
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
        [OccurredAtUtc] datetime2 NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [ProcessedAtUtc] datetime2 NULL,
        [RetryCount] int NOT NULL,
        [NextAttemptAtUtc] datetime2 NOT NULL,
        [LastError] nvarchar(1000) NULL,
        CONSTRAINT [PK_OutboxMessages] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE TABLE [ProcessedMessages] (
        [MessageId] uniqueidentifier NOT NULL,
        [ConsumerName] nvarchar(150) NOT NULL,
        [EventType] nvarchar(150) NOT NULL,
        [ProcessedAtUtc] datetime2 NOT NULL,
        CONSTRAINT [PK_ProcessedMessages] PRIMARY KEY ([MessageId], [ConsumerName])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE TABLE [Quotations] (
        [Id] uniqueidentifier NOT NULL,
        [QuotationCode] nvarchar(40) NOT NULL,
        [CustomerId] uniqueidentifier NOT NULL,
        [CustomerNameSnapshot] nvarchar(160) NOT NULL,
        [CustomerEmailSnapshot] nvarchar(200) NOT NULL,
        [ShowroomId] uniqueidentifier NOT NULL,
        [ShowroomCodeSnapshot] nvarchar(32) NOT NULL,
        [ShowroomNameSnapshot] nvarchar(160) NOT NULL,
        [SavedConfigurationId] uniqueidentifier NULL,
        [ShareCodeSnapshot] nvarchar(32) NULL,
        [CarVariantId] uniqueidentifier NOT NULL,
        [BrandNameSnapshot] nvarchar(100) NOT NULL,
        [ModelNameSnapshot] nvarchar(160) NOT NULL,
        [ModelSlugSnapshot] nvarchar(180) NOT NULL,
        [VariantNameSnapshot] nvarchar(160) NOT NULL,
        [BasePrice] decimal(18,2) NOT NULL,
        [OptionsTotal] decimal(18,2) NOT NULL,
        [PackageSavings] decimal(18,2) NOT NULL,
        [GrandTotal] decimal(18,2) NOT NULL,
        [DepositAmount] decimal(18,2) NOT NULL,
        [Notes] nvarchar(600) NULL,
        [ExpiresAtUtc] datetime2 NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [IsDeleted] bit NOT NULL,
        CONSTRAINT [PK_Quotations] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Quotations_DepositAmount] CHECK ([DepositAmount] > 0),
        CONSTRAINT [CK_Quotations_GrandTotal] CHECK ([GrandTotal] >= 0)
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE TABLE [OrderItems] (
        [Id] uniqueidentifier NOT NULL,
        [OrderId] uniqueidentifier NOT NULL,
        [OptionCode] nvarchar(80) NOT NULL,
        [GroupCode] nvarchar(60) NOT NULL,
        [OptionName] nvarchar(180) NOT NULL,
        [RetailPriceDelta] decimal(18,2) NOT NULL,
        [EffectivePriceDelta] decimal(18,2) NOT NULL,
        [IsIncludedFree] bit NOT NULL,
        [IncludedByPackageCode] nvarchar(80) NULL,
        CONSTRAINT [PK_OrderItems] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_OrderItems_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE TABLE [OrderSagaStates] (
        [OrderId] uniqueidentifier NOT NULL,
        [CurrentState] nvarchar(40) NOT NULL,
        [ReservationId] uniqueidentifier NULL,
        [PaymentId] uniqueidentifier NULL,
        [CompensationReason] nvarchar(500) NULL,
        [RequiresReconciliation] bit NOT NULL,
        [ReconciliationNote] nvarchar(600) NULL,
        [UpdatedAtUtc] datetime2 NOT NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_OrderSagaStates] PRIMARY KEY ([OrderId]),
        CONSTRAINT [FK_OrderSagaStates_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE TABLE [OrderStatusHistories] (
        [Id] uniqueidentifier NOT NULL,
        [OrderId] uniqueidentifier NOT NULL,
        [FromStatus] nvarchar(32) NOT NULL,
        [ToStatus] nvarchar(32) NOT NULL,
        [Reason] nvarchar(500) NOT NULL,
        [ActorUserId] uniqueidentifier NULL,
        [ActorName] nvarchar(160) NOT NULL,
        [ChangedAtUtc] datetime2 NOT NULL,
        CONSTRAINT [PK_OrderStatusHistories] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_OrderStatusHistories_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE TABLE [QuotationItems] (
        [Id] uniqueidentifier NOT NULL,
        [QuotationId] uniqueidentifier NOT NULL,
        [OptionCode] nvarchar(80) NOT NULL,
        [GroupCode] nvarchar(60) NOT NULL,
        [OptionName] nvarchar(180) NOT NULL,
        [RetailPriceDelta] decimal(18,2) NOT NULL,
        [EffectivePriceDelta] decimal(18,2) NOT NULL,
        [IsIncludedFree] bit NOT NULL,
        [IncludedByPackageCode] nvarchar(80) NULL,
        CONSTRAINT [PK_QuotationItems] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_QuotationItems_Quotations_QuotationId] FOREIGN KEY ([QuotationId]) REFERENCES [Quotations] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE INDEX [IX_OrderItems_OrderId] ON [OrderItems] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE INDEX [IX_Orders_CustomerId_CreatedAtUtc] ON [Orders] ([CustomerId], [CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE INDEX [IX_Orders_ShowroomId_Status_CreatedAtUtc] ON [Orders] ([ShowroomId], [Status], [CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UX_Orders_Code] ON [Orders] ([OrderCode]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE INDEX [IX_OrderStatusHistories_OrderId_ChangedAtUtc] ON [OrderStatusHistories] ([OrderId], [ChangedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_OutboxMessages_MessageId] ON [OutboxMessages] ([MessageId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE INDEX [IX_OutboxMessages_Pending] ON [OutboxMessages] ([ProcessedAtUtc], [NextAttemptAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE INDEX [IX_QuotationItems_QuotationId] ON [QuotationItems] ([QuotationId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    CREATE INDEX [IX_Quotations_CustomerId_CreatedAtUtc] ON [Quotations] ([CustomerId], [CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UX_Quotations_Code] ON [Quotations] ([QuotationCode]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127141026_InitialSalesCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127141026_InitialSalesCreate', N'10.0.15');
END;

COMMIT;
GO

