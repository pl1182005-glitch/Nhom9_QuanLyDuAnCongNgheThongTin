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
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE TABLE [OptionGroups] (
        [Id] uniqueidentifier NOT NULL,
        [Code] nvarchar(40) NOT NULL,
        [Name] nvarchar(100) NOT NULL,
        [Description] nvarchar(300) NULL,
        [LinkedCameraPresetCode] nvarchar(40) NULL,
        [SelectionMode] nvarchar(20) NOT NULL,
        [DisplayOrder] int NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        CONSTRAINT [PK_OptionGroups] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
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
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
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
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE TABLE [SavedConfigurations] (
        [Id] uniqueidentifier NOT NULL,
        [ShareCode] nvarchar(20) NOT NULL,
        [UserId] uniqueidentifier NULL,
        [CarVariantId] uniqueidentifier NOT NULL,
        [Car3DAssetId] uniqueidentifier NULL,
        [BrandNameSnapshot] nvarchar(100) NOT NULL,
        [ModelNameSnapshot] nvarchar(150) NOT NULL,
        [ModelSlugSnapshot] nvarchar(180) NOT NULL,
        [VariantNameSnapshot] nvarchar(150) NOT NULL,
        [Name] nvarchar(160) NOT NULL,
        [BasePriceSnapshot] decimal(19,2) NOT NULL,
        [OptionsTotalSnapshot] decimal(19,2) NOT NULL,
        [PackageSavingsSnapshot] decimal(19,2) NOT NULL,
        [GrandTotalSnapshot] decimal(19,2) NOT NULL,
        [DepositAmountSnapshot] decimal(19,2) NOT NULL,
        [ThumbnailUrl] nvarchar(500) NULL,
        [IsPublic] bit NOT NULL,
        [RowVersion] rowversion NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        CONSTRAINT [PK_SavedConfigurations] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_SavedConfigurations_BasePrice] CHECK ([BasePriceSnapshot] >= 0),
        CONSTRAINT [CK_SavedConfigurations_GrandTotal] CHECK ([GrandTotalSnapshot] >= 0),
        CONSTRAINT [CK_SavedConfigurations_OptionsTotal] CHECK ([OptionsTotalSnapshot] >= 0)
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE TABLE [VariantPriceSnapshots] (
        [CarVariantId] uniqueidentifier NOT NULL,
        [CarModelId] uniqueidentifier NOT NULL,
        [BrandName] nvarchar(100) NOT NULL,
        [ModelName] nvarchar(150) NOT NULL,
        [ModelSlug] nvarchar(180) NOT NULL,
        [VariantName] nvarchar(150) NOT NULL,
        [VariantSlug] nvarchar(200) NOT NULL,
        [BasePrice] decimal(19,2) NOT NULL,
        [DepositAmount] decimal(19,2) NOT NULL,
        [ThumbnailUrl] nvarchar(500) NULL,
        [SyncedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_VariantPriceSnapshots] PRIMARY KEY ([CarVariantId]),
        CONSTRAINT [CK_VariantPriceSnapshots_BasePrice] CHECK ([BasePrice] >= 0),
        CONSTRAINT [CK_VariantPriceSnapshots_DepositAmount] CHECK ([DepositAmount] >= 0)
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE TABLE [Options] (
        [Id] uniqueidentifier NOT NULL,
        [OptionGroupId] uniqueidentifier NOT NULL,
        [Code] nvarchar(80) NOT NULL,
        [SubCategory] nvarchar(60) NOT NULL,
        [Name] nvarchar(150) NOT NULL,
        [Description] nvarchar(500) NULL,
        [HexColor] nvarchar(9) NULL,
        [PaintFinish] nvarchar(20) NULL,
        [Roughness] decimal(4,3) NULL,
        [Metalness] decimal(4,3) NULL,
        [Clearcoat] decimal(4,3) NULL,
        [ClearcoatRoughness] decimal(4,3) NULL,
        [ThumbnailUrl] nvarchar(500) NULL,
        [DefaultPriceDelta] decimal(19,2) NOT NULL,
        [IsDefault] bit NOT NULL,
        [DisplayOrder] int NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        CONSTRAINT [PK_Options] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Options_DefaultPriceDelta] CHECK ([DefaultPriceDelta] >= 0),
        CONSTRAINT [FK_Options_OptionGroups_OptionGroupId] FOREIGN KEY ([OptionGroupId]) REFERENCES [OptionGroups] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE TABLE [OptionRules] (
        [Id] uniqueidentifier NOT NULL,
        [CarVariantId] uniqueidentifier NULL,
        [SourceOptionId] uniqueidentifier NOT NULL,
        [TargetOptionId] uniqueidentifier NOT NULL,
        [RuleType] nvarchar(20) NOT NULL,
        [Message] nvarchar(350) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        CONSTRAINT [PK_OptionRules] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_OptionRules_Options_SourceOptionId] FOREIGN KEY ([SourceOptionId]) REFERENCES [Options] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_OptionRules_Options_TargetOptionId] FOREIGN KEY ([TargetOptionId]) REFERENCES [Options] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE TABLE [SavedConfigurationItems] (
        [Id] uniqueidentifier NOT NULL,
        [ConfigurationId] uniqueidentifier NOT NULL,
        [OptionId] uniqueidentifier NOT NULL,
        [OptionCodeSnapshot] nvarchar(80) NOT NULL,
        [OptionNameSnapshot] nvarchar(150) NOT NULL,
        [OptionGroupCodeSnapshot] nvarchar(40) NOT NULL,
        [PriceDeltaAtSave] decimal(19,2) NOT NULL,
        [IsIncludedFree] bit NOT NULL,
        [IncludedByPackageOptionId] uniqueidentifier NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        CONSTRAINT [PK_SavedConfigurationItems] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_SavedConfigurationItems_Options_OptionId] FOREIGN KEY ([OptionId]) REFERENCES [Options] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_SavedConfigurationItems_SavedConfigurations_ConfigurationId] FOREIGN KEY ([ConfigurationId]) REFERENCES [SavedConfigurations] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE TABLE [VariantOptionOverrides] (
        [Id] uniqueidentifier NOT NULL,
        [CarVariantId] uniqueidentifier NOT NULL,
        [OptionId] uniqueidentifier NOT NULL,
        [PriceDeltaOverride] decimal(19,2) NULL,
        [IsDefaultOverride] bit NULL,
        [IsAvailable] bit NOT NULL,
        [DisplayOrder] int NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        CONSTRAINT [PK_VariantOptionOverrides] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_VariantOptionOverrides_Options_OptionId] FOREIGN KEY ([OptionId]) REFERENCES [Options] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_OptionGroups_Code] ON [OptionGroups] ([Code]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE INDEX [IX_OptionGroups_IsActive_DisplayOrder] ON [OptionGroups] ([IsActive], [DisplayOrder]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_OptionRules_CarVariantId_SourceOptionId_TargetOptionId_RuleType] ON [OptionRules] ([CarVariantId], [SourceOptionId], [TargetOptionId], [RuleType]) WHERE [CarVariantId] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE INDEX [IX_OptionRules_SourceOptionId] ON [OptionRules] ([SourceOptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE INDEX [IX_OptionRules_TargetOptionId] ON [OptionRules] ([TargetOptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Options_Code] ON [Options] ([Code]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE INDEX [IX_Options_OptionGroupId] ON [Options] ([OptionGroupId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_OutboxMessages_MessageId] ON [OutboxMessages] ([MessageId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE INDEX [IX_OutboxMessages_Pending] ON [OutboxMessages] ([ProcessedAtUtc], [NextAttemptAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE INDEX [IX_SavedConfigurationItems_ConfigurationId] ON [SavedConfigurationItems] ([ConfigurationId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE INDEX [IX_SavedConfigurationItems_OptionId] ON [SavedConfigurationItems] ([OptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_SavedConfigurations_ShareCode] ON [SavedConfigurations] ([ShareCode]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_SavedConfigurations_UserCreated] ON [SavedConfigurations] ([UserId], [CreatedAt] DESC) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_VariantOptionOverrides_CarVariantId_OptionId] ON [VariantOptionOverrides] ([CarVariantId], [OptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE INDEX [IX_VariantOptionOverrides_OptionId] ON [VariantOptionOverrides] ([OptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    CREATE INDEX [IX_VariantPriceSnapshots_VariantSlug] ON [VariantPriceSnapshots] ([VariantSlug]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127124652_InitialConfiguratorCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127124652_InitialConfiguratorCreate', N'10.0.15');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    DROP INDEX [IX_SavedConfigurationItems_ConfigurationId] ON [SavedConfigurationItems];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    DROP INDEX [IX_OptionRules_SourceOptionId] ON [OptionRules];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    ALTER TABLE [VariantPriceSnapshots] ADD [LastPriceChangedAtUtc] datetime2(7) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    ALTER TABLE [SavedConfigurationItems] ADD [RetailPriceDeltaAtSave] decimal(19,2) NOT NULL DEFAULT 0.0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    ALTER TABLE [SavedConfigurationItems] ADD [SubCategorySnapshot] nvarchar(60) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    EXEC(N'ALTER TABLE [VariantOptionOverrides] ADD CONSTRAINT [CK_VariantOptionOverrides_PriceDelta] CHECK ([PriceDeltaOverride] IS NULL OR [PriceDeltaOverride] >= 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    EXEC(N'ALTER TABLE [SavedConfigurations] ADD CONSTRAINT [CK_SavedConfigurations_DepositAmount] CHECK ([DepositAmountSnapshot] >= 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    EXEC(N'ALTER TABLE [SavedConfigurations] ADD CONSTRAINT [CK_SavedConfigurations_PackageSavings] CHECK ([PackageSavingsSnapshot] >= 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    CREATE UNIQUE INDEX [IX_SavedConfigurationItems_ConfigurationId_OptionId] ON [SavedConfigurationItems] ([ConfigurationId], [OptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    EXEC(N'ALTER TABLE [SavedConfigurationItems] ADD CONSTRAINT [CK_SavedConfigurationItems_PriceDelta] CHECK ([PriceDeltaAtSave] >= 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    EXEC(N'ALTER TABLE [SavedConfigurationItems] ADD CONSTRAINT [CK_SavedConfigurationItems_RetailPrice] CHECK ([RetailPriceDeltaAtSave] >= 0)');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UX_OptionRules_Global] ON [OptionRules] ([SourceOptionId], [TargetOptionId], [RuleType]) WHERE [CarVariantId] IS NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    EXEC(N'ALTER TABLE [OptionRules] ADD CONSTRAINT [CK_OptionRules_NoSelfReference] CHECK ([SourceOptionId] <> [TargetOptionId])');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127130552_ConfiguratorReviewHardening'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127130552_ConfiguratorReviewHardening', N'10.0.15');
END;

COMMIT;
GO

