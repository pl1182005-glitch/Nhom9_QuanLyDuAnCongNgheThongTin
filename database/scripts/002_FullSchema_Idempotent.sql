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
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Articles] (
        [Id] uniqueidentifier NOT NULL,
        [Title] nvarchar(250) NOT NULL,
        [Slug] nvarchar(260) NOT NULL,
        [Category] nvarchar(50) NOT NULL,
        [Summary] nvarchar(600) NOT NULL,
        [SanitizedHtmlContent] nvarchar(max) NOT NULL,
        [CoverImageUrl] nvarchar(500) NULL,
        [AuthorId] uniqueidentifier NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [PublishAtUtc] datetime2(7) NULL,
        [ViewCount] int NOT NULL,
        [SeoTitle] nvarchar(200) NULL,
        [SeoDescription] nvarchar(500) NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [DeletedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Articles] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [AuditLogs] (
        [Id] bigint NOT NULL IDENTITY,
        [UserId] uniqueidentifier NULL,
        [UserEmailSnapshot] nvarchar(256) NULL,
        [Action] nvarchar(100) NOT NULL,
        [EntityName] nvarchar(100) NOT NULL,
        [EntityId] nvarchar(100) NOT NULL,
        [OldValuesJson] nvarchar(max) NULL,
        [NewValuesJson] nvarchar(max) NULL,
        [IpAddress] nvarchar(45) NULL,
        [UserAgent] nvarchar(500) NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_AuditLogs] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Banners] (
        [Id] uniqueidentifier NOT NULL,
        [Placement] nvarchar(40) NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Subtitle] nvarchar(400) NULL,
        [CtaText] nvarchar(80) NULL,
        [CtaUrl] nvarchar(300) NULL,
        [MediaUrl] nvarchar(500) NOT NULL,
        [MobileMediaUrl] nvarchar(500) NULL,
        [Status] nvarchar(20) NOT NULL,
        [PublishAtUtc] datetime2(7) NULL,
        [UnpublishAtUtc] datetime2(7) NULL,
        [DisplayOrder] int NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [DeletedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Banners] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [DeletedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Brands] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [MediaAssets] (
        [Id] uniqueidentifier NOT NULL,
        [FileName] nvarchar(255) NOT NULL,
        [StoragePath] nvarchar(500) NOT NULL,
        [PublicUrl] nvarchar(500) NOT NULL,
        [MimeType] nvarchar(100) NOT NULL,
        [FileSizeBytes] bigint NOT NULL,
        [Width] int NULL,
        [Height] int NULL,
        [Sha256Checksum] nvarchar(64) NOT NULL,
        [AltText] nvarchar(250) NULL,
        [Folder] nvarchar(80) NOT NULL,
        [UploadedBy] uniqueidentifier NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [IsDeleted] bit NOT NULL,
        CONSTRAINT [PK_MediaAssets] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [NavigationItems] (
        [Id] uniqueidentifier NOT NULL,
        [MenuLocation] nvarchar(40) NOT NULL,
        [ParentId] uniqueidentifier NULL,
        [Label] nvarchar(100) NOT NULL,
        [Url] nvarchar(300) NOT NULL,
        [OpenInNewTab] bit NOT NULL,
        [DisplayOrder] int NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_NavigationItems] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_NavigationItems_NavigationItems_ParentId] FOREIGN KEY ([ParentId]) REFERENCES [NavigationItems] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [OptionGroups] (
        [Id] uniqueidentifier NOT NULL,
        [Code] nvarchar(40) NOT NULL,
        [Name] nvarchar(100) NOT NULL,
        [Description] nvarchar(400) NULL,
        [LinkedCameraPresetCode] nvarchar(40) NULL,
        [SelectionMode] nvarchar(20) NOT NULL,
        [DisplayOrder] int NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_OptionGroups] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Pages] (
        [Id] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Slug] nvarchar(200) NOT NULL,
        [PageType] nvarchar(40) NOT NULL,
        [SanitizedHtmlContent] nvarchar(max) NOT NULL,
        [StructuredDataJson] nvarchar(max) NULL,
        [Status] nvarchar(20) NOT NULL,
        [PublishAtUtc] datetime2(7) NULL,
        [SeoTitle] nvarchar(200) NULL,
        [SeoDescription] nvarchar(500) NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [DeletedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Pages] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Permissions] (
        [Id] uniqueidentifier NOT NULL,
        [Code] nvarchar(100) NOT NULL,
        [Module] nvarchar(50) NOT NULL,
        [DisplayName] nvarchar(150) NOT NULL,
        [Description] nvarchar(400) NULL,
        CONSTRAINT [PK_Permissions] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Promotions] (
        [Id] uniqueidentifier NOT NULL,
        [Code] nvarchar(40) NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Description] nvarchar(1000) NOT NULL,
        [DiscountType] nvarchar(20) NOT NULL,
        [DiscountValue] decimal(19,2) NOT NULL,
        [MinOrderAmount] decimal(19,2) NULL,
        [ApplicableBrandId] uniqueidentifier NULL,
        [ApplicableModelId] uniqueidentifier NULL,
        [StartAtUtc] datetime2(7) NOT NULL,
        [EndAtUtc] datetime2(7) NOT NULL,
        [BannerImageUrl] nvarchar(500) NULL,
        [Status] nvarchar(20) NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [DeletedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Promotions] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Promotions_DiscountValue] CHECK ([DiscountValue] >= 0)
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Roles] (
        [Id] uniqueidentifier NOT NULL,
        [Description] nvarchar(300) NULL,
        [IsSystemRole] bit NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [Name] nvarchar(256) NULL,
        [NormalizedName] nvarchar(256) NULL,
        [ConcurrencyStamp] nvarchar(max) NULL,
        CONSTRAINT [PK_Roles] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Showrooms] (
        [Id] uniqueidentifier NOT NULL,
        [Code] nvarchar(30) NOT NULL,
        [Name] nvarchar(150) NOT NULL,
        [Address] nvarchar(300) NOT NULL,
        [City] nvarchar(80) NOT NULL,
        [Phone] nvarchar(30) NOT NULL,
        [Email] nvarchar(150) NOT NULL,
        [OpeningHours] nvarchar(150) NOT NULL,
        [Latitude] decimal(9,6) NULL,
        [Longitude] decimal(9,6) NULL,
        [ImageUrl] nvarchar(500) NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [DeletedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Showrooms] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [SystemSettings] (
        [Id] uniqueidentifier NOT NULL,
        [SettingKey] nvarchar(100) NOT NULL,
        [SettingGroup] nvarchar(50) NOT NULL,
        [ValueJson] nvarchar(max) NOT NULL,
        [Description] nvarchar(400) NULL,
        [IsPublic] bit NOT NULL,
        [UpdatedAt] datetime2(7) NOT NULL,
        [UpdatedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_SystemSettings] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Users] (
        [Id] uniqueidentifier NOT NULL,
        [FullName] nvarchar(150) NOT NULL,
        [AvatarUrl] nvarchar(500) NULL,
        [IsActive] bit NOT NULL,
        [LeadTemperature] nvarchar(20) NULL,
        [AssignedSalesId] uniqueidentifier NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [UserName] nvarchar(256) NULL,
        [NormalizedUserName] nvarchar(256) NULL,
        [Email] nvarchar(256) NULL,
        [NormalizedEmail] nvarchar(256) NULL,
        [EmailConfirmed] bit NOT NULL,
        [PasswordHash] nvarchar(max) NULL,
        [SecurityStamp] nvarchar(max) NULL,
        [ConcurrencyStamp] nvarchar(max) NULL,
        [PhoneNumber] nvarchar(max) NULL,
        [PhoneNumberConfirmed] bit NOT NULL,
        [TwoFactorEnabled] bit NOT NULL,
        [LockoutEnd] datetimeoffset NULL,
        [LockoutEnabled] bit NOT NULL,
        [AccessFailedCount] int NOT NULL,
        CONSTRAINT [PK_Users] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Options] (
        [Id] uniqueidentifier NOT NULL,
        [OptionGroupId] uniqueidentifier NOT NULL,
        [Code] nvarchar(80) NOT NULL,
        [SubCategory] nvarchar(50) NOT NULL,
        [Name] nvarchar(150) NOT NULL,
        [Description] nvarchar(1000) NULL,
        [HexColor] nvarchar(9) NULL,
        [PaintFinish] nvarchar(20) NULL,
        [Roughness] decimal(4,3) NULL,
        [Metalness] decimal(4,3) NULL,
        [Clearcoat] decimal(4,3) NULL,
        [ClearcoatRoughness] decimal(4,3) NULL,
        [ThumbnailUrl] nvarchar(500) NULL,
        [DefaultPriceDelta] decimal(19,2) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [DeletedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Options] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Options_DefaultPriceDelta] CHECK ([DefaultPriceDelta] >= 0),
        CONSTRAINT [FK_Options_OptionGroups_OptionGroupId] FOREIGN KEY ([OptionGroupId]) REFERENCES [OptionGroups] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [RoleClaims] (
        [Id] int NOT NULL IDENTITY,
        [RoleId] uniqueidentifier NOT NULL,
        [ClaimType] nvarchar(max) NULL,
        [ClaimValue] nvarchar(max) NULL,
        CONSTRAINT [PK_RoleClaims] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_RoleClaims_Roles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [Roles] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [RolePermissions] (
        [RoleId] uniqueidentifier NOT NULL,
        [PermissionId] uniqueidentifier NOT NULL,
        [GrantedAt] datetime2(7) NOT NULL,
        [GrantedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_RolePermissions] PRIMARY KEY ([RoleId], [PermissionId]),
        CONSTRAINT [FK_RolePermissions_Permissions_PermissionId] FOREIGN KEY ([PermissionId]) REFERENCES [Permissions] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_RolePermissions_Roles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [Roles] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
        [SeoImageUrl] nvarchar(500) NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [DeletedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_CarModels] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_CarModels_LaunchYear] CHECK ([LaunchYear] BETWEEN 1990 AND 2100),
        CONSTRAINT [FK_CarModels_BodyTypes_BodyTypeId] FOREIGN KEY ([BodyTypeId]) REFERENCES [BodyTypes] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_CarModels_Brands_BrandId] FOREIGN KEY ([BrandId]) REFERENCES [Brands] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_CarModels_Segments_SegmentId] FOREIGN KEY ([SegmentId]) REFERENCES [Segments] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [AppointmentSlots] (
        [Id] uniqueidentifier NOT NULL,
        [ShowroomId] uniqueidentifier NOT NULL,
        [SlotDate] date NOT NULL,
        [StartTime] time NOT NULL,
        [EndTime] time NOT NULL,
        [MaxCapacity] int NOT NULL,
        [CurrentBookedCount] int NOT NULL,
        [IsBlocked] bit NOT NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_AppointmentSlots] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_AppointmentSlots_Capacity] CHECK ([MaxCapacity] > 0 AND [CurrentBookedCount] >= 0 AND [CurrentBookedCount] <= [MaxCapacity]),
        CONSTRAINT [FK_AppointmentSlots_Showrooms_ShowroomId] FOREIGN KEY ([ShowroomId]) REFERENCES [Showrooms] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [CustomerNotes] (
        [Id] uniqueidentifier NOT NULL,
        [CustomerId] uniqueidentifier NOT NULL,
        [AuthorId] uniqueidentifier NOT NULL,
        [ShowroomId] uniqueidentifier NULL,
        [NoteType] nvarchar(30) NOT NULL,
        [Content] nvarchar(2000) NOT NULL,
        [NextFollowUpUtc] datetime2(7) NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        CONSTRAINT [PK_CustomerNotes] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_CustomerNotes_Showrooms_ShowroomId] FOREIGN KEY ([ShowroomId]) REFERENCES [Showrooms] ([Id]),
        CONSTRAINT [FK_CustomerNotes_Users_CustomerId] FOREIGN KEY ([CustomerId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Notifications] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [Type] nvarchar(50) NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Message] nvarchar(1000) NOT NULL,
        [ActionUrl] nvarchar(300) NULL,
        [IsRead] bit NOT NULL,
        [ReadAtUtc] datetime2(7) NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        CONSTRAINT [PK_Notifications] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Notifications_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [RefreshTokens] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [TokenHash] nvarchar(128) NOT NULL,
        [TokenFamilyId] uniqueidentifier NOT NULL,
        [ExpiresAtUtc] datetime2(7) NOT NULL,
        [CreatedAtUtc] datetime2(7) NOT NULL,
        [CreatedByIp] nvarchar(45) NULL,
        [RevokedAtUtc] datetime2(7) NULL,
        [ReplacedByTokenHash] nvarchar(128) NULL,
        [RevokeReason] nvarchar(200) NULL,
        CONSTRAINT [PK_RefreshTokens] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_RefreshTokens_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [StaffShowrooms] (
        [UserId] uniqueidentifier NOT NULL,
        [ShowroomId] uniqueidentifier NOT NULL,
        [IsPrimary] bit NOT NULL,
        [AssignedAt] datetime2(7) NOT NULL,
        CONSTRAINT [PK_StaffShowrooms] PRIMARY KEY ([UserId], [ShowroomId]),
        CONSTRAINT [FK_StaffShowrooms_Showrooms_ShowroomId] FOREIGN KEY ([ShowroomId]) REFERENCES [Showrooms] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_StaffShowrooms_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [UserClaims] (
        [Id] int NOT NULL IDENTITY,
        [UserId] uniqueidentifier NOT NULL,
        [ClaimType] nvarchar(max) NULL,
        [ClaimValue] nvarchar(max) NULL,
        CONSTRAINT [PK_UserClaims] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_UserClaims_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [UserLogins] (
        [LoginProvider] nvarchar(450) NOT NULL,
        [ProviderKey] nvarchar(450) NOT NULL,
        [ProviderDisplayName] nvarchar(max) NULL,
        [UserId] uniqueidentifier NOT NULL,
        CONSTRAINT [PK_UserLogins] PRIMARY KEY ([LoginProvider], [ProviderKey]),
        CONSTRAINT [FK_UserLogins_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [UserRoles] (
        [UserId] uniqueidentifier NOT NULL,
        [RoleId] uniqueidentifier NOT NULL,
        CONSTRAINT [PK_UserRoles] PRIMARY KEY ([UserId], [RoleId]),
        CONSTRAINT [FK_UserRoles_Roles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [Roles] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_UserRoles_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [UserTokens] (
        [UserId] uniqueidentifier NOT NULL,
        [LoginProvider] nvarchar(450) NOT NULL,
        [Name] nvarchar(450) NOT NULL,
        [Value] nvarchar(max) NULL,
        CONSTRAINT [PK_UserTokens] PRIMARY KEY ([UserId], [LoginProvider], [Name]),
        CONSTRAINT [FK_UserTokens_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [DeletedBy] uniqueidentifier NULL,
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
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Favorites] (
        [UserId] uniqueidentifier NOT NULL,
        [CarModelId] uniqueidentifier NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        CONSTRAINT [PK_Favorites] PRIMARY KEY ([UserId], [CarModelId]),
        CONSTRAINT [FK_Favorites_CarModels_CarModelId] FOREIGN KEY ([CarModelId]) REFERENCES [CarModels] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Favorites_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Reviews] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [CarModelId] uniqueidentifier NOT NULL,
        [Rating] tinyint NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Comment] nvarchar(2000) NOT NULL,
        [IsApproved] bit NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Reviews] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Reviews_Rating] CHECK ([Rating] BETWEEN 1 AND 5),
        CONSTRAINT [FK_Reviews_CarModels_CarModelId] FOREIGN KEY ([CarModelId]) REFERENCES [CarModels] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Reviews_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Appointments] (
        [Id] uniqueidentifier NOT NULL,
        [AppointmentCode] nvarchar(30) NOT NULL,
        [CustomerId] uniqueidentifier NULL,
        [ShowroomId] uniqueidentifier NOT NULL,
        [AppointmentSlotId] uniqueidentifier NOT NULL,
        [CarModelId] uniqueidentifier NOT NULL,
        [CarVariantId] uniqueidentifier NULL,
        [AssignedSalesId] uniqueidentifier NULL,
        [AppointmentType] nvarchar(20) NOT NULL,
        [CustomerName] nvarchar(150) NOT NULL,
        [CustomerPhone] nvarchar(25) NOT NULL,
        [CustomerEmail] nvarchar(150) NOT NULL,
        [Notes] nvarchar(1000) NULL,
        [Status] nvarchar(20) NOT NULL,
        [CancelReason] nvarchar(500) NULL,
        [RowVersion] rowversion NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Appointments] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Appointments_AppointmentSlots_AppointmentSlotId] FOREIGN KEY ([AppointmentSlotId]) REFERENCES [AppointmentSlots] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Appointments_CarModels_CarModelId] FOREIGN KEY ([CarModelId]) REFERENCES [CarModels] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Appointments_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id]),
        CONSTRAINT [FK_Appointments_Showrooms_ShowroomId] FOREIGN KEY ([ShowroomId]) REFERENCES [Showrooms] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Appointments_Users_CustomerId] FOREIGN KEY ([CustomerId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
        [AnimationConfigJson] nvarchar(max) NULL,
        [IsPlaceholder] bit NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [DeletedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Car3DAssets] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Car3DAssets_FileSize] CHECK ([FileSizeBytes] > 0),
        CONSTRAINT [FK_Car3DAssets_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
        CONSTRAINT [FK_CarImages_CarModels_CarModelId] FOREIGN KEY ([CarModelId]) REFERENCES [CarModels] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_CarImages_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
        CONSTRAINT [FK_CarSpecifications_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
        CONSTRAINT [FK_CarVideos_CarModels_CarModelId] FOREIGN KEY ([CarModelId]) REFERENCES [CarModels] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_CarVideos_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [InventoryVehicles] (
        [Id] uniqueidentifier NOT NULL,
        [Vin] nvarchar(17) NOT NULL,
        [LicensePlate] nvarchar(20) NULL,
        [CarVariantId] uniqueidentifier NOT NULL,
        [ShowroomId] uniqueidentifier NOT NULL,
        [ExteriorColorOptionId] uniqueidentifier NULL,
        [InteriorColorOptionId] uniqueidentifier NULL,
        [ExteriorColorName] nvarchar(100) NOT NULL,
        [SellingPrice] decimal(19,2) NOT NULL,
        [StockInDate] datetime2(7) NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [Notes] nvarchar(500) NULL,
        [RowVersion] rowversion NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [DeletedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_InventoryVehicles] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_InventoryVehicles_SellingPrice] CHECK ([SellingPrice] >= 0),
        CONSTRAINT [FK_InventoryVehicles_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_InventoryVehicles_Showrooms_ShowroomId] FOREIGN KEY ([ShowroomId]) REFERENCES [Showrooms] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [OptionRules] (
        [Id] uniqueidentifier NOT NULL,
        [CarVariantId] uniqueidentifier NULL,
        [SourceOptionId] uniqueidentifier NOT NULL,
        [TargetOptionId] uniqueidentifier NOT NULL,
        [RuleType] nvarchar(20) NOT NULL,
        [Message] nvarchar(300) NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_OptionRules] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_OptionRules_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id]),
        CONSTRAINT [FK_OptionRules_Options_SourceOptionId] FOREIGN KEY ([SourceOptionId]) REFERENCES [Options] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_OptionRules_Options_TargetOptionId] FOREIGN KEY ([TargetOptionId]) REFERENCES [Options] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [VariantOptions] (
        [Id] uniqueidentifier NOT NULL,
        [CarVariantId] uniqueidentifier NOT NULL,
        [OptionId] uniqueidentifier NOT NULL,
        [PriceDeltaOverride] decimal(19,2) NULL,
        [IsDefault] bit NOT NULL,
        [IsRequired] bit NOT NULL,
        [IsAvailable] bit NOT NULL,
        [DisplayOrder] int NOT NULL,
        CONSTRAINT [PK_VariantOptions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_VariantOptions_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_VariantOptions_Options_OptionId] FOREIGN KEY ([OptionId]) REFERENCES [Options] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
        CONSTRAINT [FK_CameraPresets_Car3DAssets_Car3DAssetId] FOREIGN KEY ([Car3DAssetId]) REFERENCES [Car3DAssets] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Configurations] (
        [Id] uniqueidentifier NOT NULL,
        [ShareCode] nvarchar(16) NOT NULL,
        [UserId] uniqueidentifier NULL,
        [CarVariantId] uniqueidentifier NOT NULL,
        [Car3DAssetId] uniqueidentifier NULL,
        [Name] nvarchar(200) NOT NULL,
        [BasePriceSnapshot] decimal(19,2) NOT NULL,
        [OptionsTotalSnapshot] decimal(19,2) NOT NULL,
        [GrandTotalSnapshot] decimal(19,2) NOT NULL,
        [ThumbnailUrl] nvarchar(500) NULL,
        [IsPublic] bit NOT NULL,
        [RowVersion] rowversion NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        [IsDeleted] bit NOT NULL,
        [DeletedAt] datetime2(7) NULL,
        [DeletedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Configurations] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Configurations_Car3DAssets_Car3DAssetId] FOREIGN KEY ([Car3DAssetId]) REFERENCES [Car3DAssets] ([Id]),
        CONSTRAINT [FK_Configurations_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Configurations_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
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
        CONSTRAINT [FK_MaterialMappings_Car3DAssets_Car3DAssetId] FOREIGN KEY ([Car3DAssetId]) REFERENCES [Car3DAssets] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [MeshMappings] (
        [Id] uniqueidentifier NOT NULL,
        [Car3DAssetId] uniqueidentifier NOT NULL,
        [OptionId] uniqueidentifier NULL,
        [OptionCode] nvarchar(80) NOT NULL,
        [TargetMeshPattern] nvarchar(200) NOT NULL,
        [ActionType] nvarchar(30) NOT NULL,
        [GroupKey] nvarchar(60) NULL,
        [DefaultVisible] bit NOT NULL,
        CONSTRAINT [PK_MeshMappings] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_MeshMappings_Car3DAssets_Car3DAssetId] FOREIGN KEY ([Car3DAssetId]) REFERENCES [Car3DAssets] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_MeshMappings_Options_OptionId] FOREIGN KEY ([OptionId]) REFERENCES [Options] ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [InventoryTransactions] (
        [Id] bigint NOT NULL IDENTITY,
        [InventoryVehicleId] uniqueidentifier NOT NULL,
        [TransactionType] nvarchar(30) NOT NULL,
        [FromShowroomId] uniqueidentifier NULL,
        [ToShowroomId] uniqueidentifier NULL,
        [ReferenceOrderId] uniqueidentifier NULL,
        [Note] nvarchar(500) NULL,
        [PerformedBy] uniqueidentifier NOT NULL,
        [PerformedAt] datetime2(7) NOT NULL,
        CONSTRAINT [PK_InventoryTransactions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_InventoryTransactions_InventoryVehicles_InventoryVehicleId] FOREIGN KEY ([InventoryVehicleId]) REFERENCES [InventoryVehicles] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_InventoryTransactions_Users_PerformedBy] FOREIGN KEY ([PerformedBy]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [VehicleReservations] (
        [Id] uniqueidentifier NOT NULL,
        [InventoryVehicleId] uniqueidentifier NOT NULL,
        [OrderId] uniqueidentifier NULL,
        [CustomerId] uniqueidentifier NOT NULL,
        [ReservedBy] uniqueidentifier NOT NULL,
        [ReservedAtUtc] datetime2(7) NOT NULL,
        [ExpiresAtUtc] datetime2(7) NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_VehicleReservations] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_VehicleReservations_InventoryVehicles_InventoryVehicleId] FOREIGN KEY ([InventoryVehicleId]) REFERENCES [InventoryVehicles] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_VehicleReservations_Users_CustomerId] FOREIGN KEY ([CustomerId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [ConfigurationItems] (
        [Id] uniqueidentifier NOT NULL,
        [ConfigurationId] uniqueidentifier NOT NULL,
        [OptionId] uniqueidentifier NOT NULL,
        [PriceDeltaAtSave] decimal(19,2) NOT NULL,
        [IncludedByPackageOptionId] uniqueidentifier NULL,
        CONSTRAINT [PK_ConfigurationItems] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_ConfigurationItems_Configurations_ConfigurationId] FOREIGN KEY ([ConfigurationId]) REFERENCES [Configurations] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ConfigurationItems_Options_OptionId] FOREIGN KEY ([OptionId]) REFERENCES [Options] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Quotations] (
        [Id] uniqueidentifier NOT NULL,
        [QuoteCode] nvarchar(30) NOT NULL,
        [CustomerId] uniqueidentifier NOT NULL,
        [ShowroomId] uniqueidentifier NOT NULL,
        [CarVariantId] uniqueidentifier NOT NULL,
        [ConfigurationId] uniqueidentifier NULL,
        [AssignedSalesId] uniqueidentifier NULL,
        [Status] nvarchar(25) NOT NULL,
        [BasePriceSnapshot] decimal(19,2) NOT NULL,
        [OptionsTotalSnapshot] decimal(19,2) NOT NULL,
        [DiscountAmount] decimal(19,2) NOT NULL,
        [TaxAndFeesEstimate] decimal(19,2) NOT NULL,
        [GrandTotalSnapshot] decimal(19,2) NOT NULL,
        [ConfigurationJsonSnapshot] nvarchar(max) NOT NULL,
        [CustomerNote] nvarchar(1000) NULL,
        [StaffNote] nvarchar(1000) NULL,
        [ExpiresAtUtc] datetime2(7) NOT NULL,
        [RowVersion] rowversion NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Quotations] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Quotations_GrandTotal] CHECK ([GrandTotalSnapshot] >= 0),
        CONSTRAINT [FK_Quotations_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Quotations_Configurations_ConfigurationId] FOREIGN KEY ([ConfigurationId]) REFERENCES [Configurations] ([Id]),
        CONSTRAINT [FK_Quotations_Showrooms_ShowroomId] FOREIGN KEY ([ShowroomId]) REFERENCES [Showrooms] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Quotations_Users_CustomerId] FOREIGN KEY ([CustomerId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Orders] (
        [Id] uniqueidentifier NOT NULL,
        [OrderCode] nvarchar(30) NOT NULL,
        [QuotationId] uniqueidentifier NULL,
        [CustomerId] uniqueidentifier NOT NULL,
        [ShowroomId] uniqueidentifier NOT NULL,
        [CarVariantId] uniqueidentifier NOT NULL,
        [InventoryVehicleId] uniqueidentifier NULL,
        [AssignedSalesId] uniqueidentifier NULL,
        [Status] nvarchar(30) NOT NULL,
        [BasePriceSnapshot] decimal(19,2) NOT NULL,
        [OptionsTotalSnapshot] decimal(19,2) NOT NULL,
        [DiscountAmount] decimal(19,2) NOT NULL,
        [GrandTotalSnapshot] decimal(19,2) NOT NULL,
        [RequiredDepositAmount] decimal(19,2) NOT NULL,
        [PaidDepositAmount] decimal(19,2) NOT NULL,
        [ConfigurationJsonSnapshot] nvarchar(max) NOT NULL,
        [CustomerFullNameSnapshot] nvarchar(150) NOT NULL,
        [CustomerPhoneSnapshot] nvarchar(25) NOT NULL,
        [CustomerEmailSnapshot] nvarchar(150) NOT NULL,
        [InternalNote] nvarchar(1000) NULL,
        [RowVersion] rowversion NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Orders] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Orders_GrandTotal] CHECK ([GrandTotalSnapshot] >= 0),
        CONSTRAINT [CK_Orders_PaidDeposit] CHECK ([PaidDepositAmount] >= 0),
        CONSTRAINT [FK_Orders_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Orders_InventoryVehicles_InventoryVehicleId] FOREIGN KEY ([InventoryVehicleId]) REFERENCES [InventoryVehicles] ([Id]),
        CONSTRAINT [FK_Orders_Quotations_QuotationId] FOREIGN KEY ([QuotationId]) REFERENCES [Quotations] ([Id]),
        CONSTRAINT [FK_Orders_Showrooms_ShowroomId] FOREIGN KEY ([ShowroomId]) REFERENCES [Showrooms] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Orders_Users_CustomerId] FOREIGN KEY ([CustomerId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [QuotationItems] (
        [Id] uniqueidentifier NOT NULL,
        [QuotationId] uniqueidentifier NOT NULL,
        [OptionId] uniqueidentifier NULL,
        [OptionCodeSnapshot] nvarchar(80) NOT NULL,
        [OptionNameSnapshot] nvarchar(150) NOT NULL,
        [OptionGroupNameSnapshot] nvarchar(100) NOT NULL,
        [UnitPriceSnapshot] decimal(19,2) NOT NULL,
        [IsIncludedInPackage] bit NOT NULL,
        CONSTRAINT [PK_QuotationItems] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_QuotationItems_Quotations_QuotationId] FOREIGN KEY ([QuotationId]) REFERENCES [Quotations] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [OrderItems] (
        [Id] uniqueidentifier NOT NULL,
        [OrderId] uniqueidentifier NOT NULL,
        [OptionId] uniqueidentifier NULL,
        [OptionCodeSnapshot] nvarchar(80) NOT NULL,
        [OptionNameSnapshot] nvarchar(150) NOT NULL,
        [OptionGroupNameSnapshot] nvarchar(100) NOT NULL,
        [UnitPriceSnapshot] decimal(19,2) NOT NULL,
        [IsIncludedInPackage] bit NOT NULL,
        CONSTRAINT [PK_OrderItems] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_OrderItems_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [OrderStatusHistory] (
        [Id] bigint NOT NULL IDENTITY,
        [OrderId] uniqueidentifier NOT NULL,
        [FromStatus] nvarchar(30) NOT NULL,
        [ToStatus] nvarchar(30) NOT NULL,
        [ChangedBy] uniqueidentifier NOT NULL,
        [Reason] nvarchar(500) NULL,
        [ChangedAtUtc] datetime2(7) NOT NULL,
        CONSTRAINT [PK_OrderStatusHistory] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_OrderStatusHistory_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Payments] (
        [Id] uniqueidentifier NOT NULL,
        [PaymentCode] nvarchar(30) NOT NULL,
        [OrderId] uniqueidentifier NOT NULL,
        [CustomerId] uniqueidentifier NOT NULL,
        [IdempotencyKey] nvarchar(100) NOT NULL,
        [PaymentType] nvarchar(20) NOT NULL,
        [Provider] nvarchar(60) NOT NULL,
        [Amount] decimal(19,2) NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [IsSandbox] bit NOT NULL,
        [ExternalTransactionRef] nvarchar(120) NULL,
        [PaidAtUtc] datetime2(7) NULL,
        [ConfirmedBy] uniqueidentifier NULL,
        [ConfirmedAtUtc] datetime2(7) NULL,
        [MetadataJson] nvarchar(max) NULL,
        [RowVersion] rowversion NOT NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Payments] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Payments_Amount] CHECK ([Amount] > 0),
        CONSTRAINT [FK_Payments_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Payments_Users_CustomerId] FOREIGN KEY ([CustomerId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE TABLE [Refunds] (
        [Id] uniqueidentifier NOT NULL,
        [RefundCode] nvarchar(30) NOT NULL,
        [PaymentId] uniqueidentifier NOT NULL,
        [OrderId] uniqueidentifier NOT NULL,
        [Amount] decimal(19,2) NOT NULL,
        [Reason] nvarchar(500) NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [RequestedBy] uniqueidentifier NOT NULL,
        [ApprovedBy] uniqueidentifier NULL,
        [ProcessedAtUtc] datetime2(7) NULL,
        [CreatedAt] datetime2(7) NOT NULL,
        [UpdatedAt] datetime2(7) NULL,
        [CreatedBy] uniqueidentifier NULL,
        [UpdatedBy] uniqueidentifier NULL,
        CONSTRAINT [PK_Refunds] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Refunds_Amount] CHECK ([Amount] > 0),
        CONSTRAINT [FK_Refunds_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Refunds_Payments_PaymentId] FOREIGN KEY ([PaymentId]) REFERENCES [Payments] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Appointments_AppointmentCode] ON [Appointments] ([AppointmentCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Appointments_AppointmentSlotId] ON [Appointments] ([AppointmentSlotId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Appointments_CarModelId] ON [Appointments] ([CarModelId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Appointments_CarVariantId] ON [Appointments] ([CarVariantId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Appointments_CustomerId] ON [Appointments] ([CustomerId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Appointments_Showroom_Slot_Status] ON [Appointments] ([ShowroomId], [AppointmentSlotId], [Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_AppointmentSlots_ShowroomId_SlotDate_StartTime] ON [AppointmentSlots] ([ShowroomId], [SlotDate], [StartTime]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Articles_Slug] ON [Articles] ([Slug]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AuditLogs_Created_Entity] ON [AuditLogs] ([CreatedAtUtc], [EntityName], [UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_BodyTypes_Slug] ON [BodyTypes] ([Slug]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Brands_IsActive_DisplayOrder] ON [Brands] ([IsActive], [DisplayOrder]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Brands_Slug] ON [Brands] ([Slug]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CameraPresets_Car3DAssetId] ON [CameraPresets] ([Car3DAssetId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Car3DAssets_CarVariantId_Version] ON [Car3DAssets] ([CarVariantId], [Version]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CarImages_CarModelId_ImageType_DisplayOrder] ON [CarImages] ([CarModelId], [ImageType], [DisplayOrder]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CarImages_CarVariantId] ON [CarImages] ([CarVariantId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CarModels_BodyTypeId] ON [CarModels] ([BodyTypeId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CarModels_BrandId] ON [CarModels] ([BrandId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_CarModels_Filter] ON [CarModels] ([Status], [BrandId], [SegmentId], [BodyTypeId], [LaunchYear]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CarModels_SegmentId] ON [CarModels] ([SegmentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_CarModels_Slug] ON [CarModels] ([Slug]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CarSpecifications_CarVariantId_Category_DisplayOrder] ON [CarSpecifications] ([CarVariantId], [Category], [DisplayOrder]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CarVariants_CarModelId] ON [CarVariants] ([CarModelId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CarVariants_FuelTypeId] ON [CarVariants] ([FuelTypeId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_CarVariants_PriceFilter] ON [CarVariants] ([Status], [FuelTypeId], [BasePrice], [Horsepower], [Seats]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_CarVariants_Slug] ON [CarVariants] ([Slug]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CarVideos_CarModelId] ON [CarVideos] ([CarModelId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CarVideos_CarVariantId] ON [CarVideos] ([CarVariantId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_ConfigurationItems_ConfigurationId_OptionId] ON [ConfigurationItems] ([ConfigurationId], [OptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ConfigurationItems_OptionId] ON [ConfigurationItems] ([OptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Configurations_Car3DAssetId] ON [Configurations] ([Car3DAssetId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Configurations_CarVariantId] ON [Configurations] ([CarVariantId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Configurations_ShareCode] ON [Configurations] ([ShareCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Configurations_UserId] ON [Configurations] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CustomerNotes_CustomerId] ON [CustomerNotes] ([CustomerId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_CustomerNotes_ShowroomId] ON [CustomerNotes] ([ShowroomId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_EnvironmentPresets_Code] ON [EnvironmentPresets] ([Code]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Favorites_CarModelId] ON [Favorites] ([CarModelId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_FuelTypes_Slug] ON [FuelTypes] ([Slug]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_InventoryTransactions_InventoryVehicleId] ON [InventoryTransactions] ([InventoryVehicleId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_InventoryTransactions_PerformedBy] ON [InventoryTransactions] ([PerformedBy]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_InventoryVehicles_CarVariantId] ON [InventoryVehicles] ([CarVariantId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_InventoryVehicles_ShowroomId_Status_CarVariantId] ON [InventoryVehicles] ([ShowroomId], [Status], [CarVariantId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UX_InventoryVehicles_VIN] ON [InventoryVehicles] ([Vin]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_MaterialMappings_Car3DAssetId] ON [MaterialMappings] ([Car3DAssetId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_MeshMappings_Car3DAssetId] ON [MeshMappings] ([Car3DAssetId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_MeshMappings_OptionId] ON [MeshMappings] ([OptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_NavigationItems_ParentId] ON [NavigationItems] ([ParentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Notifications_UserId_IsRead_CreatedAt] ON [Notifications] ([UserId], [IsRead], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_OptionGroups_Code] ON [OptionGroups] ([Code]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_OptionRules_CarVariantId] ON [OptionRules] ([CarVariantId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_OptionRules_SourceOptionId] ON [OptionRules] ([SourceOptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_OptionRules_TargetOptionId] ON [OptionRules] ([TargetOptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Options_Code] ON [Options] ([Code]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Options_OptionGroupId] ON [Options] ([OptionGroupId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_OrderItems_OrderId] ON [OrderItems] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Orders_CarVariantId] ON [Orders] ([CarVariantId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Orders_CustomerId] ON [Orders] ([CustomerId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Orders_InventoryVehicleId] ON [Orders] ([InventoryVehicleId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Orders_OrderCode] ON [Orders] ([OrderCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Orders_QuotationId] ON [Orders] ([QuotationId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Orders_Showroom_Status_Created] ON [Orders] ([ShowroomId], [Status], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_OrderStatusHistory_OrderId] ON [OrderStatusHistory] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Pages_Slug] ON [Pages] ([Slug]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Payments_CustomerId] ON [Payments] ([CustomerId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Payments_IdempotencyKey] ON [Payments] ([IdempotencyKey]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Payments_OrderId] ON [Payments] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Payments_PaymentCode] ON [Payments] ([PaymentCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Permissions_Code] ON [Permissions] ([Code]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Promotions_Code] ON [Promotions] ([Code]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_QuotationItems_QuotationId] ON [QuotationItems] ([QuotationId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Quotations_CarVariantId] ON [Quotations] ([CarVariantId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Quotations_ConfigurationId] ON [Quotations] ([ConfigurationId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Quotations_CustomerId] ON [Quotations] ([CustomerId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Quotations_QuoteCode] ON [Quotations] ([QuoteCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Quotations_ShowroomId] ON [Quotations] ([ShowroomId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_RefreshTokens_Hash] ON [RefreshTokens] ([TokenHash]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_RefreshTokens_TokenFamilyId] ON [RefreshTokens] ([TokenFamilyId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_RefreshTokens_UserId] ON [RefreshTokens] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Refunds_OrderId] ON [Refunds] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Refunds_PaymentId] ON [Refunds] ([PaymentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Refunds_RefundCode] ON [Refunds] ([RefundCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Reviews_CarModelId] ON [Reviews] ([CarModelId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Reviews_UserId] ON [Reviews] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_RoleClaims_RoleId] ON [RoleClaims] ([RoleId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_RolePermissions_PermissionId] ON [RolePermissions] ([PermissionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [RoleNameIndex] ON [Roles] ([NormalizedName]) WHERE [NormalizedName] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Segments_Slug] ON [Segments] ([Slug]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Showrooms_Code] ON [Showrooms] ([Code]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_StaffShowrooms_ShowroomId] ON [StaffShowrooms] ([ShowroomId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_SystemSettings_SettingKey] ON [SystemSettings] ([SettingKey]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_UserClaims_UserId] ON [UserClaims] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_UserLogins_UserId] ON [UserLogins] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_UserRoles_RoleId] ON [UserRoles] ([RoleId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [EmailIndex] ON [Users] ([NormalizedEmail]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UserNameIndex] ON [Users] ([NormalizedUserName]) WHERE [NormalizedUserName] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_VariantOptions_CarVariantId_OptionId] ON [VariantOptions] ([CarVariantId], [OptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_VariantOptions_OptionId] ON [VariantOptions] ([OptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_VehicleReservations_CustomerId] ON [VehicleReservations] ([CustomerId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UX_VehicleReservations_ActiveVIN] ON [VehicleReservations] ([InventoryVehicleId]) WHERE [Status] = ''Active''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127113900_InitialCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127113900_InitialCreate', N'10.0.15');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [CameraPresets] DROP CONSTRAINT [FK_CameraPresets_Car3DAssets_Car3DAssetId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [CarSpecifications] DROP CONSTRAINT [FK_CarSpecifications_CarVariants_CarVariantId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [ConfigurationItems] DROP CONSTRAINT [FK_ConfigurationItems_Configurations_ConfigurationId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [MaterialMappings] DROP CONSTRAINT [FK_MaterialMappings_Car3DAssets_Car3DAssetId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [MeshMappings] DROP CONSTRAINT [FK_MeshMappings_Car3DAssets_Car3DAssetId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [OrderItems] DROP CONSTRAINT [FK_OrderItems_Orders_OrderId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [OrderStatusHistory] DROP CONSTRAINT [FK_OrderStatusHistory_Orders_OrderId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [QuotationItems] DROP CONSTRAINT [FK_QuotationItems_Quotations_QuotationId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [RoleClaims] DROP CONSTRAINT [FK_RoleClaims_Roles_RoleId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [RolePermissions] DROP CONSTRAINT [FK_RolePermissions_Roles_RoleId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [UserClaims] DROP CONSTRAINT [FK_UserClaims_Users_UserId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [UserLogins] DROP CONSTRAINT [FK_UserLogins_Users_UserId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [UserRoles] DROP CONSTRAINT [FK_UserRoles_Roles_RoleId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [UserRoles] DROP CONSTRAINT [FK_UserRoles_Users_UserId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [UserTokens] DROP CONSTRAINT [FK_UserTokens_Users_UserId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    DROP INDEX [UserNameIndex] ON [Users];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    DROP INDEX [IX_Orders_Showroom_Status_Created] ON [Orders];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    DROP INDEX [IX_CarVariants_PriceFilter] ON [CarVariants];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    DROP INDEX [IX_CarModels_Filter] ON [CarModels];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    DROP INDEX [IX_AuditLogs_Created_Entity] ON [AuditLogs];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    DECLARE @var nvarchar(max);
    SELECT @var = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[MediaAssets]') AND [c].[name] = N'UploadedBy');
    IF @var IS NOT NULL EXEC(N'ALTER TABLE [MediaAssets] DROP CONSTRAINT ' + @var + ';');
    ALTER TABLE [MediaAssets] ALTER COLUMN [UploadedBy] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [MediaAssets] ADD [DeletedAt] datetime2(7) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [MediaAssets] ADD [DeletedBy] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    DECLARE @var1 nvarchar(max);
    SELECT @var1 = QUOTENAME([d].[name])
    FROM [sys].[default_constraints] [d]
    INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
    WHERE ([d].[parent_object_id] = OBJECT_ID(N'[Articles]') AND [c].[name] = N'AuthorId');
    IF @var1 IS NOT NULL EXEC(N'ALTER TABLE [Articles] DROP CONSTRAINT ' + @var1 + ';');
    ALTER TABLE [Articles] ALTER COLUMN [AuthorId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_VehicleReservations_OrderId] ON [VehicleReservations] ([OrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_VehicleReservations_ReservedBy] ON [VehicleReservations] ([ReservedBy]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UserNameIndex] ON [Users] ([NormalizedUserName]) WHERE [NormalizedUserName] IS NOT NULL AND [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_Refunds_ApprovedBy] ON [Refunds] ([ApprovedBy]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_Refunds_RequestedBy] ON [Refunds] ([RequestedBy]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_Promotions_ApplicableBrandId] ON [Promotions] ([ApplicableBrandId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_Promotions_ApplicableModelId] ON [Promotions] ([ApplicableModelId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    EXEC(N'ALTER TABLE [Promotions] ADD CONSTRAINT [CK_Promotions_DateRange] CHECK ([EndAtUtc] > [StartAtUtc])');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_Payments_ConfirmedBy] ON [Payments] ([ConfirmedBy]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_OrderStatusHistory_ChangedBy] ON [OrderStatusHistory] ([ChangedBy]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_Orders_AssignedSalesId] ON [Orders] ([AssignedSalesId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_Orders_Showroom_Status_Created] ON [Orders] ([ShowroomId], [Status], [CreatedAt] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    EXEC(N'ALTER TABLE [OptionRules] ADD CONSTRAINT [CK_OptionRules_DifferentOptions] CHECK ([SourceOptionId] <> [TargetOptionId])');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_MediaAssets_UploadedBy] ON [MediaAssets] ([UploadedBy]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_InventoryVehicles_ExteriorColorOptionId] ON [InventoryVehicles] ([ExteriorColorOptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_InventoryVehicles_InteriorColorOptionId] ON [InventoryVehicles] ([InteriorColorOptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_InventoryTransactions_FromShowroomId] ON [InventoryTransactions] ([FromShowroomId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_InventoryTransactions_ReferenceOrderId] ON [InventoryTransactions] ([ReferenceOrderId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_InventoryTransactions_ToShowroomId] ON [InventoryTransactions] ([ToShowroomId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_CustomerNotes_AuthorId] ON [CustomerNotes] ([AuthorId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_ConfigurationItems_IncludedByPackageOptionId] ON [ConfigurationItems] ([IncludedByPackageOptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_CarVariants_PriceFilter] ON [CarVariants] ([Status], [FuelTypeId], [BasePrice], [Horsepower], [Seats]) INCLUDE ([CarModelId], [Name], [Slug]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_CarModels_Filter] ON [CarModels] ([Status], [BrandId], [SegmentId], [BodyTypeId], [LaunchYear]) INCLUDE ([Name], [Slug], [IsFeatured], [IsNewRelease]) WHERE [IsDeleted] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_AuditLogs_Created_Entity] ON [AuditLogs] ([CreatedAtUtc] DESC, [EntityName], [UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    CREATE INDEX [IX_Articles_AuthorId] ON [Articles] ([AuthorId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    EXEC(N'ALTER TABLE [AppointmentSlots] ADD CONSTRAINT [CK_AppointmentSlots_TimeRange] CHECK ([EndTime] > [StartTime])');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [Articles] ADD CONSTRAINT [FK_Articles_Users_AuthorId] FOREIGN KEY ([AuthorId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [CameraPresets] ADD CONSTRAINT [FK_CameraPresets_Car3DAssets_Car3DAssetId] FOREIGN KEY ([Car3DAssetId]) REFERENCES [Car3DAssets] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [CarSpecifications] ADD CONSTRAINT [FK_CarSpecifications_CarVariants_CarVariantId] FOREIGN KEY ([CarVariantId]) REFERENCES [CarVariants] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [ConfigurationItems] ADD CONSTRAINT [FK_ConfigurationItems_Configurations_ConfigurationId] FOREIGN KEY ([ConfigurationId]) REFERENCES [Configurations] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [ConfigurationItems] ADD CONSTRAINT [FK_ConfigurationItems_Options_IncludedByPackageOptionId] FOREIGN KEY ([IncludedByPackageOptionId]) REFERENCES [Options] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [CustomerNotes] ADD CONSTRAINT [FK_CustomerNotes_Users_AuthorId] FOREIGN KEY ([AuthorId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [InventoryTransactions] ADD CONSTRAINT [FK_InventoryTransactions_Orders_ReferenceOrderId] FOREIGN KEY ([ReferenceOrderId]) REFERENCES [Orders] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [InventoryTransactions] ADD CONSTRAINT [FK_InventoryTransactions_Showrooms_FromShowroomId] FOREIGN KEY ([FromShowroomId]) REFERENCES [Showrooms] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [InventoryTransactions] ADD CONSTRAINT [FK_InventoryTransactions_Showrooms_ToShowroomId] FOREIGN KEY ([ToShowroomId]) REFERENCES [Showrooms] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [InventoryVehicles] ADD CONSTRAINT [FK_InventoryVehicles_Options_ExteriorColorOptionId] FOREIGN KEY ([ExteriorColorOptionId]) REFERENCES [Options] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [InventoryVehicles] ADD CONSTRAINT [FK_InventoryVehicles_Options_InteriorColorOptionId] FOREIGN KEY ([InteriorColorOptionId]) REFERENCES [Options] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [MaterialMappings] ADD CONSTRAINT [FK_MaterialMappings_Car3DAssets_Car3DAssetId] FOREIGN KEY ([Car3DAssetId]) REFERENCES [Car3DAssets] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [MediaAssets] ADD CONSTRAINT [FK_MediaAssets_Users_UploadedBy] FOREIGN KEY ([UploadedBy]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [MeshMappings] ADD CONSTRAINT [FK_MeshMappings_Car3DAssets_Car3DAssetId] FOREIGN KEY ([Car3DAssetId]) REFERENCES [Car3DAssets] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [OrderItems] ADD CONSTRAINT [FK_OrderItems_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [Orders] ADD CONSTRAINT [FK_Orders_Users_AssignedSalesId] FOREIGN KEY ([AssignedSalesId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [OrderStatusHistory] ADD CONSTRAINT [FK_OrderStatusHistory_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [OrderStatusHistory] ADD CONSTRAINT [FK_OrderStatusHistory_Users_ChangedBy] FOREIGN KEY ([ChangedBy]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [Payments] ADD CONSTRAINT [FK_Payments_Users_ConfirmedBy] FOREIGN KEY ([ConfirmedBy]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [Promotions] ADD CONSTRAINT [FK_Promotions_Brands_ApplicableBrandId] FOREIGN KEY ([ApplicableBrandId]) REFERENCES [Brands] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [Promotions] ADD CONSTRAINT [FK_Promotions_CarModels_ApplicableModelId] FOREIGN KEY ([ApplicableModelId]) REFERENCES [CarModels] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [QuotationItems] ADD CONSTRAINT [FK_QuotationItems_Quotations_QuotationId] FOREIGN KEY ([QuotationId]) REFERENCES [Quotations] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [Refunds] ADD CONSTRAINT [FK_Refunds_Users_ApprovedBy] FOREIGN KEY ([ApprovedBy]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [Refunds] ADD CONSTRAINT [FK_Refunds_Users_RequestedBy] FOREIGN KEY ([RequestedBy]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [RoleClaims] ADD CONSTRAINT [FK_RoleClaims_Roles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [Roles] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [RolePermissions] ADD CONSTRAINT [FK_RolePermissions_Roles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [Roles] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [UserClaims] ADD CONSTRAINT [FK_UserClaims_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [UserLogins] ADD CONSTRAINT [FK_UserLogins_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [UserRoles] ADD CONSTRAINT [FK_UserRoles_Roles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [Roles] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [UserRoles] ADD CONSTRAINT [FK_UserRoles_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [UserTokens] ADD CONSTRAINT [FK_UserTokens_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [VehicleReservations] ADD CONSTRAINT [FK_VehicleReservations_Orders_OrderId] FOREIGN KEY ([OrderId]) REFERENCES [Orders] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    ALTER TABLE [VehicleReservations] ADD CONSTRAINT [FK_VehicleReservations_Users_ReservedBy] FOREIGN KEY ([ReservedBy]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127115406_Phase1ReviewHardening'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127115406_Phase1ReviewHardening', N'10.0.15');
END;

COMMIT;
GO

