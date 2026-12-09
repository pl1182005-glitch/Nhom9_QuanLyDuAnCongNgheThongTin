-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Mercedes-AMG G 63 (W465, MY2025, 48V Mild Hybrid)
-- Integration & Archive Mercedes-Benz G 580 EQ
-- Database: auto360_catalog_db
-- Safe to re-run multiple times: preserves created G 63 IDs & G 580 EQ
-- historical CarModel / CarVariant IDs (Status = 'Archived', IsDeleted = 0).
-- Official specs source: Mercedes-Benz Media (The new Mercedes-AMG G 63 W465, MY2025):
--   - Engine: Handcrafted AMG 4.0L V8 Biturbo (M177, 3,982 cc), 585 HP (430 kW) @ 6,000 rpm,
--     850 Nm @ 2,500–3,500 rpm
--   - 48V Mild Hybrid (ISG): +20 HP (15 kW) & +200 Nm temporary boost
--   - Transmission & Drivetrain: AMG SPEEDSHIFT TCT 9G, 4MATIC AWD (40:60) + 3x 100% diff locks
--   - Performance: 0–100 km/h 4.4s (4.3s w/ AMG Performance Package), 220 km/h (240 km/h opt.)
--   - Off-road & Dimensions: 241 mm ground clearance, 700 mm fording, 4,873 x 1,984 x 1,966 mm,
--     2,890 mm wheelbase, 5 seats · 5 doors
-- Pricing status: Price/deposit not confirmed -> BasePrice = 0, DepositAmount = 0
-- (UI displays "Liên hệ" & gates quotation/deposit).
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @MercedesBrandId UNIQUEIDENTIFIER;
DECLARE @SuvBodyTypeId UNIQUEIDENTIFIER;
DECLARE @LuxurySuvSegmentId UNIQUEIDENTIFIER;
DECLARE @MildHybridFuelTypeId UNIQUEIDENTIFIER;

SELECT @MercedesBrandId = [Id] FROM [Brands] WHERE [Slug] = N'mercedes-benz' AND [IsDeleted] = 0;
SELECT @SuvBodyTypeId = [Id] FROM [BodyTypes] WHERE [Slug] = N'suv';
SELECT @LuxurySuvSegmentId = [Id] FROM [Segments] WHERE [Slug] = N'luxury-suv';
SELECT @MildHybridFuelTypeId = [Id] FROM [FuelTypes] WHERE [Slug] = N'mild-hybrid';

IF @MercedesBrandId IS NULL OR @SuvBodyTypeId IS NULL OR @LuxurySuvSegmentId IS NULL OR @MildHybridFuelTypeId IS NULL
BEGIN
    RAISERROR(N'Required lookup IDs (Mercedes-Benz / SUV / Luxury SUV / Mild Hybrid) not found in auto360_catalog_db.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

-- Dedicated deterministic GUIDs for Mercedes-AMG G 63 W465 (distinct from archived G 580 EQ IDs)
DECLARE @G63ModelId UNIQUEIDENTIFIER = '01A24000-4DF9-7A0B-9001-3E0000000063';
DECLARE @G63VariantId UNIQUEIDENTIFIER = '01A24000-4DF9-7A0B-9002-3E0000000063';
DECLARE @G63AssetId UNIQUEIDENTIFIER = '01A24000-4DF9-7A0B-9003-3E0000000063';

DECLARE @ExistingModelId UNIQUEIDENTIFIER;
SELECT @ExistingModelId = [Id] FROM [CarModels] WHERE [Slug] = N'mercedes-amg-g63' AND [IsDeleted] = 0;
IF @ExistingModelId IS NOT NULL SET @G63ModelId = @ExistingModelId;

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/mercedes-benz/g63/exterior-01.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/mercedes-amg-g63.usdz';
DECLARE @ModelBytes BIGINT = 3530272;
DECLARE @ModelSha256 NVARCHAR(128) = N'EE45E571CAC1406752D2EEDE0F8EE25C9FCB6D2E15F6EEF0BBD31144F3A5E5D9';

-- 1. Upsert CarModel: Mercedes-AMG G 63 (Published, W465, MY2025)
DECLARE @G63Tagline NVARCHAR(250) = N'Biểu tượng địa hình hiệu năng cao V8 4.0L Biturbo 585 HP, Mild Hybrid 48V và 3 khóa vi sai 100%.';
DECLARE @G63Desc NVARCHAR(MAX) =
    N'Mercedes-AMG G 63 thế hệ W465 (đời 2025) theo công bố Mercedes-Benz Media kết hợp động cơ V8 4.0L Biturbo lắp ráp thủ công AMG (M177, 3.982 cc) sản sinh 585 HP (430 kW) tại 6.000 vòng/phút và mô-men xoắn cực đại 850 Nm tại 2.500–3.500 vòng/phút cùng công nghệ Mild Hybrid 48V với máy phát khởi động tích hợp (ISG) bổ trợ tức thời +20 HP (15 kW) và +200 Nm khi tăng tốc. Sức mạnh truyền qua hộp số AMG SPEEDSHIFT TCT 9G và hệ dẫn động 4MATIC phân bổ mô-men xoắn 40:60 với 3 khóa vi sai 100%, giúp xe tăng tốc 0–100 km/h trong 4,4 giây (4,3 giây với gói AMG Performance Package) và đạt vận tốc tối đa 220 km/h (240 km/h với gói AMG Performance Package), đồng thời giữ nguyên khả năng vận hành off-road với khoảng sáng gầm 241 mm và khả năng lội nước 700 mm. Mô hình 3D chuẩn W465 hỗ trợ mở 2 cửa trước, tùy biến màu sơn thân xe, kẹp phanh AMG và hoàn thiện mâm hợp kim đa chấu (cửa sau và cửa hậu giữ cố định do kết cấu vỏ liền khối của mô hình). Do giá bán và mức đặt cọc chính thức chưa được xác nhận, mẫu xe hiển thị trạng thái Liên hệ để tư vấn trực tiếp tại showroom.';
DECLARE @G63SeoTitle NVARCHAR(200) = N'Mercedes-AMG G 63 (W465) 2025 – Thông số, Ảnh & Showroom 3D | AUTO360';
DECLARE @G63SeoDesc NVARCHAR(400) = N'Khám phá Mercedes-AMG G 63 W465 đời 2025 (V8 4.0L Biturbo 585 HP · 850 Nm, Mild Hybrid 48V +20 HP/+200 Nm, 3 khóa vi sai 100%) kèm Showroom 3D tương tác tại AUTO360.';

IF NOT EXISTS (SELECT 1 FROM [CarModels] WHERE [Id] = @G63ModelId)
BEGIN
    INSERT INTO [CarModels] (
        [Id], [BrandId], [SegmentId], [BodyTypeId], [Name], [Slug],
        [Tagline], [Description], [LaunchYear], [Status], [IsFeatured], [IsNewRelease],
        [ViewCount], [IsIllustrativeData], [SeoTitle], [SeoDescription],
        [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @G63ModelId, @MercedesBrandId, @LuxurySuvSegmentId, @SuvBodyTypeId, N'AMG G 63', N'mercedes-amg-g63',
        @G63Tagline, @G63Desc, 2025, N'Published', 1, 1,
        0, 0, @G63SeoTitle, @G63SeoDesc,
        SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarModels]
    SET [BrandId] = @MercedesBrandId,
        [SegmentId] = @LuxurySuvSegmentId,
        [BodyTypeId] = @SuvBodyTypeId,
        [Name] = N'AMG G 63',
        [Slug] = N'mercedes-amg-g63',
        [Tagline] = @G63Tagline,
        [Description] = @G63Desc,
        [LaunchYear] = 2025,
        [Status] = N'Published',
        [IsFeatured] = 1,
        [IsNewRelease] = 1,
        [IsDeleted] = 0,
        [IsIllustrativeData] = 0,
        [SeoTitle] = @G63SeoTitle,
        [SeoDescription] = @G63SeoDesc,
        [UpdatedAt] = SYSUTCDATETIME()
    WHERE [Id] = @G63ModelId;
END

-- 2. Upsert CarVariant: W465 4MATIC (585 HP, 850 Nm, 4.4s, 220 km/h, 5 seats · 5 doors, BasePrice/Deposit = 0 -> Liên hệ)
DECLARE @ExistingVariantId UNIQUEIDENTIFIER;
SELECT @ExistingVariantId = [Id] FROM [CarVariants] WHERE [CarModelId] = @G63ModelId AND [Slug] = N'mercedes-amg-g63-w465-4matic' AND [IsDeleted] = 0;
IF @ExistingVariantId IS NOT NULL SET @G63VariantId = @ExistingVariantId;

IF NOT EXISTS (SELECT 1 FROM [CarVariants] WHERE [Id] = @G63VariantId)
BEGIN
    INSERT INTO [CarVariants] (
        [Id], [CarModelId], [FuelTypeId], [Name], [Slug], [TrimCode], [ModelYear],
        [BasePrice], [DepositAmount], [Seats], [Doors], [Horsepower], [TorqueNm],
        [AccelerationZeroToHundred], [TopSpeedKmh], [Drivetrain], [Transmission],
        [Status], [IsDefaultVariant], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @G63VariantId, @G63ModelId, @MildHybridFuelTypeId,
        N'W465 4MATIC', N'mercedes-amg-g63-w465-4matic', N'MB-G63-W465-2025', 2025,
        0.00, 0.00, 5, 5, 585, 850,
        4.40, 220, N'4MATIC AWD', N'AMG SPEEDSHIFT TCT 9G',
        N'Published', 1, SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarVariants]
    SET [FuelTypeId] = @MildHybridFuelTypeId,
        [Name] = N'W465 4MATIC',
        [Slug] = N'mercedes-amg-g63-w465-4matic',
        [TrimCode] = N'MB-G63-W465-2025',
        [ModelYear] = 2025,
        [BasePrice] = 0.00,
        [DepositAmount] = 0.00,
        [Seats] = 5,
        [Doors] = 5,
        [Horsepower] = 585,
        [TorqueNm] = 850,
        [AccelerationZeroToHundred] = 4.40,
        [TopSpeedKmh] = 220,
        [Drivetrain] = N'4MATIC AWD',
        [Transmission] = N'AMG SPEEDSHIFT TCT 9G',
        [IsDefaultVariant] = 1,
        [Status] = N'Published',
        [UpdatedAt] = SYSUTCDATETIME(),
        [IsDeleted] = 0
    WHERE [Id] = @G63VariantId;
END

-- 2B. Upsert CarSpecifications (Official Mercedes-Benz Media W465 G 63 specs — zero BEV/battery/charging specs)
DELETE FROM [CarSpecifications] WHERE [CarVariantId] = @G63VariantId;

INSERT INTO [CarSpecifications] ([Id], [CarVariantId], [Category], [SpecKey], [SpecLabel], [SpecValue], [Unit], [DisplayOrder]) VALUES
(NEWID(), @G63VariantId, N'Động cơ & Mild Hybrid 48V', N'engine',           N'Động cơ',                              N'4.0L V8 Biturbo thủ công AMG (M177, 3.982 cc)',        NULL,   1),
(NEWID(), @G63VariantId, N'Động cơ & Mild Hybrid 48V', N'mild_hybrid_isg',  N'Hệ thống Mild Hybrid 48V (ISG)',       N'Bổ trợ tức thời +20 HP (15 kW) & +200 Nm',             NULL,   2),
(NEWID(), @G63VariantId, N'Hiệu năng',                 N'power',            N'Công suất cực đại',                   N'585',                                                  N'HP',  3),
(NEWID(), @G63VariantId, N'Hiệu năng',                 N'torque',           N'Mô-men xoắn cực đại',                  N'850',                                                  N'Nm',  4),
(NEWID(), @G63VariantId, N'Hiệu năng',                 N'accel',            N'Tăng tốc 0–100 km/h',                  N'4.4',                                                  N'giây', 5),
(NEWID(), @G63VariantId, N'Hiệu năng',                 N'accel_perf_pkg',   N'0–100 km/h (AMG Performance Package)',  N'4.3',                                                  N'giây', 6),
(NEWID(), @G63VariantId, N'Hiệu năng',                 N'top_speed',        N'Vận tốc tối đa',                      N'220 (240 với AMG Performance Package)',                N'km/h', 7),
(NEWID(), @G63VariantId, N'Truyền động & Địa hình',    N'drivetrain',       N'Hệ dẫn động',                         N'4MATIC AWD (phân bổ 40:60) · 3 khóa vi sai 100%',      NULL,   8),
(NEWID(), @G63VariantId, N'Truyền động & Địa hình',    N'transmission',     N'Hộp số',                              N'AMG SPEEDSHIFT TCT 9G',                                NULL,   9),
(NEWID(), @G63VariantId, N'Truyền động & Địa hình',    N'ground_clearance', N'Khoảng sáng gầm / Lội nước',          N'241 mm · Lội nước tối đa 700 mm',                      NULL,   10),
(NEWID(), @G63VariantId, N'Kích thước',                N'dimensions',       N'Dài × Rộng × Cao',                    N'4.873 × 1.984 × 1.966',                                N'mm',  11),
(NEWID(), @G63VariantId, N'Kích thước',                N'wheelbase',        N'Chiều dài cơ sở',                     N'2.890',                                                N'mm',  12);

-- 3. Sync 5 official Mercedes-AMG G 63 gallery photos idempotently
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/mercedes-benz/g63/exterior-01.webp', N'Mercedes-AMG G 63 W465 – góc trước 3/4 trong studio với gói AMG Offroad Package Pro, lưới tản nhiệt nan dọc và giá nóc địa hình'),
(2, N'Exterior', 0, N'/storage/images/mercedes-benz/g63/exterior-02.webp', N'Mercedes-AMG G 63 W465 – dáng thân xe nhìn ngang màu Xanh MANUFAKTUR Hyper Blue Magno, ống xả kép bên hông và mâm rèn 22 inch'),
(3, N'Exterior', 0, N'/storage/images/mercedes-benz/g63/exterior-03.webp', N'Mercedes-AMG G 63 W465 – góc nhìn từ phía sau với ốp bánh dự phòng sợi Carbon gói Exterior Carbon-Fibre và đèn hậu LED W465'),
(4, N'Interior', 0, N'/storage/images/mercedes-benz/g63/interior-01.webp', N'Mercedes-AMG G 63 W465 – khoang cabin với ghế da Nappa đục lỗ AMG, màn hình đôi MBUX, vô-lăng AMG và tay nắm bảng táp-lô đặc trưng'),
(5, N'Exterior', 0, N'/storage/images/mercedes-benz/g63/exterior-04.webp', N'Mercedes-AMG G 63 W465 – cận cảnh mâm hợp kim rèn AMG 22 inch nan chữ thập, đĩa phanh đục lỗ, huy hiệu V8 BITURBO và ống xả bên hông');

MERGE [CarImages] AS target
USING @Gallery AS src
   ON target.[CarModelId] = @G63ModelId AND target.[Url] = src.[Url]
WHEN MATCHED THEN
    UPDATE SET
        target.[CarVariantId] = NULL,
        target.[AltText] = src.[AltText],
        target.[ImageType] = src.[ImageType],
        target.[DisplayOrder] = src.[DisplayOrder],
        target.[IsPrimary] = src.[IsPrimary]
WHEN NOT MATCHED THEN
    INSERT ([Id], [CarModelId], [CarVariantId], [Url], [AltText], [ImageType], [DisplayOrder], [IsPrimary])
    VALUES (NEWID(), @G63ModelId, NULL, src.[Url], src.[AltText], src.[ImageType], src.[DisplayOrder], src.[IsPrimary]);

DELETE FROM [CarImages]
WHERE [CarModelId] = @G63ModelId
  AND [Url] NOT IN (SELECT [Url] FROM @Gallery);

-- 4. Upsert Car3DAsset, MaterialMappings & CameraPresets for Mercedes-AMG G 63 W465
DECLARE @ExistingAssetId UNIQUEIDENTIFIER;
SELECT TOP (1) @ExistingAssetId = [Id]
FROM [Car3DAssets]
WHERE [CarVariantId] = @G63VariantId AND [IsDeleted] = 0
ORDER BY [IsActive] DESC, [Version] DESC;
IF @ExistingAssetId IS NOT NULL SET @G63AssetId = @ExistingAssetId;

IF NOT EXISTS (SELECT 1 FROM [Car3DAssets] WHERE [Id] = @G63AssetId)
BEGIN
    INSERT INTO [Car3DAssets]
        ([Id], [CarVariantId], [Version], [AssetName], [GlbPath], [FileSizeBytes], [Sha256Checksum],
         [CompressionType], [FallbackImageUrl], [ScaleFactor], [OffsetX], [OffsetY], [OffsetZ], [RotationY],
         [SupportsDoorAnimation], [SupportsHoodAnimation], [SupportsTrunkAnimation],
         [IsPlaceholder], [IsActive], [CreatedAt], [IsDeleted])
    VALUES
        (@G63AssetId, @G63VariantId, 1, N'Mercedes-AMG G 63 (W465) 2025 – 3D Studio (USDZ)',
         @ModelPath, @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
         1, 0, 0, 0, 0,
         1, 0, 0,
         0, 1, SYSUTCDATETIME(), 0);
END
ELSE
BEGIN
    UPDATE [Car3DAssets]
    SET [AssetName] = N'Mercedes-AMG G 63 (W465) 2025 – 3D Studio (USDZ)',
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
    WHERE [Id] = @G63AssetId;
END

DELETE FROM [MaterialMappings] WHERE [Car3DAssetId] = @G63AssetId;

-- BodyPaint targets M_MAT_CarPaint_010_0$ (pure untextured Hyper Blue Metallic #0095E4 across body & doors).
-- BrakeCaliper targets M_MAT_Tire_Brake1_0$ (4 isolated SM_Brake_FL/FR/RL/RR calipers, separate from rotors).
-- WheelRim targets M_MAT_Tire_Hub1_0$ (4 isolated SM_Hub_L/R alloy wheel hubs, separate from tires & rotors).
-- SeatLeather intentionally omitted because G 63 interior seats are merged inside M_D_Body_33_M_MAT_Details_MAT1_0.
INSERT INTO [MaterialMappings]
    ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
VALUES
    (NEWID(), @G63AssetId, N'BodyPaint',    N'M_MAT_CarPaint_010_0$',  1, N'#0095E4', N'Metallic', 0.22, 0.44, 1.00),
    (NEWID(), @G63AssetId, N'BrakeCaliper', N'M_MAT_Tire_Brake1_0$',   1, N'#D71920', N'Glossy',   0.24, 0.36, 0.85),
    (NEWID(), @G63AssetId, N'WheelRim',     N'M_MAT_Tire_Hub1_0$',     1, N'#C2C6CD', N'Metallic', 0.28, 0.82, 0.40);

DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @G63AssetId;

INSERT INTO [CameraPresets]
    ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
VALUES
    (NEWID(), @G63AssetId, N'CINEMATIC', N'Điện ảnh',    4.55, 1.82,  4.65,  0.00, 0.84,  0.00, 37.0, N'EXTERIOR', 1),
    (NEWID(), @G63AssetId, N'FRONT',     N'Phía trước',  0.00, 1.42,  5.45,  0.00, 0.86,  0.00, 38.0, NULL,        2),
    (NEWID(), @G63AssetId, N'REAR',      N'Phía sau',    0.00, 1.48, -5.45,  0.00, 0.88,  0.00, 38.0, NULL,        3),
    (NEWID(), @G63AssetId, N'WHEELS',    N'Mâm & Phanh', 2.96, 0.72,  2.24,  0.79, 0.38,  1.43, 32.0, N'WHEELS',   4),
    (NEWID(), @G63AssetId, N'INTERIOR',  N'Nội thất',    2.28, 1.72, -0.35,  0.00, 1.05,  0.32, 38.0, N'INTERIOR', 5);

-- 5. Archive Mercedes-Benz G 580 EQ ONLY after Mercedes-AMG G 63 is Published with gallery & 3D asset intact.
--    Preserve G 580 EQ CarModel / CarVariant IDs, Name = 'G 580 EQ', and IsDeleted = 0 so historical references remain intact.
IF EXISTS (SELECT 1 FROM [CarModels] WHERE [Id] = @G63ModelId AND [Status] = N'Published')
   AND EXISTS (SELECT 1 FROM [CarImages] WHERE [CarModelId] = @G63ModelId)
   AND EXISTS (SELECT 1 FROM [Car3DAssets] WHERE [Id] = @G63AssetId AND [IsActive] = 1 AND [IsPlaceholder] = 0)
BEGIN
    UPDATE [CarModels]
    SET [Status] = N'Archived',
        [IsFeatured] = 0
    WHERE [Slug] = N'mercedes-g580-eq' AND [IsDeleted] = 0;

    UPDATE v
    SET v.[Status] = N'Archived'
    FROM [CarVariants] v
    INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
    WHERE m.[Slug] = N'mercedes-g580-eq' AND v.[IsDeleted] = 0;
END

COMMIT TRANSACTION;

-- Verification queries
SELECT [Id], [Slug], [Name], [Status], [LaunchYear], [IsIllustrativeData]
FROM [CarModels]
WHERE [Slug] IN (N'mercedes-amg-g63', N'mercedes-g580-eq', N'mercedes-amg-gt-coupe', N'mercedes-maybach-s680')
ORDER BY [Slug];

SELECT v.[Id], m.[Slug], v.[Name], v.[TrimCode], v.[BasePrice], v.[DepositAmount], v.[Horsepower], v.[TorqueNm], v.[AccelerationZeroToHundred], v.[TopSpeedKmh], v.[Seats], v.[Doors], v.[Drivetrain], v.[Transmission], v.[Status]
FROM [CarVariants] v
INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
WHERE m.[Slug] IN (N'mercedes-amg-g63', N'mercedes-g580-eq')
ORDER BY m.[Slug];

SELECT [DisplayOrder], [ImageType], [IsPrimary], [Url]
FROM [CarImages]
WHERE [CarModelId] = @G63ModelId
ORDER BY [DisplayOrder];

SELECT [Id], [AssetName], [GlbPath], [FileSizeBytes], [SupportsDoorAnimation], [IsPlaceholder], [IsActive]
FROM [Car3DAssets]
WHERE [Id] = @G63AssetId;

SELECT [SemanticRole], [TargetMaterialPattern], [DefaultHexColor], [DefaultFinishType]
FROM [MaterialMappings]
WHERE [Car3DAssetId] = @G63AssetId
ORDER BY [SemanticRole];

SELECT COUNT(1) AS [CameraPresetCount] FROM [CameraPresets] WHERE [Car3DAssetId] = @G63AssetId;
SELECT COUNT(1) AS [SpecCount] FROM [CarSpecifications] WHERE [CarVariantId] = @G63VariantId;
