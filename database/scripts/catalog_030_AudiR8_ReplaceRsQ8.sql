-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Audi R8 Coupé V10 GT RWD (2023) Integration
-- & Archive Audi RS Q8
-- Database: auto360_catalog_db
-- Safe to re-run multiple times: preserves created R8 IDs & RS Q8 historical
-- CarModel / CarVariant IDs (Status = 'Archived', IsDeleted = 0).
-- Official specs source: Audi MediaCenter (Audi R8 Coupé V10 GT RWD, MY2023)
-- Pricing status: Audi Vietnam (audi.vn) does not officially list R8 ->
-- BasePrice = 0, DepositAmount = 0 (UI displays "Liên hệ" & gates checkout).
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @AudiBrandId UNIQUEIDENTIFIER;
DECLARE @CoupeBodyTypeId UNIQUEIDENTIFIER;
DECLARE @SupercarSegmentId UNIQUEIDENTIFIER;
DECLARE @GasolineFuelTypeId UNIQUEIDENTIFIER;

SELECT @AudiBrandId = [Id] FROM [Brands] WHERE [Slug] = N'audi' AND [IsDeleted] = 0;
SELECT @CoupeBodyTypeId = [Id] FROM [BodyTypes] WHERE [Slug] = N'coupe';
SELECT @SupercarSegmentId = [Id] FROM [Segments] WHERE [Slug] = N'supercar';
SELECT @GasolineFuelTypeId = [Id] FROM [FuelTypes] WHERE [Slug] = N'gasoline';

IF @AudiBrandId IS NULL OR @CoupeBodyTypeId IS NULL OR @SupercarSegmentId IS NULL OR @GasolineFuelTypeId IS NULL
BEGIN
    RAISERROR(N'Required lookup IDs (Audi / Coupe / Supercar / Gasoline) not found in auto360_catalog_db.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

-- Dedicated deterministic GUIDs for Audi R8 (distinct from archived RS Q8 IDs)
DECLARE @R8ModelId UNIQUEIDENTIFIER = '01A24000-4DF9-7A08-9001-A0D100000008';
DECLARE @R8VariantId UNIQUEIDENTIFIER = '01A24000-4DF9-7A08-9002-A0D100000008';
DECLARE @R8AssetId UNIQUEIDENTIFIER = '01A24000-4DF9-7A08-9003-A0D100000008';

DECLARE @ExistingModelId UNIQUEIDENTIFIER;
SELECT @ExistingModelId = [Id] FROM [CarModels] WHERE [Slug] = N'audi-r8' AND [IsDeleted] = 0;
IF @ExistingModelId IS NOT NULL SET @R8ModelId = @ExistingModelId;

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/audi/r8/front-three-quarter-gt-suzuka-track.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/audi-r8.usdz';
DECLARE @ModelBytes BIGINT = 7346717;
DECLARE @ModelSha256 NVARCHAR(128) = N'AE4EF6B8E7E23B90EA3F2D54CFD4CA27CADFF4E0BF0D65FB6F0B983327615AE2';

-- 1. Upsert CarModel: Audi R8 (Published, MY2023)
DECLARE @R8Tagline NVARCHAR(250) = N'Siêu xe V10 hút khí tự nhiên đặt giữa — phiên bản giới hạn R8 Coupé V10 GT RWD.';
DECLARE @R8Desc NVARCHAR(MAX) =
    N'Audi R8 Coupé V10 GT RWD đời 2023 đánh dấu chương cuối huyền thoại của khối động cơ 5.2L V10 FSI hút khí tự nhiên đặt giữa, sản xuất giới hạn 333 chiếc toàn cầu. Công suất 620 HP (456 kW), mô-men xoắn 565 Nm kết hợp hộp số ly hợp kép S tronic 7 cấp, dẫn động cầu sau RWD cùng chế độ Torque Rear 7 cấp độ giúp xe tăng tốc 0–100 km/h trong 3,4 giây và đạt vận tốc tối đa 320 km/h. Gói khí động học Carbon Aerokit với cánh gió sau cổ thiên nga, líp trước và khe hướng gió carbon tối ưu lực ép xuống mặt đường. Bộ ảnh kết hợp ảnh báo chí Audi R8 Coupé V10 GT RWD và dòng R8 Coupé V10; mô hình 3D tương tác dựng chuẩn R8 Coupé V10 GT RWD 2023 hỗ trợ mở 2 cửa coupe. Do Audi Việt Nam chưa công bố giá bán và mức đặt cọc chính thức cho dòng R8, mẫu xe hiển thị trạng thái Liên hệ để tư vấn trực tiếp tại showroom.';
DECLARE @R8SeoTitle NVARCHAR(200) = N'Audi R8 Coupé V10 GT RWD – Thông số, Ảnh & Showroom 3D | AUTO360';
DECLARE @R8SeoDesc NVARCHAR(400) = N'Khám phá Audi R8 Coupé V10 GT RWD (5.2L V10 FSI, 620 HP, 565 Nm, 0–100 km/h 3,4 giây, RWD) kèm thư viện ảnh và Showroom 3D tương tác tại AUTO360.';

IF NOT EXISTS (SELECT 1 FROM [CarModels] WHERE [Id] = @R8ModelId)
BEGIN
    INSERT INTO [CarModels] (
        [Id], [BrandId], [SegmentId], [BodyTypeId], [Name], [Slug],
        [Tagline], [Description], [LaunchYear], [Status], [IsFeatured], [IsNewRelease],
        [ViewCount], [IsIllustrativeData], [SeoTitle], [SeoDescription],
        [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @R8ModelId, @AudiBrandId, @SupercarSegmentId, @CoupeBodyTypeId, N'R8', N'audi-r8',
        @R8Tagline, @R8Desc, 2023, N'Published', 1, 1,
        0, 0, @R8SeoTitle, @R8SeoDesc,
        SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarModels]
    SET [BrandId] = @AudiBrandId,
        [SegmentId] = @SupercarSegmentId,
        [BodyTypeId] = @CoupeBodyTypeId,
        [Name] = N'R8',
        [Slug] = N'audi-r8',
        [Tagline] = @R8Tagline,
        [Description] = @R8Desc,
        [LaunchYear] = 2023,
        [Status] = N'Published',
        [IsFeatured] = 1,
        [IsNewRelease] = 1,
        [IsDeleted] = 0,
        [IsIllustrativeData] = 0,
        [SeoTitle] = @R8SeoTitle,
        [SeoDescription] = @R8SeoDesc,
        [UpdatedAt] = SYSUTCDATETIME()
    WHERE [Id] = @R8ModelId;
END

-- 2. Upsert CarVariant: Coupé V10 GT RWD (BasePrice = 0, DepositAmount = 0 -> Contact price)
DECLARE @ExistingVariantId UNIQUEIDENTIFIER;
SELECT @ExistingVariantId = [Id] FROM [CarVariants] WHERE [CarModelId] = @R8ModelId AND [Slug] = N'audi-r8-coupe-v10-gt-rwd' AND [IsDeleted] = 0;
IF @ExistingVariantId IS NOT NULL SET @R8VariantId = @ExistingVariantId;

IF NOT EXISTS (SELECT 1 FROM [CarVariants] WHERE [Id] = @R8VariantId)
BEGIN
    INSERT INTO [CarVariants] (
        [Id], [CarModelId], [FuelTypeId], [Name], [Slug], [TrimCode], [ModelYear],
        [BasePrice], [DepositAmount], [Seats], [Doors], [Horsepower], [TorqueNm],
        [AccelerationZeroToHundred], [TopSpeedKmh], [Drivetrain], [Transmission],
        [Status], [IsDefaultVariant], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @R8VariantId, @R8ModelId, @GasolineFuelTypeId,
        N'Coupé V10 GT RWD', N'audi-r8-coupe-v10-gt-rwd', N'AUD-R8GT-2023', 2023,
        0.00, 0.00, 2, 2, 620, 565,
        3.40, 320, N'RWD', N'S tronic 7 cấp',
        N'Published', 1, SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarVariants]
    SET [FuelTypeId] = @GasolineFuelTypeId,
        [Name] = N'Coupé V10 GT RWD',
        [Slug] = N'audi-r8-coupe-v10-gt-rwd',
        [TrimCode] = N'AUD-R8GT-2023',
        [ModelYear] = 2023,
        [BasePrice] = 0.00,
        [DepositAmount] = 0.00,
        [Seats] = 2,
        [Doors] = 2,
        [Horsepower] = 620,
        [TorqueNm] = 565,
        [AccelerationZeroToHundred] = 3.40,
        [TopSpeedKmh] = 320,
        [Drivetrain] = N'RWD',
        [Transmission] = N'S tronic 7 cấp',
        [IsDefaultVariant] = 1,
        [Status] = N'Published',
        [UpdatedAt] = SYSUTCDATETIME(),
        [IsDeleted] = 0
    WHERE [Id] = @R8VariantId;
END

-- 3. Sync 5 official Audi R8 gallery photos idempotently
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/audi/r8/front-three-quarter-gt-suzuka-track.webp', N'Audi R8 Coupé V10 GT RWD – góc trước 3/4 màu Xám Suzuka mờ với gói Carbon Aerokit, khe gió trước và mâm rèn 20 inch'),
(2, N'Exterior', 0, N'/storage/images/audi/r8/rear-three-quarter-gt-tango-track.webp',  N'Audi R8 Coupé V10 GT RWD – góc sau 3/4 màu Đỏ Tango trên đường đua nổi bật cánh gió cổ thiên nga carbon và bộ khuếch tán GT'),
(3, N'Exterior', 0, N'/storage/images/audi/r8/front-three-quarter-track-ascari.webp',    N'Audi R8 Coupé V10 – góc trước 3/4 màu Xanh Ascari trên đường đua với ốp hông sideblade đặc trưng'),
(4, N'Exterior', 0, N'/storage/images/audi/r8/front-motion-mountain-ascari.webp',        N'Audi R8 Coupé V10 – vận hành trên cung đường đèo với lưới tản nhiệt Singleframe thấp rộng và đèn pha LED'),
(5, N'Exterior', 0, N'/storage/images/audi/r8/rear-profile-track-ascari.webp',           N'Audi R8 Coupé V10 – góc chính diện phía sau nổi bật cụm đèn hậu LED, khe thoát nhiệt tổ ong và ống xả kép bầu dục');

MERGE [CarImages] AS target
USING @Gallery AS src
   ON target.[CarModelId] = @R8ModelId AND target.[Url] = src.[Url]
WHEN MATCHED THEN
    UPDATE SET
        target.[CarVariantId] = NULL,
        target.[AltText] = src.[AltText],
        target.[ImageType] = src.[ImageType],
        target.[DisplayOrder] = src.[DisplayOrder],
        target.[IsPrimary] = src.[IsPrimary]
WHEN NOT MATCHED THEN
    INSERT ([Id], [CarModelId], [CarVariantId], [Url], [AltText], [ImageType], [DisplayOrder], [IsPrimary])
    VALUES (NEWID(), @R8ModelId, NULL, src.[Url], src.[AltText], src.[ImageType], src.[DisplayOrder], src.[IsPrimary]);

DELETE FROM [CarImages]
WHERE [CarModelId] = @R8ModelId
  AND [Url] NOT IN (SELECT [Url] FROM @Gallery);

-- 4. Upsert Car3DAsset, MaterialMappings & CameraPresets for Audi R8 Coupé V10 GT RWD
DECLARE @ExistingAssetId UNIQUEIDENTIFIER;
SELECT TOP (1) @ExistingAssetId = [Id]
FROM [Car3DAssets]
WHERE [CarVariantId] = @R8VariantId AND [IsDeleted] = 0
ORDER BY [IsActive] DESC, [Version] DESC;
IF @ExistingAssetId IS NOT NULL SET @R8AssetId = @ExistingAssetId;

IF NOT EXISTS (SELECT 1 FROM [Car3DAssets] WHERE [Id] = @R8AssetId)
BEGIN
    INSERT INTO [Car3DAssets]
        ([Id], [CarVariantId], [Version], [AssetName], [GlbPath], [FileSizeBytes], [Sha256Checksum],
         [CompressionType], [FallbackImageUrl], [ScaleFactor], [OffsetX], [OffsetY], [OffsetZ], [RotationY],
         [SupportsDoorAnimation], [SupportsHoodAnimation], [SupportsTrunkAnimation],
         [IsPlaceholder], [IsActive], [CreatedAt], [IsDeleted])
    VALUES
        (@R8AssetId, @R8VariantId, 1, N'Audi R8 Coupé V10 GT RWD – 3D Studio (USDZ)',
         @ModelPath, @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
         1, 0, 0, 0, 0,
         1, 0, 0,
         0, 1, SYSUTCDATETIME(), 0);
END
ELSE
BEGIN
    UPDATE [Car3DAssets]
    SET [AssetName] = N'Audi R8 Coupé V10 GT RWD – 3D Studio (USDZ)',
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
    WHERE [Id] = @R8AssetId;
END

DELETE FROM [MaterialMappings] WHERE [Car3DAssetId] = @R8AssetId;

-- BodyPaint targets Paint_Material1_0$ (Suzuka Grey #E7E7E7).
-- BrakeCaliper strictly targets the 282 red caliper body meshes (phong3_0$, excluding brackets/pads/badges).
-- WheelRim and SeatLeather are intentionally omitted because Wheel1A combines tire+rim+rotor on 1 atlas
-- and InteriorC combines seats with the full cabin (while InteriorTillingB is dashboard/door-top trim).
INSERT INTO [MaterialMappings]
    ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
VALUES
    (NEWID(), @R8AssetId, N'BodyPaint',    N'Paint_Material1_0$',              1, N'#E7E7E7', N'Metallic', 0.15, 0.17, 1.00),
    (NEWID(), @R8AssetId, N'BrakeCaliper', N'phong3_0$',                       1, N'#BC0000', N'Glossy',   0.24, 0.35, 0.85),
    (NEWID(), @R8AssetId, N'Taillight',    N'Window_Geo_lodA_.*_red_glass_0$', 1, N'#FF2400', N'Glossy',   0.10, 0.05, 0.90);

DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @R8AssetId;

INSERT INTO [CameraPresets]
    ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
VALUES
    (NEWID(), @R8AssetId, N'CINEMATIC', N'Điện ảnh',    4.15, 1.44,  4.30,  0.00, 0.54,  0.00, 36.0, N'EXTERIOR', 1),
    (NEWID(), @R8AssetId, N'FRONT',     N'Phía trước',  0.00, 1.12,  5.05,  0.00, 0.52,  0.00, 38.0, NULL,        2),
    (NEWID(), @R8AssetId, N'REAR',      N'Phía sau',    0.00, 1.20, -5.05,  0.00, 0.56,  0.00, 38.0, NULL,        3),
    (NEWID(), @R8AssetId, N'WHEELS',    N'Mâm & Phanh', 2.88, 0.62,  1.98,  0.82, 0.33,  1.14, 32.0, N'WHEELS',   4),
    (NEWID(), @R8AssetId, N'INTERIOR',  N'Nội thất',    1.98, 1.32, -0.45, -0.10, 0.68,  0.28, 36.0, N'INTERIOR', 5);

-- 5. Archive Audi RS Q8 ONLY after Audi R8 is Published with gallery & 3D asset intact
--    Preserve RS Q8 CarModel / CarVariant IDs & IsDeleted = 0 so historical references remain intact.
IF EXISTS (SELECT 1 FROM [CarModels] WHERE [Id] = @R8ModelId AND [Status] = N'Published')
   AND EXISTS (SELECT 1 FROM [CarImages] WHERE [CarModelId] = @R8ModelId)
   AND EXISTS (SELECT 1 FROM [Car3DAssets] WHERE [Id] = @R8AssetId AND [IsActive] = 1 AND [IsPlaceholder] = 0)
BEGIN
    UPDATE [CarModels]
    SET [Status] = N'Archived',
        [IsFeatured] = 0
    WHERE [Slug] = N'audi-rs-q8' AND [IsDeleted] = 0;

    UPDATE v
    SET v.[Status] = N'Archived'
    FROM [CarVariants] v
    INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
    WHERE m.[Slug] = N'audi-rs-q8' AND v.[IsDeleted] = 0;
END

COMMIT TRANSACTION;

-- Verification queries
SELECT [Id], [Slug], [Name], [Status], [LaunchYear], [IsIllustrativeData]
FROM [CarModels]
WHERE [Slug] IN (N'audi-r8', N'audi-rs-q8', N'audi-rs7', N'audi-rs-etron-gt')
ORDER BY [Slug];

SELECT v.[Id], m.[Slug], v.[Name], v.[TrimCode], v.[BasePrice], v.[DepositAmount], v.[Horsepower], v.[TorqueNm], v.[AccelerationZeroToHundred], v.[TopSpeedKmh], v.[Seats], v.[Doors], v.[Drivetrain], v.[Status]
FROM [CarVariants] v
INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
WHERE m.[Slug] IN (N'audi-r8', N'audi-rs-q8')
ORDER BY m.[Slug];

SELECT [DisplayOrder], [ImageType], [IsPrimary], [Url]
FROM [CarImages]
WHERE [CarModelId] = @R8ModelId
ORDER BY [DisplayOrder];

SELECT [Id], [AssetName], [GlbPath], [FileSizeBytes], [SupportsDoorAnimation], [IsPlaceholder], [IsActive]
FROM [Car3DAssets]
WHERE [Id] = @R8AssetId;

SELECT COUNT(1) AS [MaterialMappingCount] FROM [MaterialMappings] WHERE [Car3DAssetId] = @R8AssetId;
SELECT COUNT(1) AS [CameraPresetCount] FROM [CameraPresets] WHERE [Car3DAssetId] = @R8AssetId;
