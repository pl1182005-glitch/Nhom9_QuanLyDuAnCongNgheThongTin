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

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var nvarchar(max);
    SELECT @var = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Quotations]') AND [c].[name] = N'ShowroomCodeSnapshot');
    IF @var IS NOT NULL EXEC(N'ALTER TABLE [Quotations] DROP CONSTRAINT ' + @var + ';');
    ALTER TABLE [Quotations] ALTER COLUMN [ShowroomCodeSnapshot] nvarchar(40) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var1 nvarchar(max);
    SELECT @var1 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Quotations]') AND [c].[name] = N'PackageSavings');
    IF @var1 IS NOT NULL EXEC(N'ALTER TABLE [Quotations] DROP CONSTRAINT ' + @var1 + ';');
    ALTER TABLE [Quotations] ALTER COLUMN [PackageSavings] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var2 nvarchar(max);
    SELECT @var2 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Quotations]') AND [c].[name] = N'OptionsTotal');
    IF @var2 IS NOT NULL EXEC(N'ALTER TABLE [Quotations] DROP CONSTRAINT ' + @var2 + ';');
    ALTER TABLE [Quotations] ALTER COLUMN [OptionsTotal] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var3 nvarchar(max);
    SELECT @var3 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Quotations]') AND [c].[name] = N'GrandTotal');
    IF @var3 IS NOT NULL EXEC(N'ALTER TABLE [Quotations] DROP CONSTRAINT ' + @var3 + ';');
    ALTER TABLE [Quotations] ALTER COLUMN [GrandTotal] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var4 nvarchar(max);
    SELECT @var4 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Quotations]') AND [c].[name] = N'ExpiresAtUtc');
    IF @var4 IS NOT NULL EXEC(N'ALTER TABLE [Quotations] DROP CONSTRAINT ' + @var4 + ';');
    ALTER TABLE [Quotations] ALTER COLUMN [ExpiresAtUtc] datetime2(7) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var5 nvarchar(max);
    SELECT @var5 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Quotations]') AND [c].[name] = N'DepositAmount');
    IF @var5 IS NOT NULL EXEC(N'ALTER TABLE [Quotations] DROP CONSTRAINT ' + @var5 + ';');
    ALTER TABLE [Quotations] ALTER COLUMN [DepositAmount] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DROP INDEX [IX_Quotations_CustomerId_CreatedAtUtc] ON [Quotations];
    DECLARE @var6 nvarchar(max);
    SELECT @var6 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Quotations]') AND [c].[name] = N'CreatedAtUtc');
    IF @var6 IS NOT NULL EXEC(N'ALTER TABLE [Quotations] DROP CONSTRAINT ' + @var6 + ';');
    ALTER TABLE [Quotations] ALTER COLUMN [CreatedAtUtc] datetime2(7) NOT NULL;
    CREATE INDEX [IX_Quotations_CustomerId_CreatedAtUtc] ON [Quotations] ([CustomerId], [CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var7 nvarchar(max);
    SELECT @var7 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Quotations]') AND [c].[name] = N'BasePrice');
    IF @var7 IS NOT NULL EXEC(N'ALTER TABLE [Quotations] DROP CONSTRAINT ' + @var7 + ';');
    ALTER TABLE [Quotations] ALTER COLUMN [BasePrice] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var8 nvarchar(max);
    SELECT @var8 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[QuotationItems]') AND [c].[name] = N'RetailPriceDelta');
    IF @var8 IS NOT NULL EXEC(N'ALTER TABLE [QuotationItems] DROP CONSTRAINT ' + @var8 + ';');
    ALTER TABLE [QuotationItems] ALTER COLUMN [RetailPriceDelta] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var9 nvarchar(max);
    SELECT @var9 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[QuotationItems]') AND [c].[name] = N'EffectivePriceDelta');
    IF @var9 IS NOT NULL EXEC(N'ALTER TABLE [QuotationItems] DROP CONSTRAINT ' + @var9 + ';');
    ALTER TABLE [QuotationItems] ALTER COLUMN [EffectivePriceDelta] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var10 nvarchar(max);
    SELECT @var10 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[ProcessedMessages]') AND [c].[name] = N'ProcessedAtUtc');
    IF @var10 IS NOT NULL EXEC(N'ALTER TABLE [ProcessedMessages] DROP CONSTRAINT ' + @var10 + ';');
    ALTER TABLE [ProcessedMessages] ALTER COLUMN [ProcessedAtUtc] datetime2(7) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DROP INDEX [IX_OutboxMessages_Pending] ON [OutboxMessages];
    DECLARE @var11 nvarchar(max);
    SELECT @var11 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[OutboxMessages]') AND [c].[name] = N'ProcessedAtUtc');
    IF @var11 IS NOT NULL EXEC(N'ALTER TABLE [OutboxMessages] DROP CONSTRAINT ' + @var11 + ';');
    ALTER TABLE [OutboxMessages] ALTER COLUMN [ProcessedAtUtc] datetime2(7) NULL;
    CREATE INDEX [IX_OutboxMessages_Pending] ON [OutboxMessages] ([ProcessedAtUtc], [NextAttemptAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var12 nvarchar(max);
    SELECT @var12 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[OutboxMessages]') AND [c].[name] = N'OccurredAtUtc');
    IF @var12 IS NOT NULL EXEC(N'ALTER TABLE [OutboxMessages] DROP CONSTRAINT ' + @var12 + ';');
    ALTER TABLE [OutboxMessages] ALTER COLUMN [OccurredAtUtc] datetime2(7) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DROP INDEX [IX_OutboxMessages_Pending] ON [OutboxMessages];
    DECLARE @var13 nvarchar(max);
    SELECT @var13 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[OutboxMessages]') AND [c].[name] = N'NextAttemptAtUtc');
    IF @var13 IS NOT NULL EXEC(N'ALTER TABLE [OutboxMessages] DROP CONSTRAINT ' + @var13 + ';');
    ALTER TABLE [OutboxMessages] ALTER COLUMN [NextAttemptAtUtc] datetime2(7) NOT NULL;
    CREATE INDEX [IX_OutboxMessages_Pending] ON [OutboxMessages] ([ProcessedAtUtc], [NextAttemptAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var14 nvarchar(max);
    SELECT @var14 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[OutboxMessages]') AND [c].[name] = N'CreatedAtUtc');
    IF @var14 IS NOT NULL EXEC(N'ALTER TABLE [OutboxMessages] DROP CONSTRAINT ' + @var14 + ';');
    ALTER TABLE [OutboxMessages] ALTER COLUMN [CreatedAtUtc] datetime2(7) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DROP INDEX [IX_OrderStatusHistories_OrderId_ChangedAtUtc] ON [OrderStatusHistories];
    DECLARE @var15 nvarchar(max);
    SELECT @var15 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[OrderStatusHistories]') AND [c].[name] = N'ChangedAtUtc');
    IF @var15 IS NOT NULL EXEC(N'ALTER TABLE [OrderStatusHistories] DROP CONSTRAINT ' + @var15 + ';');
    ALTER TABLE [OrderStatusHistories] ALTER COLUMN [ChangedAtUtc] datetime2(7) NOT NULL;
    CREATE INDEX [IX_OrderStatusHistories_OrderId_ChangedAtUtc] ON [OrderStatusHistories] ([OrderId], [ChangedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var16 nvarchar(max);
    SELECT @var16 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[OrderSagaStates]') AND [c].[name] = N'UpdatedAtUtc');
    IF @var16 IS NOT NULL EXEC(N'ALTER TABLE [OrderSagaStates] DROP CONSTRAINT ' + @var16 + ';');
    ALTER TABLE [OrderSagaStates] ALTER COLUMN [UpdatedAtUtc] datetime2(7) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    ALTER TABLE [OrderSagaStates] ADD [DepositIdempotencyKey] nvarchar(100) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var17 nvarchar(max);
    SELECT @var17 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Orders]') AND [c].[name] = N'UpdatedAtUtc');
    IF @var17 IS NOT NULL EXEC(N'ALTER TABLE [Orders] DROP CONSTRAINT ' + @var17 + ';');
    ALTER TABLE [Orders] ALTER COLUMN [UpdatedAtUtc] datetime2(7) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var18 nvarchar(max);
    SELECT @var18 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Orders]') AND [c].[name] = N'ShowroomCodeSnapshot');
    IF @var18 IS NOT NULL EXEC(N'ALTER TABLE [Orders] DROP CONSTRAINT ' + @var18 + ';');
    ALTER TABLE [Orders] ALTER COLUMN [ShowroomCodeSnapshot] nvarchar(40) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var19 nvarchar(max);
    SELECT @var19 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Orders]') AND [c].[name] = N'ReservationExpiresAtUtc');
    IF @var19 IS NOT NULL EXEC(N'ALTER TABLE [Orders] DROP CONSTRAINT ' + @var19 + ';');
    ALTER TABLE [Orders] ALTER COLUMN [ReservationExpiresAtUtc] datetime2(7) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var20 nvarchar(max);
    SELECT @var20 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Orders]') AND [c].[name] = N'PackageSavings');
    IF @var20 IS NOT NULL EXEC(N'ALTER TABLE [Orders] DROP CONSTRAINT ' + @var20 + ';');
    ALTER TABLE [Orders] ALTER COLUMN [PackageSavings] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var21 nvarchar(max);
    SELECT @var21 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Orders]') AND [c].[name] = N'OptionsTotal');
    IF @var21 IS NOT NULL EXEC(N'ALTER TABLE [Orders] DROP CONSTRAINT ' + @var21 + ';');
    ALTER TABLE [Orders] ALTER COLUMN [OptionsTotal] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var22 nvarchar(max);
    SELECT @var22 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Orders]') AND [c].[name] = N'GrandTotal');
    IF @var22 IS NOT NULL EXEC(N'ALTER TABLE [Orders] DROP CONSTRAINT ' + @var22 + ';');
    ALTER TABLE [Orders] ALTER COLUMN [GrandTotal] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var23 nvarchar(max);
    SELECT @var23 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Orders]') AND [c].[name] = N'DepositAmount');
    IF @var23 IS NOT NULL EXEC(N'ALTER TABLE [Orders] DROP CONSTRAINT ' + @var23 + ';');
    ALTER TABLE [Orders] ALTER COLUMN [DepositAmount] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DROP INDEX [IX_Orders_CustomerId_CreatedAtUtc] ON [Orders];
    DROP INDEX [IX_Orders_ShowroomId_Status_CreatedAtUtc] ON [Orders];
    DECLARE @var24 nvarchar(max);
    SELECT @var24 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Orders]') AND [c].[name] = N'CreatedAtUtc');
    IF @var24 IS NOT NULL EXEC(N'ALTER TABLE [Orders] DROP CONSTRAINT ' + @var24 + ';');
    ALTER TABLE [Orders] ALTER COLUMN [CreatedAtUtc] datetime2(7) NOT NULL;
    CREATE INDEX [IX_Orders_CustomerId_CreatedAtUtc] ON [Orders] ([CustomerId], [CreatedAtUtc] DESC);
    CREATE INDEX [IX_Orders_ShowroomId_Status_CreatedAtUtc] ON [Orders] ([ShowroomId], [Status], [CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var25 nvarchar(max);
    SELECT @var25 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Orders]') AND [c].[name] = N'BasePrice');
    IF @var25 IS NOT NULL EXEC(N'ALTER TABLE [Orders] DROP CONSTRAINT ' + @var25 + ';');
    ALTER TABLE [Orders] ALTER COLUMN [BasePrice] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var26 nvarchar(max);
    SELECT @var26 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[OrderItems]') AND [c].[name] = N'RetailPriceDelta');
    IF @var26 IS NOT NULL EXEC(N'ALTER TABLE [OrderItems] DROP CONSTRAINT ' + @var26 + ';');
    ALTER TABLE [OrderItems] ALTER COLUMN [RetailPriceDelta] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    DECLARE @var27 nvarchar(max);
    SELECT @var27 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[OrderItems]') AND [c].[name] = N'EffectivePriceDelta');
    IF @var27 IS NOT NULL EXEC(N'ALTER TABLE [OrderItems] DROP CONSTRAINT ' + @var27 + ';');
    ALTER TABLE [OrderItems] ALTER COLUMN [EffectivePriceDelta] decimal(19,2) NOT NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_OrderSagaStates_RequiresReconciliation] ON [OrderSagaStates] ([RequiresReconciliation]) WHERE [RequiresReconciliation] = 1');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    CREATE INDEX [IX_Orders_CreatedAtUtc] ON [Orders] ([CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    CREATE INDEX [IX_Orders_Status_CreatedAtUtc] ON [Orders] ([Status], [CreatedAtUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127143917_SalesReviewHardening'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127143917_SalesReviewHardening', N'10.0.15');
END;

COMMIT;
GO

