-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Audi RS 7 Sportback performance (Create + 3D)
-- & Archive Audi A8 L
-- Database: auto360_catalog_db
-- Safe to re-run multiple times: preserves created RS 7 IDs & A8 L historical
-- IDs/records, never inserts duplicate CarImages, MaterialMappings, or
-- CameraPresets rows.
--
-- Specs source: Audi MediaCenter (audi-mediacenter.com) — Audi RS 7 Sportback
-- performance (C8): 4.0L V8 TFSI twin-turbo 48V MHEV, 463 kW (630 PS / 621 hp),
-- 850 Nm, 0–100 km/h 3.4 s, 280 km/h standard RS dynamic package (305 km/h plus),
-- 8-speed Tiptronic, quattro AWD, 5 seats / 5 doors.
-- Vietnam official pricing (audi.vn): RS 7 is not officially distributed/priced
-- by Audi Vietnam -> BasePrice = 0, DepositAmount = 0 ("Liên hệ" state).
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @BrandId UNIQUEIDENTIFIER;
SELECT @BrandId = [Id] FROM [Brands] WHERE [Slug] = N'audi' AND [IsDeleted] = 0;

DECLARE @SegmentId UNIQUEIDENTIFIER;
SELECT @SegmentId = [Id] FROM [Segments] WHERE [Slug] = N'sports';

DECLARE @BodyTypeId UNIQUEIDENTIFIER;
SELECT @BodyTypeId = [Id] FROM [BodyTypes] WHERE [Slug] = N'gran-turismo';

DECLARE @FuelTypeId UNIQUEIDENTIFIER;
SELECT @FuelTypeId = [Id] FROM [FuelTypes] WHERE [Slug] = N'mild-hybrid';

IF @BrandId IS NULL OR @SegmentId IS NULL OR @BodyTypeId IS NULL OR @FuelTypeId IS NULL
BEGIN
    RAISERROR(N'Required lookup rows (Audi / sports / gran-turismo / mild-hybrid) not found in auto360_catalog_db.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/audi/rs7/front-three-quarter-ascari-bridge.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/audi-rs7.usdz';
DECLARE @ModelBytes BIGINT = 7167570;
DECLARE @ModelSha256 NVARCHAR(128) = N'ad7596ce2d27987598e4530b6d63549d1bb72a4a66af2e63da934f006e39f7d2';

-- 1. Create or update Audi RS 7 Sportback with its own unique CarModel ID
DECLARE @Rs7ModelId UNIQUEIDENTIFIER;
SELECT @Rs7ModelId = [Id] FROM [CarModels] WHERE [Slug] = N'audi-rs7' AND [IsDeleted] = 0;

DECLARE @Rs7Tagline NVARCHAR(250) = N'Gran Turismo 5 cửa hiệu năng cao V8 TFSI 630 PS chuẩn quattro';
DECLARE @Rs7Desc NVARCHAR(MAX) =
    N'Audi RS 7 Sportback performance (thế hệ C8) trang bị động cơ V8 4.0L TFSI tăng áp kép kết hợp công nghệ Mild Hybrid 48V, sản sinh công suất cực đại 463 kW (630 PS / 621 HP) và mô-men xoắn 850 Nm. Hộp số Tiptronic 8 cấp cùng hệ dẫn động bốn bánh toàn thời gian quattro với vi sai trung tâm tự khóa giúp xe tăng tốc 0–100 km/h trong 3,4 giây và đạt tốc độ tối đa 280 km/h với gói RS Dynamic tiêu chuẩn (tùy chọn mở rộng lên 305 km/h với gói RS Dynamic plus). Bộ ảnh chính thức minh họa phiên bản RS 7 Sportback performance; mô hình 3D tương tác dựng theo thân vỏ RS 7 Sportback C8 hỗ trợ mở cả 4 cửa hành khách. Hiện Audi Việt Nam chưa niêm yết giá bán chính thức cho RS 7 Sportback tại thị trường Việt Nam — vui lòng liên hệ showroom để được tư vấn nhập khẩu và báo giá chi tiết.';
DECLARE @Rs7SeoTitle NVARCHAR(200) = N'Audi RS 7 Sportback performance – Thông số, Ảnh & Showroom 3D | AUTO360';
DECLARE @Rs7SeoDesc NVARCHAR(400) = N'Khám phá Audi RS 7 Sportback performance (4.0L V8 TFSI MHEV, 630 PS, 850 Nm, 0–100 km/h 3,4 giây) kèm thư viện ảnh chính hãng và Showroom 3D tương tác tại AUTO360.';

IF @Rs7ModelId IS NULL
BEGIN
    SET @Rs7ModelId = '01A24000-4DF9-7A07-9001-A0D100000007';
    INSERT INTO [CarModels] (
        [Id], [BrandId], [SegmentId], [BodyTypeId], [Name], [Slug],
        [Tagline], [Description], [LaunchYear], [Status], [IsFeatured], [IsNewRelease],
        [ViewCount], [IsIllustrativeData], [SeoTitle], [SeoDescription],
        [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @Rs7ModelId, @BrandId, @SegmentId, @BodyTypeId, N'RS 7 Sportback', N'audi-rs7',
        @Rs7Tagline, @Rs7Desc, 2024, N'Published', 0, 1,
        0, 0, @Rs7SeoTitle, @Rs7SeoDesc,
        SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarModels]
    SET [BrandId] = @BrandId,
        [SegmentId] = @SegmentId,
        [BodyTypeId] = @BodyTypeId,
        [Name] = N'RS 7 Sportback',
        [Tagline] = @Rs7Tagline,
        [Description] = @Rs7Desc,
        [LaunchYear] = 2024,
        [Status] = N'Published',
        [IsNewRelease] = 1,
        [IsIllustrativeData] = 0,
        [SeoTitle] = @Rs7SeoTitle,
        [SeoDescription] = @Rs7SeoDesc,
        [UpdatedAt] = SYSUTCDATETIME()
    WHERE [Id] = @Rs7ModelId;
END

-- 2. Create or update RS 7 Sportback performance variant (BasePrice = 0, DepositAmount = 0 -> Contact for price)
DECLARE @Rs7VariantId UNIQUEIDENTIFIER;
SELECT @Rs7VariantId = [Id]
FROM [CarVariants]
WHERE [CarModelId] = @Rs7ModelId AND [Slug] = N'audi-rs7-performance' AND [IsDeleted] = 0;

IF @Rs7VariantId IS NULL
BEGIN
    SET @Rs7VariantId = '01A24000-4DF9-7A07-9002-A0D100000007';
    INSERT INTO [CarVariants] (
        [Id], [CarModelId], [FuelTypeId], [Name], [Slug], [TrimCode], [ModelYear],
        [BasePrice], [DepositAmount], [Seats], [Doors], [Horsepower], [TorqueNm],
        [AccelerationZeroToHundred], [TopSpeedKmh], [Drivetrain], [Transmission],
        [Status], [IsDefaultVariant], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @Rs7VariantId, @Rs7ModelId, @FuelTypeId, N'performance', N'audi-rs7-performance', N'AUD-RS7P-2024', 2024,
        0.00, 0.00, 5, 5, 630, 850,
        3.40, 280, N'AWD', N'Tiptronic 8 cấp',
        N'Published', 1, SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarVariants]
    SET [FuelTypeId] = @FuelTypeId,
        [Name] = N'performance',
        [TrimCode] = N'AUD-RS7P-2024',
        [ModelYear] = 2024,
        [BasePrice] = 0.00,
        [DepositAmount] = 0.00,
        [Seats] = 5,
        [Doors] = 5,
        [Horsepower] = 630,
        [TorqueNm] = 850,
        [AccelerationZeroToHundred] = 3.40,
        [TopSpeedKmh] = 280,
        [Drivetrain] = N'AWD',
        [Transmission] = N'Tiptronic 8 cấp',
        [Status] = N'Published',
        [IsDefaultVariant] = 1,
        [UpdatedAt] = SYSUTCDATETIME()
    WHERE [Id] = @Rs7VariantId;
END

-- 3. Sync 6 official RS 7 Sportback performance CarImages idempotently
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/audi/rs7/front-three-quarter-ascari-bridge.webp',  N'Audi RS 7 Sportback performance – góc trước 3/4 màu Xanh Ascari mờ với mâm rèn 22 inch 5 chấu chữ Y và kẹp phanh xanh'),
(2, N'Exterior', 0, N'/storage/images/audi/rs7/front-three-quarter-motion-desert.webp',  N'Audi RS 7 Sportback performance – vận hành tốc độ cao với gói trang trí xám mờ và đèn pha HD Matrix LED laser'),
(3, N'Exterior', 0, N'/storage/images/audi/rs7/side-profile-duo-coast.webp',             N'Audi RS 7 Sportback performance – dáng xe Sportback 5 cửa vuốt coupe ven biển với hai sắc sơn Bạc Dew và Xanh Ascari mờ'),
(4, N'Exterior', 0, N'/storage/images/audi/rs7/rear-three-quarter-ascari-bridge.webp',   N'Audi RS 7 Sportback performance – góc sau 3/4 nổi bật dải đèn hậu LED toàn chiều rộng, bộ khuếch tán RS và ống xả kép oval'),
(5, N'Interior', 0, N'/storage/images/audi/rs7/interior-cockpit-virtual-display.webp',   N'Audi RS 7 Sportback performance – khoang lái kỹ thuật số Audi virtual cockpit plus, vô lăng bọc Alcantara và màn hình kép MMI'),
(6, N'Interior', 0, N'/storage/images/audi/rs7/interior-rs-sport-seats.webp',            N'Audi RS 7 Sportback performance – ghế thể thao RS bọc da Valcona họa tiết tổ ong cùng logo RS thêu chỉ đỏ tương phản');

MERGE [CarImages] AS target
USING @Gallery AS src
   ON target.[CarModelId] = @Rs7ModelId AND target.[Url] = src.[Url]
WHEN MATCHED THEN
    UPDATE SET
        target.[CarVariantId] = NULL,
        target.[AltText] = src.[AltText],
        target.[ImageType] = src.[ImageType],
        target.[DisplayOrder] = src.[DisplayOrder],
        target.[IsPrimary] = src.[IsPrimary]
WHEN NOT MATCHED THEN
    INSERT ([Id], [CarModelId], [CarVariantId], [Url], [AltText], [ImageType], [DisplayOrder], [IsPrimary])
    VALUES (NEWID(), @Rs7ModelId, NULL, src.[Url], src.[AltText], src.[ImageType], src.[DisplayOrder], src.[IsPrimary]);

DELETE FROM [CarImages]
WHERE [CarModelId] = @Rs7ModelId
  AND [Url] NOT IN (SELECT [Url] FROM @Gallery);

-- 4. Upsert active Car3DAsset, MaterialMappings & CameraPresets for RS 7 Sportback
DECLARE @AssetId UNIQUEIDENTIFIER;
SELECT TOP (1) @AssetId = [Id]
FROM [Car3DAssets]
WHERE [CarVariantId] = @Rs7VariantId AND [IsDeleted] = 0
ORDER BY [IsActive] DESC, [Version] DESC;

IF @AssetId IS NULL
BEGIN
    SET @AssetId = '01A24000-4DF9-7A07-9003-A0D100000007';
    INSERT INTO [Car3DAssets] (
        [Id], [CarVariantId], [Version], [AssetName], [GlbPath],
        [FileSizeBytes], [Sha256Checksum], [CompressionType], [FallbackImageUrl],
        [ScaleFactor], [OffsetX], [OffsetY], [OffsetZ], [RotationY],
        [SupportsDoorAnimation], [SupportsHoodAnimation], [SupportsTrunkAnimation],
        [IsPlaceholder], [IsActive], [CreatedAt], [IsDeleted]
    )
    VALUES (
        @AssetId, @Rs7VariantId, 1, N'Audi RS 7 Sportback – 3D Studio (USDZ)', @ModelPath,
        @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
        1, 0, 0, 0, 0,
        1, 0, 0,
        0, 1, SYSUTCDATETIME(), 0
    );
END
ELSE
BEGIN
    UPDATE [Car3DAssets]
    SET [AssetName] = N'Audi RS 7 Sportback – 3D Studio (USDZ)',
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

-- BrakeCaliper strictly targets the 48 solid caliper meshes (excludes 4 RS lettering badges & pads).
-- SeatLeather strictly targets InteriorTillingB (10 honeycomb seat leather inserts across 4 seats).
-- WheelRim is intentionally omitted because Wheel1A combines tire + rim + rotor on a single atlas.
INSERT INTO [MaterialMappings]
    ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
VALUES
    (NEWID(), @AssetId, N'BodyPaint',    N'Paint_Material1_0$',                  1, N'#C10000', N'Metallic', 0.16, 0.72, 1.00),
    (NEWID(), @AssetId, N'BrakeCaliper', N'CallipersCalliperG_ec74c9c1_0$',      1, N'#D71920', N'Glossy',   0.24, 0.35, 0.85),
    (NEWID(), @AssetId, N'SeatLeather',  N'InteriorTillingB_Material1_0$',       1, N'#23252A', N'Matte',    0.72, 0.05, 0.00),
    (NEWID(), @AssetId, N'Taillight',    N'Window_Geo_lodA_.*_red_glass_0$',     1, N'#FF2400', N'Glossy',   0.10, 0.05, 0.90);

DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId;

INSERT INTO [CameraPresets]
    ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
VALUES
    (NEWID(), @AssetId, N'CINEMATIC', N'Điện ảnh',    4.25, 1.52,  4.45,  0.00, 0.58,  0.00, 36.0, N'EXTERIOR', 1),
    (NEWID(), @AssetId, N'FRONT',     N'Phía trước',  0.00, 1.20,  5.15,  0.00, 0.56,  0.00, 38.0, NULL,        2),
    (NEWID(), @AssetId, N'REAR',      N'Phía sau',    0.00, 1.24, -5.15,  0.00, 0.60,  0.00, 38.0, NULL,        3),
    (NEWID(), @AssetId, N'WHEELS',    N'Mâm & Phanh', 2.40, 0.58,  2.08,  0.74, 0.34,  1.35, 32.0, N'WHEELS',   4),
    (NEWID(), @AssetId, N'INTERIOR',  N'Nội thất',    2.05, 1.38, -0.55, -0.10, 0.72,  0.25, 36.0, N'INTERIOR', 5);

-- 5. Archive Audi A8 L ONLY after RS 7 is Published with gallery & 3D asset intact
--    Preserve A8 L CarModel / CarVariant IDs & IsDeleted = 0 so historical references remain intact.
IF EXISTS (
    SELECT 1 FROM [CarModels]
    WHERE [Id] = @Rs7ModelId AND [Status] = N'Published' AND [IsDeleted] = 0
) AND (SELECT COUNT(*) FROM [CarImages] WHERE [CarModelId] = @Rs7ModelId) = 6
  AND EXISTS (SELECT 1 FROM [Car3DAssets] WHERE [Id] = @AssetId AND [IsActive] = 1 AND [IsPlaceholder] = 0)
BEGIN
    UPDATE [CarModels]
    SET [Status] = N'Archived',
        [IsFeatured] = 0,
        [IsNewRelease] = 0,
        [UpdatedAt] = SYSUTCDATETIME()
    WHERE [Slug] = N'audi-a8l' AND [IsDeleted] = 0;

    UPDATE v
    SET v.[Status] = N'Archived',
        v.[UpdatedAt] = SYSUTCDATETIME()
    FROM [CarVariants] v
    INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
    WHERE m.[Slug] = N'audi-a8l' AND v.[IsDeleted] = 0;
END

COMMIT TRANSACTION;

-- Verification output
SELECT [Id], [Slug], [Name], [Status], [LaunchYear], [IsIllustrativeData]
FROM [CarModels]
WHERE [Slug] IN (N'audi-rs7', N'audi-a8l')
ORDER BY [Slug] ASC;

SELECT v.[Id], m.[Slug], v.[Name], v.[TrimCode], v.[BasePrice], v.[DepositAmount], v.[Horsepower], v.[TorqueNm], v.[AccelerationZeroToHundred], v.[TopSpeedKmh], v.[Seats], v.[Doors], v.[Status]
FROM [CarVariants] v
INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
WHERE m.[Slug] IN (N'audi-rs7', N'audi-a8l')
ORDER BY m.[Slug] ASC;

SELECT [DisplayOrder], [ImageType], [IsPrimary], [Url]
FROM [CarImages]
WHERE [CarModelId] = @Rs7ModelId
ORDER BY [DisplayOrder] ASC;

SELECT [Id], [AssetName], [GlbPath], [FileSizeBytes], [SupportsDoorAnimation], [IsPlaceholder], [IsActive]
FROM [Car3DAssets]
WHERE [Id] = @AssetId;

SELECT COUNT(*) AS MaterialMappingCount FROM [MaterialMappings] WHERE [Car3DAssetId] = @AssetId;
SELECT COUNT(*) AS CameraPresetCount FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId;
