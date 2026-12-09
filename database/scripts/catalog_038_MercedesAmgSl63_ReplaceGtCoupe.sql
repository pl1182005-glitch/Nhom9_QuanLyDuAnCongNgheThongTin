-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Mercedes-AMG SL 63 4MATIC+ (R232, MY2022)
-- Integration & Archive Mercedes-Benz AMG GT Coupé
-- Database: auto360_catalog_db
-- Safe to re-run multiple times: preserves created SL 63 IDs & AMG GT Coupé
-- historical CarModel / CarVariant IDs (Status = 'Archived', IsDeleted = 0).
-- Official specs source: Mercedes-Benz Media (Mercedes-AMG SL 63 4MATIC+ R232, MY2022):
--   - Engine: Handcrafted AMG 4.0L V8 Biturbo (M177, 3,982 cc), 585 HP (430 kW) @ 5,500-6,500 rpm,
--     800 Nm @ 2,500-5,000 rpm (pure ICE, non-PHEV)
--   - Transmission & Drivetrain: AMG SPEEDSHIFT MCT 9G, AMG Performance 4MATIC+ AWD
--   - Performance: 0-100 km/h 3.6s, Top speed 315 km/h
--   - Roadster Chassis & Body: 2+2 (4 seats, 2 frameless doors), electric fabric soft-top (15s up to 60 km/h),
--     AMG ACTIVE RIDE CONTROL + active rear-axle steering, 4,705 x 1,915 x 1,353 mm, 2,700 mm wheelbase, 1,970 kg DIN
-- Pricing status: Price/deposit not confirmed -> BasePrice = 0, DepositAmount = 0
-- (UI displays "Liên hệ" & gates quotation/deposit).
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @MercedesBrandId UNIQUEIDENTIFIER;
DECLARE @RoadsterBodyTypeId UNIQUEIDENTIFIER;
DECLARE @SportsSegmentId UNIQUEIDENTIFIER;
DECLARE @GasolineFuelTypeId UNIQUEIDENTIFIER;

SELECT @MercedesBrandId = [Id] FROM [Brands] WHERE [Slug] = N'mercedes-benz' AND [IsDeleted] = 0;
SELECT @RoadsterBodyTypeId = [Id] FROM [BodyTypes] WHERE [Slug] = N'roadster';
SELECT @SportsSegmentId = [Id] FROM [Segments] WHERE [Slug] = N'sports';
SELECT @GasolineFuelTypeId = [Id] FROM [FuelTypes] WHERE [Slug] = N'gasoline';

IF @MercedesBrandId IS NULL OR @RoadsterBodyTypeId IS NULL OR @SportsSegmentId IS NULL OR @GasolineFuelTypeId IS NULL
BEGIN
    RAISERROR(N'Required lookup IDs (Mercedes-Benz / Roadster / Sports / Gasoline) not found in auto360_catalog_db.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

-- Dedicated deterministic GUIDs for Mercedes-AMG SL 63 4MATIC+ R232 (distinct from archived AMG GT Coupé IDs)
DECLARE @Sl63ModelId UNIQUEIDENTIFIER = '01A24000-4DF9-7A0C-9001-3E0000000063';
DECLARE @Sl63VariantId UNIQUEIDENTIFIER = '01A24000-4DF9-7A0C-9002-3E0000000063';
DECLARE @Sl63AssetId UNIQUEIDENTIFIER = '01A24000-4DF9-7A0C-9003-3E0000000063';

DECLARE @ExistingModelId UNIQUEIDENTIFIER;
SELECT @ExistingModelId = [Id] FROM [CarModels] WHERE [Slug] = N'mercedes-amg-sl63' AND [IsDeleted] = 0;
IF @ExistingModelId IS NOT NULL SET @Sl63ModelId = @ExistingModelId;

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/mercedes-benz/sl63/exterior-01.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/mercedes-amg-sl63.usdz';
DECLARE @ModelBytes BIGINT = 11500676;
DECLARE @ModelSha256 NVARCHAR(128) = N'8B59A14D0B874CCCC965307B944128358EFDE6A69E815121722BB90042351E30';

-- 1. Upsert CarModel: Mercedes-AMG SL 63 (Published, R232 Roadster, MY2022)
DECLARE @Sl63Tagline NVARCHAR(250) = N'Roadster mui mềm 2+2 thuần chất hiệu năng cao V8 4.0L Biturbo 585 HP, 4MATIC+ và đánh lái bánh sau chủ động.';
DECLARE @Sl63Desc NVARCHAR(MAX) =
    N'Mercedes-AMG SL 63 4MATIC+ thế hệ R232 (đời 2022) theo công bố Mercedes-Benz Media trang bị động cơ V8 4.0L Biturbo lắp ráp thủ công AMG (M177, 3.982 cc) sản sinh 585 HP (430 kW) tại 5.500–6.500 vòng/phút và mô-men xoắn cực đại 800 Nm tại 2.500–5.000 vòng/phút, kết hợp hộp số AMG SPEEDSHIFT MCT 9G ly hợp ướt và hệ dẫn động biến thiên toàn phần AMG Performance 4MATIC+. Nhờ kiến trúc khung nhôm tổng hợp nhẹ cùng hệ thống cân bằng chống lật chủ động AMG ACTIVE RIDE CONTROL và đánh lái bánh sau chủ động, mẫu Roadster 2+2 mui vải đóng/mở điện trong 15 giây tăng tốc 0–100 km/h trong 3,6 giây và đạt vận tốc tối đa 315 km/h. Mô hình 3D R232 ở trạng thái mui mở cố định theo thiết kế gốc, hỗ trợ mở 2 cửa không khung, tùy biến màu sơn ngoại thất, hoàn thiện mâm hợp kim đa chấu và hiệu ứng cụm đèn hậu LED. Do giá bán và mức đặt cọc chính thức chưa được xác nhận, mẫu xe hiển thị trạng thái Liên hệ và chưa mở báo giá hay đặt cọc trực tuyến.';
DECLARE @Sl63SeoTitle NVARCHAR(200) = N'Mercedes-AMG SL 63 4MATIC+ (R232) 2022 – Thông số, Ảnh & Showroom 3D | AUTO360';
DECLARE @Sl63SeoDesc NVARCHAR(400) = N'Khám phá Mercedes-AMG SL 63 4MATIC+ R232 đời 2022 (Roadster V8 4.0L Biturbo 585 HP · 800 Nm, 0–100 km/h 3,6 giây, 315 km/h) kèm Showroom 3D tương tác tại AUTO360.';

IF NOT EXISTS (SELECT 1 FROM [CarModels] WHERE [Id] = @Sl63ModelId)
BEGIN
    INSERT INTO [CarModels] (
        [Id], [BrandId], [SegmentId], [BodyTypeId], [Name], [Slug],
        [Tagline], [Description], [LaunchYear], [Status], [IsFeatured], [IsNewRelease],
        [ViewCount], [IsIllustrativeData], [SeoTitle], [SeoDescription],
        [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @Sl63ModelId, @MercedesBrandId, @SportsSegmentId, @RoadsterBodyTypeId, N'AMG SL 63', N'mercedes-amg-sl63',
        @Sl63Tagline, @Sl63Desc, 2022, N'Published', 1, 1,
        0, 0, @Sl63SeoTitle, @Sl63SeoDesc,
        SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarModels]
    SET [BrandId] = @MercedesBrandId,
        [SegmentId] = @SportsSegmentId,
        [BodyTypeId] = @RoadsterBodyTypeId,
        [Name] = N'AMG SL 63',
        [Slug] = N'mercedes-amg-sl63',
        [Tagline] = @Sl63Tagline,
        [Description] = @Sl63Desc,
        [LaunchYear] = 2022,
        [Status] = N'Published',
        [IsFeatured] = 1,
        [IsNewRelease] = 1,
        [IsDeleted] = 0,
        [IsIllustrativeData] = 0,
        [SeoTitle] = @Sl63SeoTitle,
        [SeoDescription] = @Sl63SeoDesc,
        [UpdatedAt] = SYSUTCDATETIME()
    WHERE [Id] = @Sl63ModelId;
END

-- 2. Upsert CarVariant: SL 63 4MATIC+ R232 (585 HP, 800 Nm, 3.6s, 315 km/h, 4 seats 2+2 · 2 doors, BasePrice/Deposit = 0 -> Liên hệ)
DECLARE @ExistingVariantId UNIQUEIDENTIFIER;
SELECT @ExistingVariantId = [Id] FROM [CarVariants] WHERE [CarModelId] = @Sl63ModelId AND [Slug] = N'mercedes-amg-sl63-r232-4matic-plus' AND [IsDeleted] = 0;
IF @ExistingVariantId IS NOT NULL SET @Sl63VariantId = @ExistingVariantId;

IF NOT EXISTS (SELECT 1 FROM [CarVariants] WHERE [Id] = @Sl63VariantId)
BEGIN
    INSERT INTO [CarVariants] (
        [Id], [CarModelId], [FuelTypeId], [Name], [Slug], [TrimCode], [ModelYear],
        [BasePrice], [DepositAmount], [Seats], [Doors], [Horsepower], [TorqueNm],
        [AccelerationZeroToHundred], [TopSpeedKmh], [Drivetrain], [Transmission],
        [Status], [IsDefaultVariant], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @Sl63VariantId, @Sl63ModelId, @GasolineFuelTypeId,
        N'SL 63 4MATIC+ (R232)', N'mercedes-amg-sl63-r232-4matic-plus', N'MB-SL63-R232-2022', 2022,
        0.00, 0.00, 4, 2, 585, 800,
        3.60, 315, N'AMG Performance 4MATIC+', N'AMG SPEEDSHIFT MCT 9G',
        N'Published', 1, SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarVariants]
    SET [FuelTypeId] = @GasolineFuelTypeId,
        [Name] = N'SL 63 4MATIC+ (R232)',
        [Slug] = N'mercedes-amg-sl63-r232-4matic-plus',
        [TrimCode] = N'MB-SL63-R232-2022',
        [ModelYear] = 2022,
        [BasePrice] = 0.00,
        [DepositAmount] = 0.00,
        [Seats] = 4,
        [Doors] = 2,
        [Horsepower] = 585,
        [TorqueNm] = 800,
        [AccelerationZeroToHundred] = 3.60,
        [TopSpeedKmh] = 315,
        [Drivetrain] = N'AMG Performance 4MATIC+',
        [Transmission] = N'AMG SPEEDSHIFT MCT 9G',
        [IsDefaultVariant] = 1,
        [Status] = N'Published',
        [UpdatedAt] = SYSUTCDATETIME(),
        [IsDeleted] = 0
    WHERE [Id] = @Sl63VariantId;
END

-- 2B. Upsert 13 CarSpecifications (Official Mercedes-Benz Media R232 SL 63 4MATIC+ MY2022)
DELETE FROM [CarSpecifications] WHERE [CarVariantId] = @Sl63VariantId;

INSERT INTO [CarSpecifications] ([Id], [CarVariantId], [Category], [SpecKey], [SpecLabel], [SpecValue], [Unit], [DisplayOrder]) VALUES
(NEWID(), @Sl63VariantId, N'Động cơ & Truyền động',     N'engine',       N'Động cơ',                                   N'4.0L V8 Biturbo thủ công AMG (M177, 3.982 cc)',                        NULL,   1),
(NEWID(), @Sl63VariantId, N'Động cơ & Truyền động',     N'drivetrain',   N'Hệ dẫn động',                              N'AMG Performance 4MATIC+ biến thiên toàn phần',                           NULL,   2),
(NEWID(), @Sl63VariantId, N'Động cơ & Truyền động',     N'transmission', N'Hộp số',                                   N'AMG SPEEDSHIFT MCT 9G (ly hợp ướt khởi hành)',                         NULL,   3),
(NEWID(), @Sl63VariantId, N'Hiệu năng',                 N'power',        N'Công suất cực đại (5.500–6.500 v/p)',       N'585',                                                                  N'HP',  4),
(NEWID(), @Sl63VariantId, N'Hiệu năng',                 N'torque',       N'Mô-men xoắn cực đại (2.500–5.000 v/p)',      N'800',                                                                  N'Nm',  5),
(NEWID(), @Sl63VariantId, N'Hiệu năng',                 N'accel',        N'Tăng tốc 0–100 km/h',                       N'3.6',                                                                  N'giây', 6),
(NEWID(), @Sl63VariantId, N'Hiệu năng',                 N'top_speed',    N'Vận tốc tối đa',                           N'315',                                                                  N'km/h', 7),
(NEWID(), @Sl63VariantId, N'Khung gầm & Mui xếp',       N'chassis',      N'Kiến trúc khung gầm & Treo',               N'Khung nhôm tổng hợp · AMG ACTIVE RIDE CONTROL chống lật chủ động',      NULL,   8),
(NEWID(), @Sl63VariantId, N'Khung gầm & Mui xếp',       N'steering',     N'Đánh lái trục sau',                        N'Đánh lái bánh sau chủ động tiêu chuẩn (tới 2,5°)',                     NULL,   9),
(NEWID(), @Sl63VariantId, N'Khung gầm & Mui xếp',       N'soft_top',     N'Mui xếp mềm Roadster',                     N'Mui vải 3 lớp chỉnh điện đóng/mở trong 15 giây (tới 60 km/h)',         NULL,   10),
(NEWID(), @Sl63VariantId, N'Kích thước & Trọng lượng',  N'dimensions',   N'Dài × Rộng × Cao',                         N'4.705 × 1.915 × 1.353',                                                N'mm',  11),
(NEWID(), @Sl63VariantId, N'Kích thước & Trọng lượng',  N'wheelbase',    N'Chiều dài cơ sở & Trọng lượng DIN',        N'2.700 mm · 1.970 kg (DIN)',                                            NULL,   12),
(NEWID(), @Sl63VariantId, N'Kích thước & Trọng lượng',  N'cabin',        N'Cấu hình khoang lái & Cửa',                N'Roadster 2+2 (4 chỗ) · 2 cửa không khung',                             NULL,   13);

-- 3. Sync 5 official Mercedes-AMG SL 63 R232 gallery photos idempotently (excludes duplicate G 63 interior)
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/mercedes-benz/sl63/exterior-01.webp', N'Mercedes-AMG SL 63 4MATIC+ R232 – góc trước 3/4 mui mở màu Xanh Hyper Blue Ánh Kim với lưới tản nhiệt Panamericana nan dọc'),
(2, N'Exterior', 0, N'/storage/images/mercedes-benz/sl63/exterior-02.webp', N'Mercedes-AMG SL 63 4MATIC+ R232 – góc sau 3/4 mui mở lộ cụm 4 ống xả AMG, tay nắm cửa ẩn và cụm đèn hậu LED R232'),
(3, N'Interior', 0, N'/storage/images/mercedes-benz/sl63/interior-01.webp', N'Mercedes-AMG SL 63 4MATIC+ R232 – khoang lái Hyperanalog với màn hình trung tâm MBUX đặt dọc chỉnh góc nghiêng và cửa gió tuabin'),
(4, N'Interior', 0, N'/storage/images/mercedes-benz/sl63/interior-02.webp', N'Mercedes-AMG SL 63 4MATIC+ R232 – nội thất MANUFAKTUR da Nappa chần quả trám xanh xám, vô-lăng AMG và huy hiệu MANUFAKTUR'),
(5, N'Interior', 0, N'/storage/images/mercedes-benz/sl63/interior-03.webp', N'Mercedes-AMG SL 63 4MATIC+ R232 – cấu hình ghế thể thao 2+2 AMG Performance dây đai đỏ cùng bệ tỳ tay ốp sợi Carbon');

MERGE [CarImages] AS target
USING @Gallery AS src
   ON target.[CarModelId] = @Sl63ModelId AND target.[Url] = src.[Url]
WHEN MATCHED THEN
    UPDATE SET
        target.[CarVariantId] = NULL,
        target.[AltText] = src.[AltText],
        target.[ImageType] = src.[ImageType],
        target.[DisplayOrder] = src.[DisplayOrder],
        target.[IsPrimary] = src.[IsPrimary]
WHEN NOT MATCHED THEN
    INSERT ([Id], [CarModelId], [CarVariantId], [Url], [AltText], [ImageType], [DisplayOrder], [IsPrimary])
    VALUES (NEWID(), @Sl63ModelId, NULL, src.[Url], src.[AltText], src.[ImageType], src.[DisplayOrder], src.[IsPrimary]);

DELETE FROM [CarImages]
WHERE [CarModelId] = @Sl63ModelId
  AND [Url] NOT IN (SELECT [Url] FROM @Gallery);

-- 4. Upsert Car3DAsset, MaterialMappings & CameraPresets for Mercedes-AMG SL 63 R232
DECLARE @ExistingAssetId UNIQUEIDENTIFIER;
SELECT TOP (1) @ExistingAssetId = [Id]
FROM [Car3DAssets]
WHERE [CarVariantId] = @Sl63VariantId AND [IsDeleted] = 0
ORDER BY [IsActive] DESC, [Version] DESC;
IF @ExistingAssetId IS NOT NULL SET @Sl63AssetId = @ExistingAssetId;

IF NOT EXISTS (SELECT 1 FROM [Car3DAssets] WHERE [Id] = @Sl63AssetId)
BEGIN
    INSERT INTO [Car3DAssets]
        ([Id], [CarVariantId], [Version], [AssetName], [GlbPath], [FileSizeBytes], [Sha256Checksum],
         [CompressionType], [FallbackImageUrl], [ScaleFactor], [OffsetX], [OffsetY], [OffsetZ], [RotationY],
         [SupportsDoorAnimation], [SupportsHoodAnimation], [SupportsTrunkAnimation],
         [IsPlaceholder], [IsActive], [CreatedAt], [IsDeleted])
    VALUES
        (@Sl63AssetId, @Sl63VariantId, 1, N'Mercedes-AMG SL 63 4MATIC+ (R232) 2022 – 3D Studio (USDZ)',
         @ModelPath, @ModelBytes, @ModelSha256, N'USDZ', @HeroUrl,
         1, 0, 0, 0, 0,
         1, 0, 0,
         0, 1, SYSUTCDATETIME(), 0);
END
ELSE
BEGIN
    UPDATE [Car3DAssets]
    SET [AssetName] = N'Mercedes-AMG SL 63 4MATIC+ (R232) 2022 – 3D Studio (USDZ)',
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
    WHERE [Id] = @Sl63AssetId;
END

DELETE FROM [MaterialMappings] WHERE [Car3DAssetId] = @Sl63AssetId;

-- BodyPaint targets G_2022_Mercedes_AMG_SL63_3_3 (Object_3: pure untextured #7D7D7D metallic paint across body & door skins).
-- WheelRim targets G_2022_Mercedes_AMG_SL63_27(?:_00[1-3])?_\d+$ (Object_306/336/366/398: 4 isolated multi-spoke rims).
-- Taillight targets G_2022_Mercedes_AMG_SL63_9_6 (Object_7: rear light strip).
-- BrakeCaliper & SeatLeather intentionally omitted (no separate caliper meshes; interior seats merged inside Object_5).
INSERT INTO [MaterialMappings]
    ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
VALUES
    (NEWID(), @Sl63AssetId, N'BodyPaint', N'G_2022_Mercedes_AMG_SL63_3_3',                  1, N'#7D7D7D', N'Metallic', 0.24, 0.48, 1.00),
    (NEWID(), @Sl63AssetId, N'WheelRim',  N'G_2022_Mercedes_AMG_SL63_27(?:_00[1-3])?_\d+$', 1, N'#23262C', N'Metallic', 0.26, 0.78, 0.45),
    (NEWID(), @Sl63AssetId, N'Taillight', N'G_2022_Mercedes_AMG_SL63_9_6',                  1, N'#B81D24', N'Glossy',   0.15, 0.10, 0.90);

DELETE FROM [CameraPresets] WHERE [Car3DAssetId] = @Sl63AssetId;

INSERT INTO [CameraPresets]
    ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
VALUES
    (NEWID(), @Sl63AssetId, N'CINEMATIC', N'Điện ảnh',    4.25, 1.52,  4.35,  0.00, 0.56,  0.00, 36.0, N'EXTERIOR', 1),
    (NEWID(), @Sl63AssetId, N'FRONT',     N'Phía trước',  0.00, 1.08,  5.15,  0.00, 0.56,  0.00, 37.0, NULL,        2),
    (NEWID(), @Sl63AssetId, N'REAR',      N'Phía sau',    0.00, 1.12, -5.15,  0.00, 0.58,  0.00, 37.0, NULL,        3),
    (NEWID(), @Sl63AssetId, N'WHEELS',    N'Mâm & Lốp',   2.82, 0.62,  2.08,  0.76, 0.34,  1.32, 31.0, N'WHEELS',   4),
    (NEWID(), @Sl63AssetId, N'INTERIOR',  N'Nội thất',    1.72, 1.55, -0.45,  0.00, 0.72,  0.12, 38.0, N'INTERIOR', 5);

-- 5. Archive Mercedes-Benz AMG GT Coupé ONLY after Mercedes-AMG SL 63 is Published with gallery & 3D asset intact.
--    Preserve AMG GT Coupé CarModel / CarVariant IDs, Name = 'AMG GT Coupé', and IsDeleted = 0 so historical references remain intact.
IF EXISTS (SELECT 1 FROM [CarModels] WHERE [Id] = @Sl63ModelId AND [Status] = N'Published')
   AND EXISTS (SELECT 1 FROM [CarImages] WHERE [CarModelId] = @Sl63ModelId)
   AND EXISTS (SELECT 1 FROM [Car3DAssets] WHERE [Id] = @Sl63AssetId AND [IsActive] = 1 AND [IsPlaceholder] = 0)
BEGIN
    UPDATE [CarModels]
    SET [Status] = N'Archived',
        [IsFeatured] = 0
    WHERE [Slug] = N'mercedes-amg-gt-coupe' AND [IsDeleted] = 0;

    UPDATE v
    SET v.[Status] = N'Archived'
    FROM [CarVariants] v
    INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
    WHERE m.[Slug] = N'mercedes-amg-gt-coupe' AND v.[IsDeleted] = 0;
END

COMMIT TRANSACTION;

-- Verification queries
SELECT [Id], [Slug], [Name], [Status], [LaunchYear], [IsIllustrativeData]
FROM [CarModels]
WHERE [Slug] IN (N'mercedes-amg-sl63', N'mercedes-amg-gt-coupe', N'mercedes-amg-g63', N'mercedes-maybach-s680')
ORDER BY [Slug];

SELECT v.[Id], m.[Slug], v.[Name], v.[TrimCode], v.[BasePrice], v.[DepositAmount], v.[Horsepower], v.[TorqueNm], v.[AccelerationZeroToHundred], v.[TopSpeedKmh], v.[Seats], v.[Doors], v.[Drivetrain], v.[Transmission], v.[Status]
FROM [CarVariants] v
INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
WHERE m.[Slug] IN (N'mercedes-amg-sl63', N'mercedes-amg-gt-coupe')
ORDER BY m.[Slug];

SELECT [DisplayOrder], [ImageType], [IsPrimary], [Url]
FROM [CarImages]
WHERE [CarModelId] = @Sl63ModelId
ORDER BY [DisplayOrder];

SELECT [Id], [AssetName], [GlbPath], [FileSizeBytes], [SupportsDoorAnimation], [IsPlaceholder], [IsActive]
FROM [Car3DAssets]
WHERE [Id] = @Sl63AssetId;

SELECT [SemanticRole], [TargetMaterialPattern], [DefaultHexColor], [DefaultFinishType]
FROM [MaterialMappings]
WHERE [Car3DAssetId] = @Sl63AssetId
ORDER BY [SemanticRole];

SELECT COUNT(1) AS [CameraPresetCount] FROM [CameraPresets] WHERE [Car3DAssetId] = @Sl63AssetId;
SELECT COUNT(1) AS [SpecCount] FROM [CarSpecifications] WHERE [CarVariantId] = @Sl63VariantId;
