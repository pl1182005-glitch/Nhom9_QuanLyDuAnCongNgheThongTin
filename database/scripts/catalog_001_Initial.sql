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
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [BodyTypes] (
        [Id] uniqueidentifier NOT NULL,
        [Name] nvarchar(80) NOT NULL,
        [Slug] nvarchar(100) NOT NULL,
        [IconName] nvarchar(80) NULL,
        [DisplayOrder] int NOT NULL,
        CONSTRAINT [PK_BodyTypes] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [Brands] (
        [Id] uniqueidentifier NOT NULL,
        [Name] nvarchar(100) NOT NULL,
        [Slug] nvarchar(120) NOT NULL,
        [Country] nvarchar(80) NOT NULL,
        [Description] nvarchar(2000) NULL,
        [LogoUrl] nvarchar(500) NULL,
        [BannerUrl] nvarchar(500) NULL,
        [IsActive] bit NOT NULL,
        [DisplayOrder] int NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        CONSTRAINT [PK_Brands] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [CatalogIntegrationAudits] (
        [Id] bigint NOT NULL IDENTITY,
        [MessageId] uniqueidentifier NOT NULL,
        [EventType] nvarchar(150) NOT NULL,
        [CorrelationId] nvarchar(100) NOT NULL,
        [Summary] nvarchar(500) NOT NULL,
        [ReceivedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_CatalogIntegrationAudits] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [EnvironmentPresets] (
        [Id] uniqueidentifier NOT NULL,
        [Code] nvarchar(40) NOT NULL,
        [Name] nvarchar(100) NOT NULL,
        [HdriPath] nvarchar(500) NULL,
        [BackgroundColorHex] nvarchar(9) NOT NULL,
        [FloorColorHex] nvarchar(9) NOT NULL,
        [FloorRoughness] decimal(4,3) NOT NULL,
        [AmbientIntensity] decimal(5,2) NOT NULL,
        [KeyLightIntensity] decimal(5,2) NOT NULL,
        [IsNightMode] bit NOT NULL,
        [IsDefault] bit NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_EnvironmentPresets] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [FuelTypes] (
        [Id] uniqueidentifier NOT NULL,
        [Name] nvarchar(80) NOT NULL,
        [Slug] nvarchar(100) NOT NULL,
        [BadgeLabel] nvarchar(40) NOT NULL,
        [DisplayOrder] int NOT NULL,
        CONSTRAINT [PK_FuelTypes] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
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
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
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
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [Segments] (
        [Id] uniqueidentifier NOT NULL,
        [Name] nvarchar(100) NOT NULL,
        [Slug] nvarchar(120) NOT NULL,
        [Description] nvarchar(500) NULL,
        [DisplayOrder] int NOT NULL,
        CONSTRAINT [PK_Segments] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [CarModels] (
        [Id] uniqueidentifier NOT NULL,
        [BrandId] uniqueidentifier NOT NULL,
        [SegmentId] uniqueidentifier NOT NULL,
        [BodyTypeId] uniqueidentifier NOT NULL,
        [Name] nvarchar(150) NOT NULL,
        [Slug] nvarchar(180) NOT NULL,
        [Tagline] nvarchar(250) NULL,
        [Description] nvarchar(max) NULL,
        [LaunchYear] int NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [IsFeatured] bit NOT NULL,
        [IsNewRelease] bit NOT NULL,
        [ViewCount] int NOT NULL,
        [IsIllustrativeData] bit NOT NULL,
        [SeoTitle] nvarchar(200) NULL,
        [SeoDescription] nvarchar(500) NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        CONSTRAINT [PK_CarModels] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_CarModels_LaunchYear] CHECK ([LaunchYear] BETWEEN 1990 AND 2100),
        CONSTRAINT [FK_CarModels_BodyTypes_BodyTypeId] FOREIGN KEY ([BodyTypeId]) REFERENCES [BodyTypes] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_CarModels_Brands_BrandId] FOREIGN KEY ([BrandId]) REFERENCES [Brands] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_CarModels_Segments_SegmentId] FOREIGN KEY ([SegmentId]) REFERENCES [Segments] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [CarImages] (
        [Id] uniqueidentifier NOT NULL,
        [CarModelId] uniqueidentifier NOT NULL,
        [CarVariantId] uniqueidentifier NULL,
        [Url] nvarchar(500) NOT NULL,
        [AltText] nvarchar(250) NULL,
        [ImageType] nvarchar(20) NOT NULL,
        [DisplayOrder] int NOT NULL,
        [IsPrimary] bit NOT NULL,
        CONSTRAINT [PK_CarImages] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_CarImages_CarModels_CarModelId] FOREIGN KEY ([CarModelId]) REFERENCES [CarModels] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [CarVariants] (
        [Id] uniqueidentifier NOT NULL,
        [CarModelId] uniqueidentifier NOT NULL,
        [FuelTypeId] uniqueidentifier NOT NULL,
        [Name] nvarchar(150) NOT NULL,
        [Slug] nvarchar(200) NOT NULL,
        [TrimCode] nvarchar(40) NOT NULL,
        [ModelYear] int NOT NULL,
        [BasePrice] decimal(19,2) NOT NULL,
        [DepositAmount] decimal(19,2) NOT NULL,
        [Seats] tinyint NOT NULL,
        [Doors] tinyint NOT NULL,
        [Horsepower] int NOT NULL,
        [TorqueNm] int NOT NULL,
        [AccelerationZeroToHundred] decimal(5,2) NULL,
        [TopSpeedKmh] int NULL,
        [Drivetrain] nvarchar(40) NOT NULL,
        [Transmission] nvarchar(80) NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [IsDefaultVariant] bit NOT NULL,
        [RowVersion] rowversion NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        CONSTRAINT [PK_CarVariants] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_CarVariants_BasePrice] CHECK ([BasePrice] >= 0),
        CONSTRAINT [CK_CarVariants_DepositAmount] CHECK ([DepositAmount] >= 0),
        CONSTRAINT [CK_CarVariants_Seats] CHECK ([Seats] BETWEEN 1 AND 12),
        CONSTRAINT [FK_CarVariants_CarModels_CarModelId] FOREIGN KEY ([CarModelId]) REFERENCES [CarModels] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_CarVariants_FuelTypes_FuelTypeId] FOREIGN KEY ([FuelTypeId]) REFERENCES [FuelTypes] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [CarVideos] (
        [Id] uniqueidentifier NOT NULL,
        [CarModelId] uniqueidentifier NOT NULL,
        [CarVariantId] uniqueidentifier NULL,
        [Title] nvarchar(200) NOT NULL,
        [VideoUrl] nvarchar(500) NOT NULL,
        [ThumbnailUrl] nvarchar(500) NULL,
        [DurationSeconds] int NULL,
        [DisplayOrder] int NOT NULL,
        CONSTRAINT [PK_CarVideos] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_CarVideos_CarModels_CarModelId] FOREIGN KEY ([CarModelId]) REFERENCES [CarModels] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [Car3DAssets] (
        [Id] uniqueidentifier NOT NULL,
        [CarVariantId] uniqueidentifier NOT NULL,
        [Version] int NOT NULL,
        [AssetName] nvarchar(150) NOT NULL,
        [GlbPath] nvarchar(500) NOT NULL,
        [FileSizeBytes] bigint NOT NULL,
        [Sha256Checksum] nvarchar(64) NOT NULL,
        [CompressionType] nvarchar(20) NOT NULL,
        [FallbackImageUrl] nvarchar(500) NOT NULL,
        [ScaleFactor] decimal(8,4) NOT NULL,
        [OffsetX] decimal(9,4) NOT NULL,
        [OffsetY] decimal(9,4) NOT NULL,
        [OffsetZ] decimal(9,4) NOT NULL,
        [RotationY] decimal(9,4) NOT NULL,
        [SupportsDoorAnimation] bit NOT NULL,
        [SupportsHoodAnimation] bit NOT NULL,
        [SupportsTrunkAnimation] bit NOT NULL,
        [IsPlaceholder] bit NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [IsDeleted] bit NOT NULL,
        CONSTRAINT [PK_Car3DAssets] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Car3DAssets_FileSize] CHECK ([FileSizeBytes] > 0),
        CONSTRAINT [FK_Car3DAssets_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [CarSpecifications] (
        [Id] uniqueidentifier NOT NULL,
        [CarVariantId] uniqueidentifier NOT NULL,
        [Category] nvarchar(80) NOT NULL,
        [SpecKey] nvarchar(80) NOT NULL,
        [SpecLabel] nvarchar(150) NOT NULL,
        [SpecValue] nvarchar(250) NOT NULL,
        [Unit] nvarchar(30) NULL,
        [DisplayOrder] int NOT NULL,
        CONSTRAINT [PK_CarSpecifications] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_CarSpecifications_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [CameraPresets] (
        [Id] uniqueidentifier NOT NULL,
        [Car3DAssetId] uniqueidentifier NOT NULL,
        [PresetCode] nvarchar(40) NOT NULL,
        [Label] nvarchar(80) NOT NULL,
        [PosX] decimal(9,4) NOT NULL,
        [PosY] decimal(9,4) NOT NULL,
        [PosZ] decimal(9,4) NOT NULL,
        [TargetX] decimal(9,4) NOT NULL,
        [TargetY] decimal(9,4) NOT NULL,
        [TargetZ] decimal(9,4) NOT NULL,
        [Fov] decimal(5,2) NOT NULL,
        [LinkedOptionGroupCode] nvarchar(40) NULL,
        [DisplayOrder] int NOT NULL,
        CONSTRAINT [PK_CameraPresets] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_CameraPresets_Car3DAssets_Car3DAssetId] FOREIGN KEY ([Car3DAssetId]) REFERENCES [Car3DAssets] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [MaterialMappings] (
        [Id] uniqueidentifier NOT NULL,
        [Car3DAssetId] uniqueidentifier NOT NULL,
        [SemanticRole] nvarchar(30) NOT NULL,
        [TargetMaterialPattern] nvarchar(200) NOT NULL,
        [UseRegex] bit NOT NULL,
        [DefaultHexColor] nvarchar(9) NULL,
        [DefaultFinishType] nvarchar(20) NULL,
        [DefaultRoughness] decimal(4,3) NULL,
        [DefaultMetalness] decimal(4,3) NULL,
        [DefaultClearcoat] decimal(4,3) NULL,
        CONSTRAINT [PK_MaterialMappings] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_MaterialMappings_Car3DAssets_Car3DAssetId] FOREIGN KEY ([Car3DAssetId]) REFERENCES [Car3DAssets] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE TABLE [MeshMappings] (
        [Id] uniqueidentifier NOT NULL,
        [Car3DAssetId] uniqueidentifier NOT NULL,
        [OptionCode] nvarchar(80) NOT NULL,
        [TargetMeshPattern] nvarchar(200) NOT NULL,
        [ActionType] nvarchar(30) NOT NULL,
        [GroupKey] nvarchar(60) NULL,
        [DefaultVisible] bit NOT NULL,
        CONSTRAINT [PK_MeshMappings] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_MeshMappings_Car3DAssets_Car3DAssetId] FOREIGN KEY ([Car3DAssetId]) REFERENCES [Car3DAssets] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_BodyTypes_Slug] ON [BodyTypes] ([Slug]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_Brands_IsActive_DisplayOrder] ON [Brands] ([IsActive], [DisplayOrder]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Brands_Slug] ON [Brands] ([Slug]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_CameraPresets_Car3DAssetId] ON [CameraPresets] ([Car3DAssetId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Car3DAssets_CarVariantId_Version] ON [Car3DAssets] ([CarVariantId], [Version]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_CarImages_CarModelId] ON [CarImages] ([CarModelId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_CarModels_BodyTypeId] ON [CarModels] ([BodyTypeId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_CarModels_BrandId] ON [CarModels] ([BrandId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_CarModels_Filter] ON [CarModels] ([Status], [BrandId], [SegmentId], [BodyTypeId], [LaunchYear]) INCLUDE ([Name], [Slug], [IsFeatured], [IsNewRelease]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_CarModels_SegmentId] ON [CarModels] ([SegmentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_CarModels_Slug] ON [CarModels] ([Slug]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_CarSpecifications_CarVariantId] ON [CarSpecifications] ([CarVariantId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_CarVariants_CarModelId] ON [CarVariants] ([CarModelId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_CarVariants_FuelTypeId] ON [CarVariants] ([FuelTypeId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_CarVariants_PriceFilter] ON [CarVariants] ([Status], [FuelTypeId], [BasePrice], [Horsepower], [Seats]) INCLUDE ([CarModelId], [Name], [Slug]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_CarVariants_Slug] ON [CarVariants] ([Slug]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_CarVideos_CarModelId] ON [CarVideos] ([CarModelId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_EnvironmentPresets_Code] ON [EnvironmentPresets] ([Code]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_FuelTypes_Slug] ON [FuelTypes] ([Slug]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_MaterialMappings_Car3DAssetId] ON [MaterialMappings] ([Car3DAssetId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_MeshMappings_Car3DAssetId] ON [MeshMappings] ([Car3DAssetId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_OutboxMessages_MessageId] ON [OutboxMessages] ([MessageId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE INDEX [IX_OutboxMessages_Pending] ON [OutboxMessages] ([ProcessedAtUtc], [NextAttemptAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Segments_Slug] ON [Segments] ([Slug]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127121813_InitialCatalogCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127121813_InitialCatalogCreate', N'10.0.15');
END;

COMMIT;
GO

