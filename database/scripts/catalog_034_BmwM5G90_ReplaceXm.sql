-- =============================================================================
-- AUTO360 Catalog DB — Idempotent BMW M5 G90 Sedan (MY2025, M HYBRID) Integration
-- & Archive BMW XM
-- Database: auto360_catalog_db
-- Safe to re-run multiple times: preserves created M5 G90 IDs & BMW XM
-- historical CarModel / CarVariant IDs (Status = 'Archived', IsDeleted = 0).
-- Official specs source: BMW Group PressClub (The all-new BMW M5 Sedan G90, MY2025):
--   - ICE V8: 4.4L V8 M TwinPower Turbo (S68), 585 HP (430 kW), 750 Nm
--   - Electric motor: 197 HP (145 kW), 280 Nm (450 Nm via pre-gearing stage)
--   - Combined M HYBRID system: 727 HP (535 kW), 1,000 Nm
--   - 0–100 km/h: 3.5s, 250 km/h (305 km/h M Driver's Package), 140 km/h EV top speed
--   - Usable HV battery: 18.6 kWh, WLTP EV range: 67–69 km, AC 11 kW (2h15) / 7.4 kW (3h15)
--   - M xDrive AWD, 8-speed M Steptronic, 5 seats · 4 doors, 5,096 × 1,970 × 1,510 mm
-- Pricing status: Price/deposit not confirmed -> BasePrice = 0, DepositAmount = 0
-- (UI displays "Liên hệ" & gates quotation/deposit).
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @BmwBrandId UNIQUEIDENTIFIER;
DECLARE @SedanBodyTypeId UNIQUEIDENTIFIER;
DECLARE @LuxurySedanSegmentId UNIQUEIDENTIFIER;
DECLARE @HybridFuelTypeId UNIQUEIDENTIFIER;

SELECT @BmwBrandId = [Id] FROM [Brands] WHERE [Slug] = N'bmw' AND [IsDeleted] = 0;
SELECT @SedanBodyTypeId = [Id] FROM [BodyTypes] WHERE [Slug] = N'sedan';
SELECT @LuxurySedanSegmentId = [Id] FROM [Segments] WHERE [Slug] = N'luxury-sedan';
SELECT @HybridFuelTypeId = [Id] FROM [FuelTypes] WHERE [Slug] = N'hybrid';

IF @BmwBrandId IS NULL OR @SedanBodyTypeId IS NULL OR @LuxurySedanSegmentId IS NULL OR @HybridFuelTypeId IS NULL
BEGIN
    RAISERROR(N'Required lookup IDs (BMW / Sedan / Luxury Sedan / Hybrid PHEV) not found in auto360_catalog_db.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

-- Dedicated deterministic GUIDs for BMW M5 G90 (distinct from archived BMW XM IDs)
DECLARE @M5ModelId UNIQUEIDENTIFIER = '01A24000-4DF9-7A0A-9001-B00000000005';
DECLARE @M5VariantId UNIQUEIDENTIFIER = '01A24000-4DF9-7A0A-9002-B00000000005';
DECLARE @M5AssetId UNIQUEIDENTIFIER = '01A24000-4DF9-7A0A-9003-B00000000005';

DECLARE @ExistingModelId UNIQUEIDENTIFIER;
SELECT @ExistingModelId = [Id] FROM [CarModels] WHERE [Slug] = N'bmw-m5-g90' AND [IsDeleted] = 0;
IF @ExistingModelId IS NOT NULL SET @M5ModelId = @ExistingModelId;

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/bmw/m5-g90/exterior-01.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/bmw-m5-g90.usdz';
DECLARE @ModelBytes BIGINT = 10789511;
DECLARE @ModelSha256 NVARCHAR(128) = N'9F69B21EBAF8555C5EFFC2567722ACCE2E60E7ED8E518A1749B4F8910E88ECAC';

-- 1. Upsert CarModel: BMW M5 G90 (Published, MY2025, G90 Sedan)
DECLARE @M5Tagline NVARCHAR(250) = N'Sedan hiệu năng cao M HYBRID 727 HP — kết hợp V8 4.4L tăng áp kép, mô-tơ điện và M xDrive.';
DECLARE @M5Desc NVARCHAR(MAX) =
    N'BMW M5 Sedan thế hệ thứ 7 (G90, đời 2025) đánh dấu cột mốc lần đầu trang bị hệ truyền động Plug-in Hybrid hiệu năng cao M HYBRID theo tài liệu BMW Group PressClub. Hệ thống kết hợp động cơ xăng 4.4L V8 M TwinPower Turbo (S68) cho công suất riêng 585 HP (430 kW) và mô-men xoắn 750 Nm với mô-tơ điện tích hợp trong hộp số M Steptronic 8 cấp đạt 197 HP (145 kW) và 280 Nm (lên tới 450 Nm tại trục sơ cấp qua bộ truyền bánh răng trung gian), tạo tổng công suất toàn hệ thống 727 HP (535 kW) và 1.000 Nm. Xe truyền lực qua hệ dẫn động M xDrive AWD (4WD / 4WD Sport / 2WD) và vi sai Active M Differential, tăng tốc 0–100 km/h trong 3,5 giây và đạt vận tốc tối đa 250 km/h (305 km/h với gói M Driver''s Package). Cụm pin cao áp dung lượng khả dụng 18,6 kWh mang lại tầm vận hành thuần điện 67–69 km (WLTP), vận tốc thuần điện tối đa 140 km/h và hỗ trợ sạc AC tối đa 11 kW (0–100% trong 2 giờ 15 phút; 3 giờ 15 phút ở 7,4 kW). Mô hình 3D chuẩn BMW M5 Sedan G90 hỗ trợ mở đủ 4 cửa sedan, đổi màu sơn thân vỏ, kẹp phanh M Carbon Ceramic và da ghế Merino. Do giá bán và mức đặt cọc chính thức chưa được xác nhận, mẫu xe hiển thị trạng thái Liên hệ để tư vấn trực tiếp tại showroom.';
DECLARE @M5SeoTitle NVARCHAR(200) = N'BMW M5 G90 Sedan M HYBRID 2025 – Thông số, Ảnh & Showroom 3D | AUTO360';
DECLARE @M5SeoDesc NVARCHAR(400) = N'Khám phá BMW M5 G90 Sedan M HYBRID 2025 (4.4L V8 585 HP + mô-tơ điện 197 HP, tổng 727 HP · 1.000 Nm, pin 18,6 kWh chạy điện 67–69 km) kèm Showroom 3D mở 4 cửa tại AUTO360.';

IF NOT EXISTS (SELECT 1 FROM [CarModels] WHERE [Id] = @M5ModelId)
BEGIN
    INSERT INTO [CarModels] (
        [Id], [BrandId], [SegmentId], [BodyTypeId], [Name], [Slug],
        [Tagline], [Description], [LaunchYear], [Status], [IsFeatured], [IsNewRelease],
        [ViewCount], [IsIllustrativeData], [SeoTitle], [SeoDescription],
        [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @M5ModelId, @BmwBrandId, @LuxurySedanSegmentId, @SedanBodyTypeId, N'M5 G90', N'bmw-m5-g90',
        @M5Tagline, @M5Desc, 2025, N'Published', 1, 1,
        0, 0, @M5SeoTitle, @M5SeoDesc,
        SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarModels]
    SET [BrandId] = @BmwBrandId,
        [SegmentId] = @LuxurySedanSegmentId,
        [BodyTypeId] = @SedanBodyTypeId,
        [Name] = N'M5 G90',
        [Slug] = N'bmw-m5-g90',
        [Tagline] = @M5Tagline,
        [Description] = @M5Desc,
        [LaunchYear] = 2025,
        [Status] = N'Published',
        [IsFeatured] = 1,
        [IsNewRelease] = 1,
        [IsDeleted] = 0,
        [IsIllustrativeData] = 0,
        [SeoTitle] = @M5SeoTitle,
        [SeoDescription] = @M5SeoDesc,
        [UpdatedAt] = SYSUTCDATETIME()
    WHERE [Id] = @M5ModelId;
END

-- 2. Upsert CarVariant: M HYBRID Sedan (727 HP, 1000 Nm, 3.5s, 250 km/h, 5 seats · 4 doors, BasePrice/Deposit = 0 -> Liên hệ)
DECLARE @ExistingVariantId UNIQUEIDENTIFIER;
SELECT @ExistingVariantId = [Id] FROM [CarVariants] WHERE [CarModelId] = @M5ModelId AND [Slug] = N'bmw-m5-g90-m-hybrid-sedan' AND [IsDeleted] = 0;
IF @ExistingVariantId IS NOT NULL SET @M5VariantId = @ExistingVariantId;

IF NOT EXISTS (SELECT 1 FROM [CarVariants] WHERE [Id] = @M5VariantId)
BEGIN
    INSERT INTO [CarVariants] (
        [Id], [CarModelId], [FuelTypeId], [Name], [Slug], [TrimCode], [ModelYear],
        [BasePrice], [DepositAmount], [Seats], [Doors], [Horsepower], [TorqueNm],
        [AccelerationZeroToHundred], [TopSpeedKmh], [Drivetrain], [Transmission],
        [Status], [IsDefaultVariant], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @M5VariantId, @M5ModelId, @HybridFuelTypeId,
        N'M HYBRID Sedan', N'bmw-m5-g90-m-hybrid-sedan', N'BMW-M5-G90-2025', 2025,
        0.00, 0.00, 5, 4, 727, 1000,
        3.50, 250, N'M xDrive AWD', N'M Steptronic 8 cấp',
        N'Published', 1, SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarVariants]
    SET [FuelTypeId] = @HybridFuelTypeId,
        [Name] = N'M HYBRID Sedan',
        [Slug] = N'bmw-m5-g90-m-hybrid-sedan',
        [TrimCode] = N'BMW-M5-G90-2025',
        [ModelYear] = 2025,
        [BasePrice] = 0.00,
        [DepositAmount] = 0.00,
        [Seats] = 5,
        [Doors] = 4,
        [Horsepower] = 727,
        [TorqueNm] = 1000,
        [AccelerationZeroToHundred] = 3.50,
        [TopSpeedKmh] = 250,
        [Drivetrain] = N'M xDrive AWD',
        [Transmission] = N'M Steptronic 8 cấp',
        [IsDefaultVariant] = 1,
        [Status] = N'Published',
        [UpdatedAt] = SYSUTCDATETIME(),
        [IsDeleted] = 0
    WHERE [Id] = @M5VariantId;
END

-- 2B. Upsert CarSpecifications (BMW Group PressClub G90 M HYBRID breakdown: ICE V8 vs system, battery, EV range, AC charging)
DELETE FROM [CarSpecifications] WHERE [CarVariantId] = @M5VariantId;

INSERT INTO [CarSpecifications] ([Id], [CarVariantId], [Category], [SpecKey], [SpecLabel], [SpecValue], [Unit], [DisplayOrder]) VALUES
(NEWID(), @M5VariantId, N'Hệ truyền động M HYBRID', N'engine',             N'Động cơ xăng (ICE)',                 N'4.4L V8 M TwinPower Turbo (S68)',                              NULL,   1),
(NEWID(), @M5VariantId, N'Hệ truyền động M HYBRID', N'ice_output',         N'Công suất động cơ xăng V8',           N'585 HP (430 kW) · 750 Nm',                                     NULL,   2),
(NEWID(), @M5VariantId, N'Hệ truyền động M HYBRID', N'electric_motor',     N'Mô-tơ điện tích hợp',                 N'197 HP (145 kW) · 280 Nm (450 Nm qua bánh răng trung gian)',   NULL,   3),
(NEWID(), @M5VariantId, N'Hệ truyền động M HYBRID', N'system_output',      N'Công suất toàn hệ thống M HYBRID',    N'727 HP (535 kW) · 1.000 Nm',                                   NULL,   4),
(NEWID(), @M5VariantId, N'Hiệu năng',               N'power',              N'Công suất cực đại',                  N'727',                                                          N'HP',  5),
(NEWID(), @M5VariantId, N'Hiệu năng',               N'torque',             N'Mô-men xoắn cực đại',                 N'1000',                                                         N'Nm',  6),
(NEWID(), @M5VariantId, N'Hiệu năng',               N'accel',              N'Tăng tốc 0–100 km/h',                 N'3.5',                                                          N'giây', 7),
(NEWID(), @M5VariantId, N'Hiệu năng',               N'top_speed',          N'Vận tốc tối đa',                     N'250 (305 với M Driver''s Package)',                            N'km/h', 8),
(NEWID(), @M5VariantId, N'Truyền động',             N'drivetrain',         N'Hệ dẫn động',                        N'M xDrive AWD (4WD / 4WD Sport / 2WD)',                         NULL,   9),
(NEWID(), @M5VariantId, N'Truyền động',             N'transmission',       N'Hộp số',                             N'M Steptronic 8 cấp',                                           NULL,   10),
(NEWID(), @M5VariantId, N'Pin & Sạc M HYBRID',      N'battery_capacity',   N'Dung lượng pin cao áp (khả dụng)',    N'18,6',                                                         N'kWh', 11),
(NEWID(), @M5VariantId, N'Pin & Sạc M HYBRID',      N'electric_range',     N'Tầm vận hành thuần điện (WLTP)',     N'67–69',                                                        N'km',  12),
(NEWID(), @M5VariantId, N'Pin & Sạc M HYBRID',      N'electric_top_speed', N'Vận tốc tối đa thuần điện',          N'140',                                                          N'km/h', 13),
(NEWID(), @M5VariantId, N'Pin & Sạc M HYBRID',      N'ac_charging',        N'Công suất sạc AC tối đa',            N'11 kW (tiêu chuẩn theo thị trường / hỗ trợ 7,4 kW)',            NULL,   14),
(NEWID(), @M5VariantId, N'Pin & Sạc M HYBRID',      N'charging_time',      N'Thời gian sạc AC (0–100%)',          N'2 giờ 15 phút (11 kW) · 3 giờ 15 phút (7,4 kW)',                NULL,   15),
(NEWID(), @M5VariantId, N'Kích thước',              N'dimensions',         N'Dài × Rộng × Cao',                   N'5.096 × 1.970 × 1.510',                                        N'mm',  16),
(NEWID(), @M5VariantId, N'Kích thước',              N'wheelbase',          N'Chiều dài cơ sở',                    N'3.006',                                                        N'mm',  17);

-- 3. Sync 5 official BMW M5 G90 gallery photos idempotently
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/bmw/m5-g90/exterior-01.webp', N'BMW M5 G90 Sedan – góc trước 3/4 màu Xám Frozen Deep Grey với lưới tản nhiệt Iconic Glow, mâm đen và phanh gốm M Carbon vàng'),
(2, N'Exterior', 0, N'/storage/images/bmw/m5-g90/exterior-02.webp', N'BMW M5 G90 Sedan – dáng thân xe nhìn ngang vận hành với nắp cổng sạc M HYBRID bên hông trước và phanh gốm M Carbon'),
(3, N'Exterior', 0, N'/storage/images/bmw/m5-g90/exterior-03.webp', N'BMW M5 G90 Sedan – cận cảnh đuôi xe màu Vàng BMW Individual Speed Yellow với logo M5 đen, cánh gió sau và cụm đèn hậu LED mảnh'),
(4, N'Interior', 0, N'/storage/images/bmw/m5-g90/interior-01.webp', N'BMW M5 G90 Sedan – khoang lái với vô-lăng M đáy phẳng đánh dấu đỏ 12 giờ, lẫy M1/M2 đỏ, màn hình cong BMW Curved Display OS 8.5 và Interaction Bar'),
(5, N'Interior', 0, N'/storage/images/bmw/m5-g90/interior-02.webp', N'BMW M5 G90 Sedan – góc nhìn người lái hiển thị đồ họa hệ truyền động M HYBRID, ốp carbon M và cụm điều khiển trung tâm M');

MERGE [CarImages] AS target
USING @Gallery AS src
   ON target.[CarModelId] = @M5ModelId AND target.[Url] = src.[Url]
WHEN MATCHED THEN
    UPDATE SET
        target.[CarVariantId] = NULL,
        target.[AltText] = src.[AltText],
        target.[ImageType] = src.[ImageType],
        target.[DisplayOrder] = src.[DisplayOrder],
        target.[IsPrimary] = src.[IsPrimary]
WHEN NOT MATCHED THEN
    INSERT ([Id], [CarModelId], [CarVariantId], [Url], [AltText], [ImageType], [DisplayOrder], [IsPrimary])
    VALUES (NEWID(), @M5ModelId, NULL, src.[Url], src.[AltText], src.[ImageType], src.[DisplayOrder], src.[IsPrimary]);

DELETE FROM [CarImages]
WHERE [CarModelId] = @M5ModelId
  AND [Url] NOT IN (SELECT [Url] FROM @Gallery);

-- 4. Upsert Car3DAsset, MaterialMappings & CameraPresets for BMW M5 G90 Sedan
DECLARE @ExistingAssetId UNIQUEIDENTIFIER;
SELECT TOP (1) @ExistingAssetId = [Id]
FROM [Car3DAssets]
WHERE [CarVariantId] = @M5VariantId AND [IsDeleted] = 0
ORDER BY [IsActive] DESC, [Version] DESC;
IF @ExistingAssetId IS NOT NULL SET @M5AssetId = @ExistingAssetId;

IF NOT EXISTS (SELECT 1 FROM [Car3DAssets] WHERE [Id] = @M5AssetId)
BEGIN
    INSERT INTO [Car3DAssets]
        ([Id], [CarVariantId], [Version], [AssetName], [GlbPath], [FileSizeBytes], [Sha256Checksum],
         [CompressionType], [FallbackImageUrl], [ScaleFactor], [OffsetX], [OffsetY], [OffsetZ], [RotationY],
         [SupportsDoorAnimation], [SupportsHoodAnimation], [SupportsTrunkAnimation],
         [IsPlaceholder], [IsActive], [CreatedAt], [IsDeleted])
    VALUES
        (@M5AssetId, @M5VariantId, 1, N'BMW M5 Sedan (G90) 2025 – 3D Studio (USDZ)',
         @ModelPath, @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
         1, 0, 0, 0, 0,
         1, 0, 0,
         0, 1, SYSUTCDATETIME(), 0);
END
ELSE
BEGIN
    UPDATE [Car3DAssets]
    SET [AssetName] = N'BMW M5 Sedan (G90) 2025 – 3D Studio (USDZ)',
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
        [IsActive] = 1,
        [IsDeleted] = 0
    WHERE [Id] = @M5AssetId;
END

DELETE FROM [MaterialMappings] WHERE [Car3DAssetId] = @M5AssetId;

-- BodyPaint targets Paint_Material1_0$ (pure untextured Isle of Man Green Metallic #00704F).
-- BrakeCaliper strictly targets the 460 isolated caliper body meshes (CallipersCalliperA_Zone_Material1_0$).
-- SeatLeather targets InteriorTillingColourZone_7b4ea15 & InteriorTillingA_Material1_0$ (all front/rear seats).
-- WheelRim intentionally omitted because Wheel1A_3D_3DWheel2A_Material1 combines tire + rotor + wheel.
INSERT INTO [MaterialMappings]
    ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
VALUES
    (NEWID(), @M5AssetId, N'BodyPaint',    N'Paint_Material1_0$',                                           1, N'#00704F', N'Metallic', 0.15, 0.42, 1.00),
    (NEWID(), @M5AssetId, N'BrakeCaliper', N'CallipersCalliperA_Zone_Material1_0$',                         1, N'#D4A017', N'Glossy',   0.24, 0.38, 0.85),
    (NEWID(), @M5AssetId, N'SeatLeather',  N'InteriorTilling(?:ColourZone_7b4ea15|A_Material1)_0$',          1, N'#1F2228', N'Matte',    0.62, 0.05, 0.00),
    (NEWID(), @M5AssetId, N'Taillight',    N'Window_Geo_lodA_.*_red_glass_0$',                              1, N'#FF2400', N'Glossy',   0.10, 0.05, 0.90);

DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @M5AssetId;

INSERT INTO [CameraPresets]
    ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
VALUES
    (NEWID(), @M5AssetId, N'CINEMATIC', N'Điện ảnh',    4.25, 1.50,  4.40,  0.00, 0.60,  0.00, 36.0, N'EXTERIOR', 1),
    (NEWID(), @M5AssetId, N'FRONT',     N'Phía trước',  0.00, 1.16,  5.15,  0.00, 0.58,  0.00, 38.0, NULL,        2),
    (NEWID(), @M5AssetId, N'REAR',      N'Phía sau',    0.00, 1.24, -5.15,  0.00, 0.60,  0.00, 38.0, NULL,        3),
    (NEWID(), @M5AssetId, N'WHEELS',    N'Mâm & Phanh', 2.92, 0.62,  2.20,  0.75, 0.33,  1.39, 32.0, N'WHEELS',   4),
    (NEWID(), @M5AssetId, N'INTERIOR',  N'Nội thất',    2.10, 1.40, -0.45, -0.10, 0.76,  0.25, 36.0, N'INTERIOR', 5);

-- 5. Archive BMW XM ONLY after BMW M5 G90 is Published with gallery & 3D asset intact
--    Preserve BMW XM CarModel / CarVariant IDs & IsDeleted = 0 so historical references remain intact.
IF EXISTS (SELECT 1 FROM [CarModels] WHERE [Id] = @M5ModelId AND [Status] = N'Published')
   AND EXISTS (SELECT 1 FROM [CarImages] WHERE [CarModelId] = @M5ModelId)
   AND EXISTS (SELECT 1 FROM [Car3DAssets] WHERE [Id] = @M5AssetId AND [IsActive] = 1 AND [IsPlaceholder] = 0)
BEGIN
    UPDATE [CarModels]
    SET [Status] = N'Archived',
        [IsFeatured] = 0
    WHERE [Slug] = N'bmw-xm' AND [IsDeleted] = 0;

    UPDATE v
    SET v.[Status] = N'Archived'
    FROM [CarVariants] v
    INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
    WHERE m.[Slug] = N'bmw-xm' AND v.[IsDeleted] = 0;
END

COMMIT TRANSACTION;

-- Verification queries
SELECT [Id], [Slug], [Name], [Status], [LaunchYear], [IsIllustrativeData]
FROM [CarModels]
WHERE [Slug] IN (N'bmw-m5-g90', N'bmw-xm', N'bmw-m2', N'bmw-m4-competition')
ORDER BY [Slug];

SELECT v.[Id], m.[Slug], v.[Name], v.[TrimCode], v.[BasePrice], v.[DepositAmount], v.[Horsepower], v.[TorqueNm], v.[AccelerationZeroToHundred], v.[TopSpeedKmh], v.[Seats], v.[Doors], v.[Drivetrain], v.[Transmission], v.[Status]
FROM [CarVariants] v
INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
WHERE m.[Slug] IN (N'bmw-m5-g90', N'bmw-xm')
ORDER BY m.[Slug];

SELECT [DisplayOrder], [ImageType], [IsPrimary], [Url]
FROM [CarImages]
WHERE [CarModelId] = @M5ModelId
ORDER BY [DisplayOrder];

SELECT [Id], [AssetName], [GlbPath], [FileSizeBytes], [SupportsDoorAnimation], [IsPlaceholder], [IsActive]
FROM [Car3DAssets]
WHERE [Id] = @M5AssetId;

SELECT COUNT(1) AS [MaterialMappingCount] FROM [MaterialMappings] WHERE [Car3DAssetId] = @M5AssetId;
SELECT COUNT(1) AS [CameraPresetCount] FROM [CameraPresets] WHERE [Car3DAssetId] = @M5AssetId;
SELECT COUNT(1) AS [SpecCount] FROM [CarSpecifications] WHERE [CarVariantId] = @M5VariantId;
