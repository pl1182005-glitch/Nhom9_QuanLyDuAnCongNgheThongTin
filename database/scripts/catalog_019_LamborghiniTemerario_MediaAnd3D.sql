-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Lamborghini Temerario Media Gallery & 3D USDZ Asset
-- Database: auto360_catalog_db
-- Safe to re-run multiple times: preserves existing CarModel / CarVariant / CarImage / Car3DAsset IDs
-- and never inserts duplicate CarImages, MaterialMappings, or CameraPresets rows.
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @ModelId UNIQUEIDENTIFIER;
SELECT @ModelId = [Id]
FROM [CarModels]
WHERE [Slug] = N'lamborghini-temerario' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel lamborghini-temerario not found in auto360_catalog_db.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @Variants TABLE (
    Seq INT IDENTITY(1, 1) NOT NULL,
    VariantId UNIQUEIDENTIFIER NOT NULL,
    VariantName NVARCHAR(200) NOT NULL
);

INSERT INTO @Variants (VariantId, VariantName)
SELECT [Id], [Name]
FROM [CarVariants]
WHERE [CarModelId] = @ModelId AND [IsDeleted] = 0
ORDER BY [IsDefaultVariant] DESC, [BasePrice] DESC;

DECLARE @VariantCount INT = (SELECT COUNT(*) FROM @Variants);
IF @VariantCount = 0
BEGIN
    RAISERROR(N'No active CarVariant found for lamborghini-temerario.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/lamborghini/temerario/front-three-quarter-blu.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/lamborghini-temerario.usdz';
DECLARE @ModelBytes BIGINT = 10056833;
DECLARE @ModelSha256 NVARCHAR(128) = N'a58a0ea538d8c445409e886624f6cf59f1193311883761629905e1c5af47faf1';

-- 1. Update CarImages idempotently (Hero -> Exterior -> Interior)
--    Preserve existing primary row ID when replacing placeholder SVG.
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/lamborghini/temerario/front-three-quarter-blu.webp',     N'Lamborghini Temerario – góc trước 3/4 màu xanh Blu Marinus nổi bật đường nét thân xe cắt xẻ khí động học và mâm đúc đa chấu đen'),
(2, N'Exterior', 0, N'/storage/images/lamborghini/temerario/side-profile-sant-agata.webp',     N'Lamborghini Temerario – góc ngang toàn thân tại Sant''Agata Bolognese khoe tỷ lệ động cơ đặt giữa và hốc gió bên hông'),
(3, N'Exterior', 0, N'/storage/images/lamborghini/temerario/front-headlights-track-giallo.webp', N'Lamborghini Temerario – góc đầu xe màu vàng Giallo Inti trên đường đua đêm với cụm đèn DRL lục giác đặc trưng'),
(4, N'Exterior', 0, N'/storage/images/lamborghini/temerario/rear-exhaust-villa.webp',          N'Lamborghini Temerario – góc đuôi xe màu trắng Bianco Monocerus với đèn hậu lục giác, ống xả trung tâm cỡ lớn và khuếch tán gió'),
(5, N'Interior', 0, N'/storage/images/lamborghini/temerario/interior-cockpit-wide.webp',       N'Lamborghini Temerario – toàn cảnh khoang lái bọc da nâu da bò phối sợi carbon với ba màn hình kỹ thuật số và nút khởi động nắp đỏ'),
(6, N'Interior', 0, N'/storage/images/lamborghini/temerario/interior-cabin-angle.webp',        N'Lamborghini Temerario – góc nghiêng khoang cabin nổi bật vô lăng carbon thể thao, ghế ôm thân người và bệ trung tâm bất đối xứng');

IF EXISTS (
    SELECT 1 FROM [CarImages]
    WHERE [CarModelId] = @ModelId
      AND [Url] = N'/storage/images/poc-coupe-fallback.svg'
) AND NOT EXISTS (
    SELECT 1 FROM [CarImages]
    WHERE [CarModelId] = @ModelId
      AND [Url] = @HeroUrl
)
BEGIN
    UPDATE TOP (1) [CarImages]
    SET [CarVariantId] = NULL,
        [Url] = @HeroUrl,
        [AltText] = N'Lamborghini Temerario – góc trước 3/4 màu xanh Blu Marinus nổi bật đường nét thân xe cắt xẻ khí động học và mâm đúc đa chấu đen',
        [ImageType] = N'Hero',
        [DisplayOrder] = 1,
        [IsPrimary] = 1
    WHERE [CarModelId] = @ModelId
      AND [Url] = N'/storage/images/poc-coupe-fallback.svg';
END

DELETE FROM [CarImages]
WHERE [CarModelId] = @ModelId
  AND [Url] = N'/storage/images/poc-coupe-fallback.svg';

MERGE [CarImages] AS target
USING @Gallery AS src
   ON target.[CarModelId] = @ModelId AND target.[Url] = src.[Url]
WHEN MATCHED THEN
    UPDATE SET
        target.[CarVariantId] = NULL,
        target.[AltText] = src.[AltText],
        target.[ImageType] = src.[ImageType],
        target.[DisplayOrder] = src.[DisplayOrder],
        target.[IsPrimary] = src.[IsPrimary]
WHEN NOT MATCHED THEN
    INSERT ([Id], [CarModelId], [CarVariantId], [Url], [AltText], [ImageType], [DisplayOrder], [IsPrimary])
    VALUES (NEWID(), @ModelId, NULL, src.[Url], src.[AltText], src.[ImageType], src.[DisplayOrder], src.[IsPrimary]);

DELETE FROM [CarImages]
WHERE [CarModelId] = @ModelId
  AND [Url] NOT IN (SELECT [Url] FROM @Gallery);

-- 2. Upsert active Car3DAssets, MaterialMappings & CameraPresets for all active variants
DECLARE @Seq INT = 1;
DECLARE @VariantId UNIQUEIDENTIFIER;
DECLARE @AssetId UNIQUEIDENTIFIER;

WHILE @Seq <= @VariantCount
BEGIN
    SELECT @VariantId = [VariantId]
    FROM @Variants
    WHERE [Seq] = @Seq;

    SET @AssetId = NULL;
    SELECT TOP (1) @AssetId = [Id]
    FROM [Car3DAssets]
    WHERE [CarVariantId] = @VariantId AND [IsDeleted] = 0
    ORDER BY [IsActive] DESC, [Version] DESC;

    IF @AssetId IS NULL
    BEGIN
        SET @AssetId = NEWID();
        INSERT INTO [Car3DAssets] (
            [Id], [CarVariantId], [Version], [AssetName], [GlbPath],
            [FileSizeBytes], [Sha256Checksum], [CompressionType], [FallbackImageUrl],
            [ScaleFactor], [OffsetX], [OffsetY], [OffsetZ], [RotationY],
            [SupportsDoorAnimation], [SupportsHoodAnimation], [SupportsTrunkAnimation],
            [IsPlaceholder], [IsActive], [CreatedAt], [IsDeleted]
        )
        VALUES (
            @AssetId, @VariantId, 1, N'Lamborghini Temerario – 3D Studio (USDZ)', @ModelPath,
            @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
            1, 0, 0, 0, 0,
            1, 0, 0,
            0, 1, SYSUTCDATETIME(), 0
        );
    END
    ELSE
    BEGIN
        UPDATE [Car3DAssets]
        SET [AssetName] = N'Lamborghini Temerario – 3D Studio (USDZ)',
            [GlbPath] = @ModelPath,
            [FileSizeBytes] = @ModelBytes,
            [Sha256Checksum] = @ModelSha256,
            [CompressionType] = N'USDZ',
            [FallbackImageUrl] = @HeroUrl,
            [ScaleFactor] = 1,
            [OffsetX] = 0,
            [OffsetY] = 0,
            [OffsetZ] = 0,
            [RotationY] = 0,
            [SupportsDoorAnimation] = 1,
            [SupportsHoodAnimation] = 0,
            [SupportsTrunkAnimation] = 0,
            [IsPlaceholder] = 0,
            [IsActive] = 1
        WHERE [Id] = @AssetId;
    END

    DELETE FROM [MaterialMappings] WHERE [Car3DAssetId] = @AssetId;

    INSERT INTO [MaterialMappings]
        ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
    VALUES
        (NEWID(), @AssetId, N'BodyPaint',    N'^body_Paint_Geo_lodA_Lamborghini_LB634_2024Paint_Material_0$', 1, N'#2FF100', N'Metallic', 0.20, 0.45, 1.00),
        (NEWID(), @AssetId, N'BrakeCaliper', N'Lamborghini_LB634_2024_CallipersCalliperA_Zone_Material_0$',     1, N'#D71920', N'Glossy',   0.28, 0.28, 0.85),
        (NEWID(), @AssetId, N'Taillight',    N'^Window_Geo_lodA_RED_GLASS_0$',                                  1, N'#FF2400', N'Glossy',   0.10, 0.05, 0.90);

    DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId;

    INSERT INTO [CameraPresets]
        ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
    VALUES
        (NEWID(), @AssetId, N'CINEMATIC', N'Điện ảnh',    4.20, 1.44,  4.40, 0.00, 0.46, 0.00, 36.0, N'EXTERIOR', 1),
        (NEWID(), @AssetId, N'FRONT',     N'Phía trước',  0.00, 1.12,  5.15, 0.00, 0.42, 0.00, 38.0, NULL,        2),
        (NEWID(), @AssetId, N'REAR',      N'Phía sau',    0.00, 1.22, -5.15, 0.00, 0.46, 0.00, 38.0, NULL,        3),
        (NEWID(), @AssetId, N'WHEELS',    N'Mâm & Phanh', 2.55, 0.60,  1.95, 0.84, 0.33, 1.13, 34.0, N'WHEELS',   4),
        (NEWID(), @AssetId, N'INTERIOR',  N'Nội thất',    0.34, 1.04, -0.22, 0.00, 0.60, 0.48, 50.0, N'INTERIOR', 5);

    SET @Seq += 1;
END

COMMIT TRANSACTION;

-- Verification queries
SELECT [Id], [DisplayOrder], [ImageType], [IsPrimary], [Url], [AltText]
FROM [CarImages]
WHERE [CarModelId] = @ModelId
ORDER BY [DisplayOrder] ASC;

SELECT a.[Id], v.[Id] AS VariantId, v.[Name] AS VariantName, a.[AssetName], a.[GlbPath], a.[FileSizeBytes], a.[FallbackImageUrl], a.[IsPlaceholder], a.[SupportsDoorAnimation], a.[IsActive]
FROM [Car3DAssets] a
INNER JOIN [CarVariants] v ON v.[Id] = a.[CarVariantId]
WHERE v.[CarModelId] = @ModelId AND a.[IsDeleted] = 0
ORDER BY v.[IsDefaultVariant] DESC, v.[BasePrice] DESC;

SELECT v.[Name] AS VariantName, m.[SemanticRole], m.[TargetMaterialPattern], m.[UseRegex], m.[DefaultHexColor]
FROM [MaterialMappings] m
INNER JOIN [Car3DAssets] a ON a.[Id] = m.[Car3DAssetId]
INNER JOIN [CarVariants] v ON v.[Id] = a.[CarVariantId]
WHERE v.[CarModelId] = @ModelId AND a.[IsDeleted] = 0
ORDER BY v.[IsDefaultVariant] DESC, m.[SemanticRole];

SELECT v.[Name] AS VariantName, c.[PresetCode], c.[Label], c.[PosX], c.[PosY], c.[PosZ], c.[Fov], c.[DisplayOrder]
FROM [CameraPresets] c
INNER JOIN [Car3DAssets] a ON a.[Id] = c.[Car3DAssetId]
INNER JOIN [CarVariants] v ON v.[Id] = a.[CarVariantId]
WHERE v.[CarModelId] = @ModelId AND a.[IsDeleted] = 0
ORDER BY v.[IsDefaultVariant] DESC, c.[DisplayOrder];
