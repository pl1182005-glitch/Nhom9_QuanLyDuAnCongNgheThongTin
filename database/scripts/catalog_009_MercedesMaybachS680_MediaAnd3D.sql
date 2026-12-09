-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Mercedes-Benz S-Class Maybach S 680 Media Gallery & 3D USDZ Asset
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
WHERE [Slug] = N'mercedes-maybach-s680' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel mercedes-maybach-s680 not found in auto360_catalog_db.', 16, 1);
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
    RAISERROR(N'No active CarVariant found for mercedes-maybach-s680.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/mercedes-benz/maybach-s680/exterior-chrome.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/mercedes-maybach-s680.usdz';
DECLARE @ModelBytes BIGINT = 9717196;
DECLARE @ModelSha256 NVARCHAR(128) = N'3c20368105eaab3eead52bdf9f5daa0d9de10260c8c4e9cfa46c6d037c2783f2';

-- 1. Update CarImages idempotently (3 Exterior -> 3 Interior)
--    Preserve existing primary row ID when replacing placeholder SVG.
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/mercedes-benz/maybach-s680/exterior-chrome.webp',          N'Mercedes-Benz S-Class Maybach – ngoại thất góc trước 3/4 với lưới tản nhiệt và viền crôm'),
(2, N'Exterior', 0, N'/storage/images/mercedes-benz/maybach-s680/side-profile-red.webp',         N'Mercedes-Benz S-Class Maybach – dáng sedan trục cơ sở dài nhìn ngang'),
(3, N'Exterior', 0, N'/storage/images/mercedes-benz/maybach-s680/wheels-maybach.webp',           N'Mercedes-Benz S-Class Maybach – bộ mâm đa chấu Maybach kích thước lớn'),
(4, N'Interior', 0, N'/storage/images/mercedes-benz/maybach-s680/interior-executive-seats.webp', N'Mercedes-Benz S-Class Maybach – hàng ghế thương gia bọc da Nappa tựa chân'),
(5, N'Interior', 0, N'/storage/images/mercedes-benz/maybach-s680/interior-front-seats.webp',     N'Mercedes-Benz S-Class Maybach – khoang ghế trước bọc da Nappa chần quả trám'),
(6, N'Interior', 0, N'/storage/images/mercedes-benz/maybach-s680/interior-cockpit.webp',         N'Mercedes-Benz S-Class Maybach – vô lăng Maybach và màn hình trung tâm MBUX');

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
        [AltText] = N'Mercedes-Benz S-Class Maybach – ngoại thất góc trước 3/4 với lưới tản nhiệt và viền crôm',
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

-- 2. Upsert active Car3DAssets row for default Maybach variant (idempotent, preserves existing Id)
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
        @AssetId, @VariantId, 1, N'Mercedes-Benz S-Class Maybach S 680 4MATIC – 3D Studio (USDZ)', @ModelPath,
        @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
        1, 0, 0, 0, 0,
        1, 0, 0,
        0, 1, SYSUTCDATETIME(), 0
    );
END
ELSE
BEGIN
    UPDATE [Car3DAssets]
    SET [AssetName] = N'Mercedes-Benz S-Class Maybach S 680 4MATIC – 3D Studio (USDZ)',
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

-- 3. Replace MaterialMappings cleanly for @AssetId (idempotent)
DELETE FROM [MaterialMappings] WHERE [Car3DAssetId] = @AssetId;

INSERT INTO [MaterialMappings]
    ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
VALUES
    (NEWID(), @AssetId, N'BodyPaint',    N'^M_M_CarPaint(?:Normal)?_Max_M_phong[46]SG1_0$',          1, N'#8E1322', N'Metallic', 0.28, 0.40, 0.98),
    (NEWID(), @AssetId, N'WheelRim',     N'^M_(?:M_)?Rim_Main_Max\d?_M_phong22SG1_0$',               1, N'#D8DCE2', N'Metallic', 0.22, 0.82, 0.40),
    (NEWID(), @AssetId, N'BrakeCaliper', N'^desirefx_me_02[67]_Material__2125663093_0$',             1, N'#C4C8CE', N'Glossy',   0.28, 0.35, 0.80),
    (NEWID(), @AssetId, N'Taillight',    N'^M_M_LGlass_(?:InnerRed_Low|OuterRed_Max)_M_phong3SG1_0$', 1, NULL,       NULL,        NULL, NULL, NULL);

-- 4. Replace CameraPresets cleanly for @AssetId (idempotent, 5 presets)
DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId;

INSERT INTO [CameraPresets]
    ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
VALUES
    (NEWID(), @AssetId, N'CINEMATIC', N'Điện ảnh',    4.40, 1.65,  4.55, 0.00, 0.58, 0.00, 36.0, N'EXTERIOR', 1),
    (NEWID(), @AssetId, N'FRONT',     N'Phía trước',  0.00, 1.35,  5.50, 0.00, 0.55, 0.00, 38.0, NULL,        2),
    (NEWID(), @AssetId, N'REAR',      N'Phía sau',    0.00, 1.45, -5.50, 0.00, 0.55, 0.00, 38.0, NULL,        3),
    (NEWID(), @AssetId, N'WHEELS',    N'Mâm & Phanh', 2.75, 0.72,  2.25, 0.85, 0.36, 1.40, 34.0, N'WHEELS',   4),
    (NEWID(), @AssetId, N'INTERIOR',  N'Nội thất',    0.35, 1.25, -0.35, 0.00, 0.76, 0.65, 50.0, N'INTERIOR', 5);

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
