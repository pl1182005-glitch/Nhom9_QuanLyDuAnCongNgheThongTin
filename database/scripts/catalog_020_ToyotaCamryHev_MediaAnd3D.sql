-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Toyota Camry HEV Media Gallery & 3D USDZ Asset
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
WHERE [Slug] = N'toyota-camry-hev' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel toyota-camry-hev not found in auto360_catalog_db.', 16, 1);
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
    RAISERROR(N'No active CarVariant found for toyota-camry-hev.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/toyota/camry/front-three-quarter-silver.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/toyota-camry-hev.usdz';
DECLARE @ModelBytes BIGINT = 30721306;
DECLARE @ModelSha256 NVARCHAR(128) = N'cbf9014ca9eb2d4cc826c1fff2f4ea4e519a012574c206b00f90d05979be36a4';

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
(1, N'Hero',     1, N'/storage/images/toyota/camry/front-three-quarter-silver.webp',    N'Toyota Camry 2.5 HEV Top – góc 3/4 đầu xe màu bạc ánh kim với dải đèn định vị LED hammerhead'),
(2, N'Exterior', 0, N'/storage/images/toyota/camry/front-three-quarter-red-night.webp', N'Toyota Camry 2.5 HEV Top – phối màu Đỏ Supersonic cùng bộ mâm thể thao đen trong không gian phố đêm'),
(3, N'Exterior', 0, N'/storage/images/toyota/camry/rear-three-quarter-grey.webp',       N'Toyota Camry 2.5 HEV Top – góc 3/4 đuôi xe màu xám với cụm đèn hậu LED chữ C và ống xả kép'),
(4, N'Interior', 0, N'/storage/images/toyota/camry/interior-cockpit-red.webp',          N'Toyota Camry 2.5 HEV Top – khoang lái hiện đại với màn hình kép 12,3 inch và nội thất bọc da phối đỏ thể thao');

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
        [AltText] = N'Toyota Camry 2.5 HEV Top – góc 3/4 đầu xe màu bạc ánh kim với dải đèn định vị LED hammerhead',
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
            @AssetId, @VariantId, 1, N'Toyota Camry 2.5 HEV Top – 3D Studio (USDZ)', @ModelPath,
            @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
            1, 0, 0, 0, 0,
            1, 0, 0,
            0, 1, SYSUTCDATETIME(), 0
        );
    END
    ELSE
    BEGIN
        UPDATE [Car3DAssets]
        SET [AssetName] = N'Toyota Camry 2.5 HEV Top – 3D Studio (USDZ)',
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
        (NEWID(), @AssetId, N'BodyPaint',    N'_CarPaint_0$',                                                                                     1, N'#949EA2', N'Metallic', 0.20, 0.45, 1.00),
        (NEWID(), @AssetId, N'BrakeCaliper', N'_Caliper_0$',                                                                                      1, N'#737373', N'Glossy',   0.28, 0.28, 0.85),
        (NEWID(), @AssetId, N'WheelRim',     N'_Wheel_Alloy_0$',                                                                                  1, N'#373737', N'Metallic', 0.24, 0.85, 0.40),
        (NEWID(), @AssetId, N'SeatLeather',  N'(?:_Seat_Letaher_Color_0|_Seat_Dots_0|_ZIP_Decal_0|_Int_Leather_Color_0|_Dash_Leather_Color_0)$', 1, N'#A66821', N'Matte',    0.74, 0.04, 0.00),
        (NEWID(), @AssetId, N'Headlight',    N'CAMRY_EX_HEADLIGHT_MESH_Decal_Light_0$',                                                           1, N'#FFFFFF', N'Glossy',   0.08, 0.05, 0.95),
        (NEWID(), @AssetId, N'Taillight',    N'CAMRY_EX_TAILLIGHT_MESH_Red_glass_0$',                                                             1, N'#FF2400', N'Glossy',   0.10, 0.05, 0.90);

    DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId;

    INSERT INTO [CameraPresets]
        ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
    VALUES
        (NEWID(), @AssetId, N'CINEMATIC', N'Điện ảnh',    4.25, 1.52,  4.45,  0.00, 0.54,  0.00, 36.0, N'EXTERIOR', 1),
        (NEWID(), @AssetId, N'FRONT',     N'Phía trước',  0.00, 1.18,  5.20,  0.00, 0.50,  0.00, 38.0, NULL,        2),
        (NEWID(), @AssetId, N'REAR',      N'Phía sau',    0.00, 1.24, -5.20,  0.00, 0.54,  0.00, 38.0, NULL,        3),
        (NEWID(), @AssetId, N'WHEELS',    N'Mâm & Phanh', 2.52, 0.58,  2.05,  0.81, 0.31,  1.33, 33.0, N'WHEELS',   4),
        (NEWID(), @AssetId, N'INTERIOR',  N'Nội thất',    0.48, 1.16, -0.35, -0.08, 0.80,  0.58, 52.0, N'INTERIOR', 5);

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
