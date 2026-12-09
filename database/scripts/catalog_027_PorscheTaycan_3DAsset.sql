-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Porsche Taycan 3D USDZ Asset
-- Database: auto360_catalog_db
-- Safe to re-run multiple times: preserves existing CarModel / CarVariant /
-- CarImages (5 photos from catalog_004) / Car3DAsset IDs and never inserts
-- duplicate MaterialMappings or CameraPresets rows.
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @ModelId UNIQUEIDENTIFIER;
SELECT @ModelId = [Id]
FROM [CarModels]
WHERE [Slug] = N'porsche-taycan' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel porsche-taycan not found in auto360_catalog_db.', 16, 1);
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
    RAISERROR(N'No active CarVariant found for porsche-taycan.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/porsche/taycan/front-three-quarter.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/porsche-taycan.usdz';
DECLARE @ModelBytes BIGINT = 7961150;
DECLARE @ModelSha256 NVARCHAR(128) = N'9af074ace144ca08b9c6fc2f4ced917643b3edbfdad876fc6d0429eca0b23e66';

-- Upsert active Car3DAssets, MaterialMappings & CameraPresets for all active variants
-- Existing 5 CarImages rows (/storage/images/porsche/taycan/*.webp) are preserved untouched.
DECLARE @Seq INT = 1;
DECLARE @VariantId UNIQUEIDENTIFIER;
DECLARE @VariantName NVARCHAR(200);
DECLARE @AssetId UNIQUEIDENTIFIER;

WHILE @Seq <= @VariantCount
BEGIN
    SELECT @VariantId = [VariantId], @VariantName = [VariantName]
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
            @AssetId, @VariantId, 1, N'Porsche Taycan ' + @VariantName + N' – 3D Studio (USDZ)', @ModelPath,
            @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
            1, 0, 0, 0, 0,
            1, 0, 0,
            0, 1, SYSUTCDATETIME(), 0
        );
    END
    ELSE
    BEGIN
        UPDATE [Car3DAssets]
        SET [AssetName] = N'Porsche Taycan ' + @VariantName + N' – 3D Studio (USDZ)',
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

    -- BrakeCaliper strictly targets the 4 caliper bodies + 4 caliper faceplates (excludes PORSCHE lettering badges).
    -- WheelRim & SeatLeather are intentionally omitted because Wheel1A and InteriorA use combined multi-part atlases.
    INSERT INTO [MaterialMappings]
        ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
    VALUES
        (NEWID(), @AssetId, N'BodyPaint',    N'Paint_Material1_0$',                                                                       1, N'#36005B', N'Metallic', 0.14, 0.68, 1.00),
        (NEWID(), @AssetId, N'BrakeCaliper', N'(?:CallipersCalliperA_Zon_f59837d1_0|polySurface(?:5|101|197|269)_porsche_phong1_0)$',      1, N'#E8B500', N'Glossy',   0.24, 0.30, 0.85),
        (NEWID(), @AssetId, N'Taillight',    N'Window_Geo_lodA_.*_red_glass_0$',                                                          1, N'#FF2400', N'Glossy',   0.10, 0.05, 0.90);

    DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId;

    INSERT INTO [CameraPresets]
        ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
    VALUES
        (NEWID(), @AssetId, N'CINEMATIC', N'Điện ảnh',    4.25, 1.48,  4.45,  0.00, 0.56,  0.00, 36.0, N'EXTERIOR', 1),
        (NEWID(), @AssetId, N'FRONT',     N'Phía trước',  0.00, 1.18,  5.15,  0.00, 0.54,  0.00, 38.0, NULL,        2),
        (NEWID(), @AssetId, N'REAR',      N'Phía sau',    0.00, 1.22, -5.15,  0.00, 0.58,  0.00, 38.0, NULL,        3),
        (NEWID(), @AssetId, N'WHEELS',    N'Mâm & Phanh', 2.42, 0.58,  2.08,  0.77, 0.33,  1.34, 32.0, N'WHEELS',   4),
        (NEWID(), @AssetId, N'INTERIOR',  N'Nội thất',    0.48, 1.12, -0.45, -0.04, 0.78,  0.55, 52.0, N'INTERIOR', 5);

    SET @Seq += 1;
END

COMMIT TRANSACTION;

-- Verification queries
SELECT [Id], [DisplayOrder], [ImageType], [IsPrimary], [Url]
FROM [CarImages]
WHERE [CarModelId] = @ModelId
ORDER BY [DisplayOrder] ASC;

SELECT a.[Id], v.[VariantName], a.[AssetName], a.[GlbPath], a.[FileSizeBytes], a.[SupportsDoorAnimation], a.[IsPlaceholder], a.[IsActive]
FROM [Car3DAssets] a
JOIN @Variants v ON v.[VariantId] = a.[CarVariantId]
WHERE a.[IsDeleted] = 0
ORDER BY v.[Seq] ASC;

SELECT COUNT(*) AS MaterialMappingCount
FROM [MaterialMappings] mm
JOIN [Car3DAssets] a ON a.[Id] = mm.[Car3DAssetId]
JOIN @Variants v ON v.[VariantId] = a.[CarVariantId]
WHERE a.[IsDeleted] = 0;

SELECT COUNT(*) AS CameraPresetCount
FROM [CameraPresets] cp
JOIN [Car3DAssets] a ON a.[Id] = cp.[Car3DAssetId]
JOIN @Variants v ON v.[VariantId] = a.[CarVariantId]
WHERE a.[IsDeleted] = 0;
