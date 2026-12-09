-- =============================================================================
-- AUTO360 Catalog DB — Idempotent BMW M4 Competition Media Gallery & 3D USDZ Asset
-- Database: auto360_catalog_db
-- Safe to re-run multiple times: preserves existing CarModel / CarVariant / Car3DAsset IDs
-- and never inserts duplicate CarImages or MaterialMappings rows.
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @ModelId UNIQUEIDENTIFIER;
SELECT @ModelId = [Id]
FROM [CarModels]
WHERE [Slug] = N'bmw-m4-competition' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel bmw-m4-competition not found in auto360_catalog_db.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/bmw/m4-competition/front-three-quarter.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/bmw-m4-competition.usdz';
DECLARE @ModelBytes BIGINT = 5279540;
DECLARE @ModelSha256 NVARCHAR(128) = N'57131d4ac4a459a524150d97eb6a1e9767466797091fc69bc7aaf555e4c0c728';

-- 1. Update CarImages idempotently (Exterior Hero -> Exterior Details -> Interior)
--    Preserve existing primary row ID when replacing placeholder SVG.
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/bmw/m4-competition/front-three-quarter.webp',       N'BMW M4 Competition – ngoại thất góc trước 3/4'),
(2, N'Exterior', 0, N'/storage/images/bmw/m4-competition/matrix-led-headlights.webp',     N'BMW M4 Competition – cụm đèn Adaptive Matrix LED và lưới tản nhiệt M'),
(3, N'Exterior', 0, N'/storage/images/bmw/m4-competition/carbon-roof.webp',               N'BMW M4 Competition – mui sợi carbon M CFRP'),
(4, N'Exterior', 0, N'/storage/images/bmw/m4-competition/wheels-red-brakes.webp',         N'BMW M4 Competition – mâm hợp kim rèn M và cùm phanh thể thao đỏ'),
(5, N'Interior', 0, N'/storage/images/bmw/m4-competition/interior-steering-cockpit.webp', N'BMW M4 Competition – vô lăng da M, phím M1/M2 và khoang lái');

-- Upgrade existing placeholder primary row in-place to preserve its Id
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
        [AltText] = N'BMW M4 Competition – ngoại thất góc trước 3/4',
        [ImageType] = N'Hero',
        [DisplayOrder] = 1,
        [IsPrimary] = 1
    WHERE [CarModelId] = @ModelId
      AND [Url] = N'/storage/images/poc-coupe-fallback.svg';
END

-- Remove any remaining placeholder SVG rows for this model
DELETE FROM [CarImages]
WHERE [CarModelId] = @ModelId
  AND [Url] = N'/storage/images/poc-coupe-fallback.svg';

-- Upsert all 5 gallery entries cleanly by (CarModelId, Url)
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

-- Remove stale gallery rows outside our verified set (idempotent cleanup)
DELETE FROM [CarImages]
WHERE [CarModelId] = @ModelId
  AND [Url] NOT IN (SELECT [Url] FROM @Gallery);

-- 2. Upgrade existing Car3DAssets for all active variants of BMW M4 Competition (preserving Asset IDs)
DECLARE @BmwAssets TABLE (
    AssetId UNIQUEIDENTIFIER NOT NULL,
    VariantName NVARCHAR(150) NOT NULL
);

INSERT INTO @BmwAssets (AssetId, VariantName)
SELECT a.[Id], v.[Name]
FROM [Car3DAssets] a
INNER JOIN [CarVariants] v ON v.[Id] = a.[CarVariantId]
WHERE v.[CarModelId] = @ModelId
  AND v.[IsDeleted] = 0
  AND a.[IsDeleted] = 0
  AND a.[IsActive] = 1;

UPDATE a
SET a.[AssetName] = CASE
        WHEN b.VariantName = N'M xDrive' THEN N'BMW M4 Competition M xDrive – 3D Studio (USDZ)'
        ELSE N'BMW M4 Competition ' + b.VariantName + N' – 3D Studio (USDZ)'
    END,
    a.[GlbPath] = @ModelPath,
    a.[FileSizeBytes] = @ModelBytes,
    a.[Sha256Checksum] = @ModelSha256,
    a.[CompressionType] = N'USDZ',
    a.[FallbackImageUrl] = @HeroUrl,
    a.[SupportsDoorAnimation] = 1,
    a.[SupportsHoodAnimation] = 0,
    a.[SupportsTrunkAnimation] = 0,
    a.[IsPlaceholder] = 0,
    a.[IsActive] = 1
FROM [Car3DAssets] a
INNER JOIN @BmwAssets b ON b.AssetId = a.[Id];

-- 3. Replace MaterialMappings for the upgraded BMW USDZ assets cleanly (idempotent)
--    Matches verified Sketchfab USDZ ancestor prims:
--      - BodyPaint:    m4_car_(?:body1|bodykit1|hood1)_0 (body, hood, bodykit, door skins; excludes glass/grille/plast/spoiler/interior)
--      - BrakeCaliper: red_caliper_0 (all 4 brake calipers; excludes discs & pads)
--      - WheelRim:     rim_Rim_072_Garage1_0 (all 4 alloy rims; excludes tires)
--      - Headlight:    m4_car_emissive1_0 (DRL headlights & taillights emissive cluster)
DELETE mm
FROM [MaterialMappings] mm
INNER JOIN @BmwAssets b ON b.AssetId = mm.[Car3DAssetId];

INSERT INTO [MaterialMappings]
    ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
SELECT NEWID(), b.AssetId, r.SemanticRole, r.Pattern, 1, r.DefaultHex, r.FinishType, r.Roughness, r.Metalness, r.Clearcoat
FROM @BmwAssets b
CROSS JOIN (
    VALUES
        (N'BodyPaint',    N'm4_car_(?:body1|bodykit1|hood1)_0', N'#15428B', N'Metallic', 0.28, 0.38, 0.98),
        (N'BrakeCaliper', N'red_caliper_0',                     N'#D71920', N'Glossy',   0.28, 0.28, 0.85),
        (N'WheelRim',     N'rim_Rim_072_Garage1_0',             N'#C2C6CD', N'Metallic', 0.25, 0.82, 0.35),
        (N'Headlight',    N'm4_car_emissive1_0',                NULL,       NULL,        NULL, NULL, NULL)
) AS r(SemanticRole, Pattern, DefaultHex, FinishType, Roughness, Metalness, Clearcoat);

-- 4. Clear stale poc-coupe Rear_Wing mesh mapping (BMW model keeps its authentic trunk lip spoiler visible)
DELETE ms
FROM [MeshMappings] ms
INNER JOIN @BmwAssets b ON b.AssetId = ms.[Car3DAssetId]
WHERE ms.[TargetMeshPattern] = N'Rear_Wing';

-- 5. Keep CameraPresets tuned for 4.5m normalized BMW M4 Coupe facing +Z
UPDATE cp
SET cp.[PosX] = 4.35, cp.[PosY] = 1.65, cp.[PosZ] = 4.45, cp.[TargetX] = 0, cp.[TargetY] = 0.58, cp.[TargetZ] = 0, cp.[Fov] = 36
FROM [CameraPresets] cp
INNER JOIN @BmwAssets b ON b.AssetId = cp.[Car3DAssetId]
WHERE cp.[PresetCode] = N'CINEMATIC';

COMMIT TRANSACTION;

-- Verification query
SELECT [DisplayOrder], [ImageType], [IsPrimary], [Url], [AltText]
FROM [CarImages]
WHERE [CarModelId] = @ModelId
ORDER BY [DisplayOrder] ASC;

SELECT a.[Id], v.[Name] AS VariantName, a.[AssetName], a.[GlbPath], a.[FileSizeBytes], a.[FallbackImageUrl], a.[IsPlaceholder], a.[SupportsDoorAnimation]
FROM [Car3DAssets] a
INNER JOIN [CarVariants] v ON v.[Id] = a.[CarVariantId]
WHERE v.[CarModelId] = @ModelId AND a.[IsDeleted] = 0;

SELECT mm.[Car3DAssetId], mm.[SemanticRole], mm.[TargetMaterialPattern], mm.[UseRegex], mm.[DefaultHexColor]
FROM [MaterialMappings] mm
INNER JOIN @BmwAssets b ON b.AssetId = mm.[Car3DAssetId]
ORDER BY mm.[Car3DAssetId], mm.[SemanticRole];
