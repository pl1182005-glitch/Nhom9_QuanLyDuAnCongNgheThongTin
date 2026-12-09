-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Toyota Land Cruiser 300 Media Gallery & 3D USDZ Asset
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
WHERE [Slug] = N'toyota-land-cruiser-300' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel toyota-land-cruiser-300 not found in auto360_catalog_db.', 16, 1);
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
    RAISERROR(N'No active CarVariant found for toyota-land-cruiser-300.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/toyota/land-cruiser-300/front-three-quarter-pearl-forest.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/toyota-land-cruiser-300.usdz';
DECLARE @ModelBytes BIGINT = 11270423;
DECLARE @ModelSha256 NVARCHAR(128) = N'8de4e1646ac2fb5279e4cc95626c3efbfbabb2314ddcd16f72cd4c3c6f42b792';

-- 1. Update CarImages idempotently (Hero -> Exterior -> Interior)
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/toyota/land-cruiser-300/front-three-quarter-pearl-forest.webp', N'Toyota Land Cruiser 300 VX-R Hybrid – góc 3/4 đầu xe màu Trắng Ngọc Trai giữa rừng thông với lưới tản nhiệt nan ngang mạ crôm'),
(2, N'Exterior', 0, N'/storage/images/toyota/land-cruiser-300/side-profile-pearl.webp',               N'Toyota Land Cruiser 300 VX-R Hybrid – góc ngang toàn thân bề thế, bệ bước chân liền mạch và bộ mâm hợp kim đa chấu sáng bóng'),
(3, N'Exterior', 0, N'/storage/images/toyota/land-cruiser-300/front-grille-headlights.webp',          N'Toyota Land Cruiser 300 VX-R Hybrid – góc chính diện cụm đèn pha LED 3 bóng thích ứng và mặt ca-lăng chữ nhật đặc trưng'),
(4, N'Exterior', 0, N'/storage/images/toyota/land-cruiser-300/rear-three-quarter-pearl.webp',         N'Toyota Land Cruiser 300 VX-R Hybrid – góc 3/4 đuôi xe vuông vức với cụm đèn hậu LED bản lớn và dòng chữ LAND CRUISER mạ crôm'),
(5, N'Interior', 0, N'/storage/images/toyota/land-cruiser-300/interior-leather-sunroof.webp',         N'Toyota Land Cruiser 300 VX-R Hybrid – khoang nội thất ghế da đục lỗ thông gió cao cấp cùng cửa sổ trời chỉnh điện');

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
        [AltText] = N'Toyota Land Cruiser 300 VX-R Hybrid – góc 3/4 đầu xe màu Trắng Ngọc Trai giữa rừng thông với lưới tản nhiệt nan ngang mạ crôm',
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
            @AssetId, @VariantId, 1, N'Toyota Land Cruiser 300 VX-R Hybrid – 3D Studio (USDZ)', @ModelPath,
            @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
            1, 0, 0, 0, 0,
            1, 0, 0,
            0, 1, SYSUTCDATETIME(), 0
        );
    END
    ELSE
    BEGIN
        UPDATE [Car3DAssets]
        SET [AssetName] = N'Toyota Land Cruiser 300 VX-R Hybrid – 3D Studio (USDZ)',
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

    -- BrakeCaliper strictly targets the 8 caliper meshes (excludes the 4 brake rotors polySurface15/17/18/19).
    -- SeatLeather strictly targets the 4 seat meshes (excludes steering wheel, headliner & carpet).
    INSERT INTO [MaterialMappings]
        ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
    VALUES
        (NEWID(), @AssetId, N'BodyPaint',    N'T_MI_1350010001_044_0$',                                                    1, N'#F1EFE8', N'Pearl',    0.16, 0.28, 1.00),
        (NEWID(), @AssetId, N'BrakeCaliper', N'^T_polySurface(?:9|10|11|12|13|14|16|20)_T_MI_Change_Brake_002_0$',         1, N'#8C9096', N'Glossy',   0.26, 0.30, 0.85),
        (NEWID(), @AssetId, N'WheelRim',     N'MI_ChangeA_Rim_002_0$',                                                     1, N'#B8BDC4', N'Metallic', 0.22, 0.88, 0.45),
        (NEWID(), @AssetId, N'SeatLeather',  N'^T_SM_Body_101_SM_Body_101_MI_Cabin_A_(?:013|015|016|019)_T_MI_Cabin_Leather_A_008_0$', 1, N'#2B2826', N'Matte', 0.74, 0.04, 0.00),
        (NEWID(), @AssetId, N'Headlight',    N'T_SM_Light_F_101_.*_T_MI_Light_011_0$',                                     1, N'#FFFFFF', N'Glossy',   0.08, 0.05, 0.95),
        (NEWID(), @AssetId, N'Taillight',    N'(?:T_SM_Light_B_101|T_SK_Trunk_101).*_phong1_0$',                           1, N'#FF2400', N'Glossy',   0.10, 0.05, 0.90);

    DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId;

    INSERT INTO [CameraPresets]
        ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
    VALUES
        (NEWID(), @AssetId, N'CINEMATIC', N'Điện ảnh',    4.55, 1.78,  4.75,  0.00, 0.72,  0.00, 36.0, N'EXTERIOR', 1),
        (NEWID(), @AssetId, N'FRONT',     N'Phía trước',  0.00, 1.38,  5.45,  0.00, 0.68,  0.00, 38.0, NULL,        2),
        (NEWID(), @AssetId, N'REAR',      N'Phía sau',    0.00, 1.42, -5.45,  0.00, 0.72,  0.00, 38.0, NULL,        3),
        (NEWID(), @AssetId, N'WHEELS',    N'Mâm & Phanh', 2.56, 0.68,  2.18,  0.76, 0.38,  1.41, 33.0, N'WHEELS',   4),
        (NEWID(), @AssetId, N'INTERIOR',  N'Nội thất',    0.50, 1.42, -0.35, -0.06, 1.06,  0.62, 52.0, N'INTERIOR', 5);

    SET @Seq += 1;
END

COMMIT TRANSACTION;

SELECT [Id], [DisplayOrder], [ImageType], [IsPrimary], [Url]
FROM [CarImages]
WHERE [CarModelId] = @ModelId
ORDER BY [DisplayOrder] ASC;

SELECT a.[Id], a.[CarVariantId], a.[AssetName], a.[GlbPath], a.[FileSizeBytes], a.[SupportsDoorAnimation], a.[IsActive]
FROM [Car3DAssets] a
JOIN @Variants v ON v.[VariantId] = a.[CarVariantId]
WHERE a.[IsDeleted] = 0;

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
