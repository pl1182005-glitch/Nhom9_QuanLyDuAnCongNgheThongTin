-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Toyota GR Supra Media Gallery & 3D USDZ Asset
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
WHERE [Slug] = N'toyota-gr-supra' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel toyota-gr-supra not found in auto360_catalog_db.', 16, 1);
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
    RAISERROR(N'No active CarVariant found for toyota-gr-supra.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/toyota/gr-supra/hero-track-red-sunset.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/toyota-gr-supra.usdz';
DECLARE @ModelBytes BIGINT = 30735100;
DECLARE @ModelSha256 NVARCHAR(128) = N'5761a244135ab87c6526fecbcd71002f8cc916e771f32db0b6589acac14aedfb';

-- 1. Update CarImages idempotently (Hero -> Exterior)
--    Preserve existing primary row ID when replacing placeholder SVG.
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/toyota/gr-supra/hero-track-red-sunset.webp',     N'Toyota GR Supra 3.0 RZ – góc 3/4 đầu xe màu Đỏ Renaissance ôm cua đường đua dưới ánh hoàng hôn cùng cụm đèn LED 6 bi'),
(2, N'Exterior', 0, N'/storage/images/toyota/gr-supra/side-profile-studio-white.webp', N'Toyota GR Supra 3.0 RZ – góc ngang toàn thân trong studio tôn dáng coupe thể thao, bộ mâm đa chấu đen và kẹp phanh đỏ'),
(3, N'Exterior', 0, N'/storage/images/toyota/gr-supra/front-headlights-mountain.webp', N'Toyota GR Supra 3.0 RZ – góc chính diện cụm đèn pha LED sắc sảo và hốc hút gió cỡ lớn trên cung đường đèo'),
(4, N'Exterior', 0, N'/storage/images/toyota/gr-supra/rear-three-quarter-red.webp',    N'Toyota GR Supra 3.0 RZ – góc 3/4 đuôi xe nổi bật cánh gió ducktail, cụm đèn hậu LED, đèn sương mù trung tâm kiểu F1 và ống xả kép');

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
        [AltText] = N'Toyota GR Supra 3.0 RZ – góc 3/4 đầu xe màu Đỏ Renaissance ôm cua đường đua dưới ánh hoàng hôn cùng cụm đèn LED 6 bi',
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
            @AssetId, @VariantId, 1, N'Toyota GR Supra 3.0 RZ – 3D Studio (USDZ)', @ModelPath,
            @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
            1, 0, 0, 0, 0,
            1, 0, 0,
            0, 1, SYSUTCDATETIME(), 0
        );
    END
    ELSE
    BEGIN
        UPDATE [Car3DAssets]
        SET [AssetName] = N'Toyota GR Supra 3.0 RZ – 3D Studio (USDZ)',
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
        (NEWID(), @AssetId, N'BodyPaint',    N'carpaint_001_0$',                 1, N'#C31F1F', N'Metallic', 0.20, 0.45, 1.00),
        (NEWID(), @AssetId, N'BrakeCaliper', N'_Color_A11__001_0$',              1, N'#C61F1F', N'Glossy',   0.28, 0.28, 0.85),
        (NEWID(), @AssetId, N'WheelRim',     N'(?:rimB_001_0|rimDark_001_0)$',   1, N'#333333', N'Metallic', 0.24, 0.85, 0.40),
        (NEWID(), @AssetId, N'SeatLeather',  N'leatherRed_001_0$',               1, N'#7D2525', N'Matte',    0.74, 0.04, 0.00),
        (NEWID(), @AssetId, N'Headlight',    N'reflectLed_002_0$',               1, N'#FFFFFF', N'Glossy',   0.08, 0.05, 0.95),
        (NEWID(), @AssetId, N'Taillight',    N'glassRedIllumTexT_0$',            1, N'#FF2400', N'Glossy',   0.10, 0.05, 0.90);

    DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId;

    INSERT INTO [CameraPresets]
        ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
    VALUES
        (NEWID(), @AssetId, N'CINEMATIC', N'Điện ảnh',    4.18, 1.44,  4.38,  0.00, 0.50,  0.00, 36.0, N'EXTERIOR', 1),
        (NEWID(), @AssetId, N'FRONT',     N'Phía trước',  0.00, 1.12,  5.15,  0.00, 0.46,  0.00, 38.0, NULL,        2),
        (NEWID(), @AssetId, N'REAR',      N'Phía sau',    0.00, 1.20, -5.15,  0.00, 0.52,  0.00, 38.0, NULL,        3),
        (NEWID(), @AssetId, N'WHEELS',    N'Mâm & Phanh', 2.48, 0.58,  2.02,  0.81, 0.34,  1.26, 33.0, N'WHEELS',   4),
        (NEWID(), @AssetId, N'INTERIOR',  N'Nội thất',    0.42, 1.08, -0.45,  0.05, 0.78,  0.22, 52.0, N'INTERIOR', 5);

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
