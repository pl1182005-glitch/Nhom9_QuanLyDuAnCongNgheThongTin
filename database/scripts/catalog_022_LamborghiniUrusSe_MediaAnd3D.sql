-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Lamborghini Urus SE Media Gallery & 3D USDZ Asset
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
WHERE [Slug] = N'lamborghini-urus-se' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel lamborghini-urus-se not found in auto360_catalog_db.', 16, 1);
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
    RAISERROR(N'No active CarVariant found for lamborghini-urus-se.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/lamborghini/urus-se/front-three-quarter-arancio-dust.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/lamborghini-urus-se.usdz';
DECLARE @ModelBytes BIGINT = 7381448;
DECLARE @ModelSha256 NVARCHAR(128) = N'50caa1fa64c9fbdfe89a9814066008026c1af960a1c47c9ed7c83ad788062686';

-- 1. Update CarImages idempotently (Hero -> Exterior -> Interior)
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/lamborghini/urus-se/front-three-quarter-arancio-dust.webp', N'Lamborghini Urus SE PHEV – góc 3/4 đầu xe màu Cam Arancio Egon bứt tốc trên cung đường đất cùng dải đèn LED ma trận mới'),
(2, N'Exterior', 0, N'/storage/images/lamborghini/urus-se/side-profile-coast-sunset.webp',          N'Lamborghini Urus SE PHEV – góc ngang thân xe bên bờ biển hoàng hôn tôn dáng Super SUV lai điện và bộ mâm đa chấu 23 inch'),
(3, N'Exterior', 0, N'/storage/images/lamborghini/urus-se/trio-lineup-hilltop.webp',              N'Lamborghini Urus SE PHEV – bộ ba phối màu Cam Arancio, Xanh Blu và Vàng Giallo nổi bật trên đỉnh đồi'),
(4, N'Exterior', 0, N'/storage/images/lamborghini/urus-se/front-giallo-splash.webp',              N'Lamborghini Urus SE PHEV – phiên bản màu Vàng Giallo vượt địa hình lầy lội với hệ dẫn động AWD 800 mã lực'),
(5, N'Interior', 0, N'/storage/images/lamborghini/urus-se/interior-cockpit-orange.webp',          N'Lamborghini Urus SE PHEV – khoang lái bọc Alcantara phối da cam thể thao, màn hình trung tâm 12,3 inch và cụm khởi động Tamburo đỏ');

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
        [AltText] = N'Lamborghini Urus SE PHEV – góc 3/4 đầu xe màu Cam Arancio Egon bứt tốc trên cung đường đất cùng dải đèn LED ma trận mới',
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
            @AssetId, @VariantId, 1, N'Lamborghini Urus SE PHEV – 3D Studio (USDZ)', @ModelPath,
            @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
            1, 0, 0, 0, 0,
            1, 0, 0,
            0, 1, SYSUTCDATETIME(), 0
        );
    END
    ELSE
    BEGIN
        UPDATE [Car3DAssets]
        SET [AssetName] = N'Lamborghini Urus SE PHEV – 3D Studio (USDZ)',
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

    -- WheelRim intentionally omitted: Wheel1A_3D_3DWh_3aa3b78_0 combines tire rubber, alloy rim & brake rotor on one atlas.
    INSERT INTO [MaterialMappings]
        ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
    VALUES
        (NEWID(), @AssetId, N'BodyPaint',    N'Paint_Material1_0$',           1, N'#FF6600', N'Metallic', 0.16, 0.48, 1.00),
        (NEWID(), @AssetId, N'BrakeCaliper', N'CallipersCallip_0fc65a1_0$',   1, N'#E8561A', N'Glossy',   0.26, 0.30, 0.85),
        (NEWID(), @AssetId, N'SeatLeather',  N'InteriorTillingC_4e0ecd8_0$',  1, N'#2C2C2C', N'Matte',    0.74, 0.04, 0.00),
        (NEWID(), @AssetId, N'Taillight',    N'Window_Geo_lodA_.*Red_Glass_0$', 1, N'#FF2400', N'Glossy', 0.10, 0.05, 0.90);

    DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId;

    INSERT INTO [CameraPresets]
        ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
    VALUES
        (NEWID(), @AssetId, N'CINEMATIC', N'Điện ảnh',    4.35, 1.60,  4.55,  0.00, 0.60,  0.00, 36.0, N'EXTERIOR', 1),
        (NEWID(), @AssetId, N'FRONT',     N'Phía trước',  0.00, 1.24,  5.25,  0.00, 0.56,  0.00, 38.0, NULL,        2),
        (NEWID(), @AssetId, N'REAR',      N'Phía sau',    0.00, 1.30, -5.25,  0.00, 0.60,  0.00, 38.0, NULL,        3),
        (NEWID(), @AssetId, N'WHEELS',    N'Mâm & Phanh', 2.46, 0.64,  2.06,  0.74, 0.35,  1.32, 33.0, N'WHEELS',   4),
        (NEWID(), @AssetId, N'INTERIOR',  N'Nội thất',    0.48, 1.24, -0.35, -0.06, 0.90,  0.55, 52.0, N'INTERIOR', 5);

    SET @Seq += 1;
END

COMMIT TRANSACTION;

-- Verification queries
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
