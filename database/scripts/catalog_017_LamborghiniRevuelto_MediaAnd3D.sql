-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Lamborghini Revuelto Media Gallery & 3D USDZ Asset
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
WHERE [Slug] = N'lamborghini-revuelto' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel lamborghini-revuelto not found in auto360_catalog_db.', 16, 1);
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
    RAISERROR(N'No active CarVariant found for lamborghini-revuelto.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/lamborghini/revuelto/track-dusk-grigio.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/lamborghini-revuelto.usdz';
DECLARE @ModelBytes BIGINT = 17734702;
DECLARE @ModelSha256 NVARCHAR(128) = N'87b5b5b5f143c2b68c58f5d356e3622e2e8af5b83d6c7f2e491579304f688cdd';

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
(1, N'Hero',     1, N'/storage/images/lamborghini/revuelto/track-dusk-grigio.webp',        N'Lamborghini Revuelto – góc sau 3/4 trên đường đua lúc chạng vạng với dải đèn hậu chữ Y và cụm ống xả lục giác kép phát sáng'),
(2, N'Exterior', 0, N'/storage/images/lamborghini/revuelto/track-apex-arancio.webp',       N'Lamborghini Revuelto – ngoại thất màu cam Arancio Apodis ôm cua đỉnh apex trên đường đua với cánh khuếch tán sợi carbon'),
(3, N'Exterior', 0, N'/storage/images/lamborghini/revuelto/alpine-snow-front.webp',        N'Lamborghini Revuelto – góc trước 3/4 trên tuyết trắng vùng núi Alpine với dải đèn định vị chữ Y sắc nét'),
(4, N'Exterior', 0, N'/storage/images/lamborghini/revuelto/track-top-giallo.webp',         N'Lamborghini Revuelto – góc nhìn từ trên cao khoe thiết kế khí động học màu vàng Giallo Inti và khoang động cơ V12 lộ thiên'),
(5, N'Interior', 0, N'/storage/images/lamborghini/revuelto/interior-cockpit-wide.webp',    N'Lamborghini Revuelto – toàn cảnh khoang lái Alcantara đen phối cam với ba màn hình kỹ thuật số và nút khởi động nắp đỏ'),
(6, N'Interior', 0, N'/storage/images/lamborghini/revuelto/interior-cabin-angle.webp',     N'Lamborghini Revuelto – góc nghiêng nội thất nổi bật chỉ khâu lục giác cam trên ốp cửa, vô-lăng carbon đáy phẳng và bảng điều khiển nổi'),
(7, N'Interior', 0, N'/storage/images/lamborghini/revuelto/interior-console-closeup.webp', N'Lamborghini Revuelto – cận cảnh bệ điều khiển sợi carbon, cần chuyển chế độ số và nút bấm khởi động nắp che đỏ kiểu chiến đấu cơ');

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
        [AltText] = N'Lamborghini Revuelto – góc sau 3/4 trên đường đua lúc chạng vạng với dải đèn hậu chữ Y và cụm ống xả lục giác kép phát sáng',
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
            @AssetId, @VariantId, 1, N'Lamborghini Revuelto – 3D Studio (USDZ)', @ModelPath,
            @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
            1, 0, 0, 0, 0,
            1, 0, 0,
            0, 1, SYSUTCDATETIME(), 0
        );
    END
    ELSE
    BEGIN
        UPDATE [Car3DAssets]
        SET [AssetName] = N'Lamborghini Revuelto – 3D Studio (USDZ)',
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
        (NEWID(), @AssetId, N'BodyPaint',    N'^MAT_CarpaintMain_material',                      1, N'#BEBEBE', N'Metallic', 0.20, 0.48, 1.00),
        (NEWID(), @AssetId, N'BrakeCaliper', N'^CarPaintBlack_material_(?:739|741|745|751)$',    1, N'#D71920', N'Glossy',   0.28, 0.28, 0.85),
        (NEWID(), @AssetId, N'Headlight',    N'^Color__000000ff_001_material',                   1, N'#FFFFFF', N'Glossy',   0.08, 0.05, 0.90),
        (NEWID(), @AssetId, N'Taillight',    N'^Light_material_(?:1575|1565|1563|1559|1557)$',   1, N'#FF2400', N'Glossy',   0.10, 0.05, 0.90);

    DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId;

    INSERT INTO [CameraPresets]
        ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
    VALUES
        (NEWID(), @AssetId, N'CINEMATIC', N'Điện ảnh',    4.20, 1.48,  4.40, 0.00, 0.46, 0.00, 36.0, N'EXTERIOR', 1),
        (NEWID(), @AssetId, N'FRONT',     N'Phía trước',  0.00, 1.15,  5.20, 0.00, 0.42, 0.00, 38.0, NULL,        2),
        (NEWID(), @AssetId, N'REAR',      N'Phía sau',    0.00, 1.25, -5.20, 0.00, 0.48, 0.00, 38.0, NULL,        3),
        (NEWID(), @AssetId, N'WHEELS',    N'Mâm & Phanh', 2.65, 0.62,  2.05, 0.86, 0.32, 1.32, 34.0, N'WHEELS',   4),
        (NEWID(), @AssetId, N'INTERIOR',  N'Nội thất',    0.34, 1.05, -0.25, 0.00, 0.58, 0.50, 50.0, N'INTERIOR', 5);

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
