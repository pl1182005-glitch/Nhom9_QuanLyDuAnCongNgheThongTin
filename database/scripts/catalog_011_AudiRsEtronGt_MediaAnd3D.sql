-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Audi RS e-tron GT Media Gallery & 3D USDZ Asset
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
WHERE [Slug] = N'audi-rs-etron-gt' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel audi-rs-etron-gt not found in auto360_catalog_db.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @VariantId UNIQUEIDENTIFIER;
SELECT TOP (1) @VariantId = [Id]
FROM [CarVariants]
WHERE [CarModelId] = @ModelId AND [IsDeleted] = 0
ORDER BY [IsDefaultVariant] DESC, [BasePrice] DESC;

IF @VariantId IS NULL
BEGIN
    RAISERROR(N'No active CarVariant found for audi-rs-etron-gt.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/audi/rs-etron-gt/front-profile.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/audi-rs-etron-gt.usdz';
DECLARE @ModelBytes BIGINT = 15411742;
DECLARE @ModelSha256 NVARCHAR(128) = N'673d6b506236b686ba48d3389bc41aa85fb6c07e245d7afa625e1ebd7416529f';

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
(1, N'Hero',     1, N'/storage/images/audi/rs-etron-gt/front-profile.webp',     N'Audi RS e-tron GT performance – ngoại thất góc trước 3/4 màu đỏ bên bờ biển với mâm thể thao và đèn LED Matrix'),
(2, N'Exterior', 0, N'/storage/images/audi/rs-etron-gt/rear-profile.webp',      N'Audi RS e-tron GT performance – ngoại thất góc sau 3/4 với dải đèn hậu OLED toàn chiều rộng và bộ khuếch tán carbon'),
(3, N'Interior', 0, N'/storage/images/audi/rs-etron-gt/interior-steering.webp', N'Audi RS e-tron GT performance – vô lăng Alcantara đáy phẳng tích hợp nút BOOST/RS và cụm đồng hồ Virtual Cockpit');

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
        [AltText] = N'Audi RS e-tron GT performance – ngoại thất góc trước 3/4 màu đỏ bên bờ biển với mâm thể thao và đèn LED Matrix',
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

-- 2. Upsert active Car3DAssets row for default Performance variant (idempotent, preserves existing Id)
DECLARE @AssetId UNIQUEIDENTIFIER;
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
        @AssetId, @VariantId, 1, N'Audi RS e-tron GT performance – 3D Studio (USDZ)', @ModelPath,
        @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
        1, 0, 0, 0, 0,
        1, 0, 0,
        0, 1, SYSUTCDATETIME(), 0
    );
END
ELSE
BEGIN
    UPDATE [Car3DAssets]
    SET [AssetName] = N'Audi RS e-tron GT performance – 3D Studio (USDZ)',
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

-- 3. Replace MaterialMappings cleanly for @AssetId using unique grandparent prim names Object_K_K (idempotent)
DELETE FROM [MaterialMappings] WHERE [Car3DAssetId] = @AssetId;

INSERT INTO [MaterialMappings]
    ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
VALUES
    (NEWID(), @AssetId, N'BodyPaint', N'^Object_(?:20_20|21_21|22_22|23_23|24_24)$', 1, N'#122C60', N'Metallic', 0.24, 0.56, 1.00),
    (NEWID(), @AssetId, N'WheelRim',  N'^Object_(?:42_42|45_45|46_46|47_47)$',        1, N'#2A2F38', N'Metallic', 0.28, 0.80, 0.35),
    (NEWID(), @AssetId, N'Headlight', N'^Object_18_18$',                               1, NULL,       NULL,        NULL, NULL, NULL),
    (NEWID(), @AssetId, N'Taillight', N'^Object_(?:68_68|69_69)$',                     1, NULL,       NULL,        NULL, NULL, NULL);

-- 4. Replace CameraPresets cleanly for @AssetId (idempotent, 5 presets)
DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId;

INSERT INTO [CameraPresets]
    ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
VALUES
    (NEWID(), @AssetId, N'CINEMATIC', N'Điện ảnh',    4.25, 1.48,  4.45, 0.00, 0.52, 0.00, 36.0, N'EXTERIOR', 1),
    (NEWID(), @AssetId, N'FRONT',     N'Phía trước',  0.00, 1.25,  5.30, 0.00, 0.50, 0.00, 38.0, NULL,        2),
    (NEWID(), @AssetId, N'REAR',      N'Phía sau',    0.00, 1.32, -5.30, 0.00, 0.50, 0.00, 38.0, NULL,        3),
    (NEWID(), @AssetId, N'WHEELS',    N'Mâm & Phanh', 2.65, 0.68,  2.15, 0.85, 0.34, 1.35, 34.0, N'WHEELS',   4),
    (NEWID(), @AssetId, N'INTERIOR',  N'Nội thất',    0.32, 1.12, -0.30, 0.00, 0.68, 0.65, 50.0, N'INTERIOR', 5);

COMMIT TRANSACTION;

-- Verification queries
SELECT [Id], [DisplayOrder], [ImageType], [IsPrimary], [Url], [AltText]
FROM [CarImages]
WHERE [CarModelId] = @ModelId
ORDER BY [DisplayOrder] ASC;

SELECT a.[Id], v.[Name] AS VariantName, a.[AssetName], a.[GlbPath], a.[FileSizeBytes], a.[FallbackImageUrl], a.[IsPlaceholder], a.[SupportsDoorAnimation], a.[IsActive]
FROM [Car3DAssets] a
INNER JOIN [CarVariants] v ON v.[Id] = a.[CarVariantId]
WHERE v.[CarModelId] = @ModelId AND a.[IsDeleted] = 0;

SELECT [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor]
FROM [MaterialMappings]
WHERE [Car3DAssetId] = @AssetId
ORDER BY [SemanticRole];

SELECT [PresetCode], [Label], [PosX], [PosY], [PosZ], [Fov], [DisplayOrder]
FROM [CameraPresets]
WHERE [Car3DAssetId] = @AssetId
ORDER BY [DisplayOrder];
