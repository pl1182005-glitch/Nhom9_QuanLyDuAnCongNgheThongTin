-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Ferrari Purosangue Media Gallery & 3D USDZ Asset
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
WHERE [Slug] = N'ferrari-purosangue' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel ferrari-purosangue not found in auto360_catalog_db.', 16, 1);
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
    RAISERROR(N'No active CarVariant found for ferrari-purosangue.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/ferrari/purosangue/front-driving-red.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/ferrari-purosangue.usdz';
DECLARE @ModelBytes BIGINT = 7727581;
DECLARE @ModelSha256 NVARCHAR(128) = N'55fad5ace7cefd6a85bc820dff6ec73803c693b3eadd759ca279962666f6de2f';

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
(1, N'Hero',     1, N'/storage/images/ferrari/purosangue/front-driving-red.webp',        N'Ferrari Purosangue – ngoại thất góc trước 3/4 màu đỏ Rosso Portofino lăn bánh năng động với cụm đèn LED hai tầng đặc trưng'),
(2, N'Exterior', 0, N'/storage/images/ferrari/purosangue/studio-coach-doors-open.webp',  N'Ferrari Purosangue – góc nhìn ngang trong studio tối mở rộng cả 4 cửa nghênh đón (Welcome Doors) khoe khoang nội thất 4 ghế độc lập'),
(3, N'Exterior', 0, N'/storage/images/ferrari/purosangue/studio-rear-crimson.webp',      N'Ferrari Purosangue – góc sau 3/4 màu xám Grigio Titanio trong studio đỏ trầm với cụm đèn hậu LED và 4 ống xả thể thao'),
(4, N'Exterior', 0, N'/storage/images/ferrari/purosangue/rear-driving-tuscany.webp',     N'Ferrari Purosangue – ngoại thất góc sau vận hành trên cung đường hàng bách vùng Tuscany với bộ khuếch tán sợi carbon'),
(5, N'Exterior', 0, N'/storage/images/ferrari/purosangue/side-profile-studio.webp',      N'Ferrari Purosangue – dáng ngang toàn thân màu xám Grigio Titanio nổi bật tỷ lệ xe V12 đặt trước, mâm 5 chấu và cùm phanh vàng'),
(6, N'Interior', 0, N'/storage/images/ferrari/purosangue/interior-digital-cluster.webp', N'Ferrari Purosangue – cận cảnh cụm đồng hồ kỹ thuật số toàn phần với đồng hồ vòng tua nền vàng và đồ họa xe 3D');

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
        [AltText] = N'Ferrari Purosangue – ngoại thất góc trước 3/4 màu đỏ Rosso Portofino lăn bánh năng động với cụm đèn LED hai tầng đặc trưng',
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
            @AssetId, @VariantId, 1, N'Ferrari Purosangue – 3D Studio (USDZ)', @ModelPath,
            @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
            1, 0, 0, 0, 0,
            1, 0, 0,
            0, 1, SYSUTCDATETIME(), 0
        );
    END
    ELSE
    BEGIN
        UPDATE [Car3DAssets]
        SET [AssetName] = N'Ferrari Purosangue – 3D Studio (USDZ)',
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
        (NEWID(), @AssetId, N'BodyPaint', N'^Paint_Geo_lodA_Ferrari_PurosangueRewardRecycled_2023Paint_Material_0$', 1, N'#B90000', N'Metallic', 0.20, 0.45, 1.00);

    DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId;

    INSERT INTO [CameraPresets]
        ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
    VALUES
        (NEWID(), @AssetId, N'CINEMATIC', N'Điện ảnh',    4.40, 1.62,  4.60, 0.00, 0.58, 0.00, 36.0, N'EXTERIOR', 1),
        (NEWID(), @AssetId, N'FRONT',     N'Phía trước',  0.00, 1.38,  5.45, 0.00, 0.56, 0.00, 38.0, NULL,        2),
        (NEWID(), @AssetId, N'REAR',      N'Phía sau',    0.00, 1.46, -5.45, 0.00, 0.58, 0.00, 38.0, NULL,        3),
        (NEWID(), @AssetId, N'WHEELS',    N'Mâm & Phanh', 2.75, 0.72,  2.20, 0.88, 0.38, 1.38, 34.0, N'WHEELS',   4),
        (NEWID(), @AssetId, N'INTERIOR',  N'Nội thất',    0.34, 1.24, -0.30, 0.00, 0.74, 0.50, 50.0, N'INTERIOR', 5);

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
