-- =============================================================================
-- AUTO360 Catalog DB — Idempotent BMW M2 Coupé (G87, MY2025) Integration
-- & Archive BMW i7
-- Database: auto360_catalog_db
-- Safe to re-run multiple times: preserves created M2 IDs & BMW i7 historical
-- CarModel / CarVariant IDs (Status = 'Archived', IsDeleted = 0).
-- Official specs source: BMW Group PressClub (The new BMW M2 G87 LCI, MY2025):
--   3.0L I6 M TwinPower Turbo (S58), 480 HP (353 kW) @ 6,250 rpm, RWD:
--   - Coupé M Steptronic (8-speed): 600 Nm, 0–100 km/h 4.0s, 250 km/h (285 km/h M Driver's)
--   - Coupé Số sàn 6 cấp (6MT):     550 Nm, 0–100 km/h 4.2s, 250 km/h (285 km/h M Driver's)
-- Pricing status: Price/deposit not confirmed by user -> BasePrice = 0,
-- DepositAmount = 0 (UI displays "Liên hệ" & gates quotation/deposit).
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @BmwBrandId UNIQUEIDENTIFIER;
DECLARE @CoupeBodyTypeId UNIQUEIDENTIFIER;
DECLARE @SportsSegmentId UNIQUEIDENTIFIER;
DECLARE @GasolineFuelTypeId UNIQUEIDENTIFIER;

SELECT @BmwBrandId = [Id] FROM [Brands] WHERE [Slug] = N'bmw' AND [IsDeleted] = 0;
SELECT @CoupeBodyTypeId = [Id] FROM [BodyTypes] WHERE [Slug] = N'coupe';
SELECT @SportsSegmentId = [Id] FROM [Segments] WHERE [Slug] = N'sports';
SELECT @GasolineFuelTypeId = [Id] FROM [FuelTypes] WHERE [Slug] = N'gasoline';

IF @BmwBrandId IS NULL OR @CoupeBodyTypeId IS NULL OR @SportsSegmentId IS NULL OR @GasolineFuelTypeId IS NULL
BEGIN
    RAISERROR(N'Required lookup IDs (BMW / Coupe / Sports / Gasoline) not found in auto360_catalog_db.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

-- Dedicated deterministic GUIDs for BMW M2 (distinct from archived BMW i7 IDs)
DECLARE @M2ModelId UNIQUEIDENTIFIER = '01A24000-4DF9-7A09-9001-B00000000002';
DECLARE @M2AtVariantId UNIQUEIDENTIFIER = '01A24000-4DF9-7A09-9002-B00000000002';
DECLARE @M2MtVariantId UNIQUEIDENTIFIER = '01A24000-4DF9-7A09-9002-B00000000003';
DECLARE @M2AtAssetId UNIQUEIDENTIFIER = '01A24000-4DF9-7A09-9003-B00000000002';
DECLARE @M2MtAssetId UNIQUEIDENTIFIER = '01A24000-4DF9-7A09-9003-B00000000003';

DECLARE @ExistingModelId UNIQUEIDENTIFIER;
SELECT @ExistingModelId = [Id] FROM [CarModels] WHERE [Slug] = N'bmw-m2' AND [IsDeleted] = 0;
IF @ExistingModelId IS NOT NULL SET @M2ModelId = @ExistingModelId;

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/bmw/m2/exterior-01.webp';
DECLARE @ModelPath NVARCHAR(500) = N'/storage/models/bmw-m2.usdz';
DECLARE @ModelBytes BIGINT = 8577323;
DECLARE @ModelSha256 NVARCHAR(128) = N'B868AF7D820FCAD100ACE867F602B816C5201B06E2BA02AF5FB0CA5674970EF5';

-- 1. Upsert CarModel: BMW M2 (Published, MY2025, G87 LCI)
DECLARE @M2Tagline NVARCHAR(250) = N'Coupé thể thao BMW M thuần chất — động cơ S58 I6 tăng áp kép 480 HP, dẫn động cầu sau RWD.';
DECLARE @M2Desc NVARCHAR(MAX) =
    N'BMW M2 Coupé thế hệ G87 đời 2025 là mẫu xe thể thao 2 cửa thuần chất của phân nhánh BMW M, trang bị động cơ xăng 3.0L 6 xi-lanh thẳng hàng M TwinPower Turbo (S58) đạt công suất cực đại 480 HP (353 kW) tại 6.250 vòng/phút cùng dẫn động cầu sau RWD và vi sai chủ động Active M Differential. Xe cung cấp hai cấu hình hộp số theo tài liệu BMW Group PressClub: tự động M Steptronic 8 cấp (600 Nm, 0–100 km/h trong 4,0 giây) và số sàn 6 cấp M (550 Nm, 0–100 km/h trong 4,2 giây), vận tốc tối đa giới hạn điện tử 250 km/h (285 km/h với gói M Driver''s Package). Nội thất nổi bật vô-lăng M Alcantara đáy phẳng đánh dấu 12 giờ màu đỏ, màn hình cong BMW Curved Display chạy hệ điều hành BMW OS 8.5, ốp sợi carbon M và ghế thể thao M Sport da Vernasca chỉ đỏ. Mô hình 3D tương tác dựng chuẩn BMW M2 G87 M Performance Parts hỗ trợ mở 2 cửa coupé không khung, đổi màu sơn ngoại thất và kẹp phanh M Compound. Do giá bán và mức đặt cọc chính thức tại AUTO360 chưa được xác nhận, mẫu xe hiển thị trạng thái Liên hệ để tư vấn trực tiếp tại showroom.';
DECLARE @M2SeoTitle NVARCHAR(200) = N'BMW M2 Coupé (G87) 2025 – Thông số, Ảnh & Showroom 3D | AUTO360';
DECLARE @M2SeoDesc NVARCHAR(400) = N'Khám phá BMW M2 Coupé (G87) 2025 với động cơ 3.0L I6 S58 480 HP, dẫn động cầu sau RWD, tùy chọn M Steptronic 8 cấp hoặc số sàn 6 cấp kèm Showroom 3D tại AUTO360.';

IF NOT EXISTS (SELECT 1 FROM [CarModels] WHERE [Id] = @M2ModelId)
BEGIN
    INSERT INTO [CarModels] (
        [Id], [BrandId], [SegmentId], [BodyTypeId], [Name], [Slug],
        [Tagline], [Description], [LaunchYear], [Status], [IsFeatured], [IsNewRelease],
        [ViewCount], [IsIllustrativeData], [SeoTitle], [SeoDescription],
        [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @M2ModelId, @BmwBrandId, @SportsSegmentId, @CoupeBodyTypeId, N'M2', N'bmw-m2',
        @M2Tagline, @M2Desc, 2025, N'Published', 1, 1,
        0, 0, @M2SeoTitle, @M2SeoDesc,
        SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarModels]
    SET [BrandId] = @BmwBrandId,
        [SegmentId] = @SportsSegmentId,
        [BodyTypeId] = @CoupeBodyTypeId,
        [Name] = N'M2',
        [Slug] = N'bmw-m2',
        [Tagline] = @M2Tagline,
        [Description] = @M2Desc,
        [LaunchYear] = 2025,
        [Status] = N'Published',
        [IsFeatured] = 1,
        [IsNewRelease] = 1,
        [IsDeleted] = 0,
        [IsIllustrativeData] = 0,
        [SeoTitle] = @M2SeoTitle,
        [SeoDescription] = @M2SeoDesc,
        [UpdatedAt] = SYSUTCDATETIME()
    WHERE [Id] = @M2ModelId;
END

-- 2A. Upsert Default CarVariant: Coupé M Steptronic (8-speed AT, 480 HP, 600 Nm, 4.0s, BasePrice/Deposit = 0)
DECLARE @ExistingAtVariantId UNIQUEIDENTIFIER;
SELECT @ExistingAtVariantId = [Id] FROM [CarVariants] WHERE [CarModelId] = @M2ModelId AND [Slug] = N'bmw-m2-coupe-m-steptronic' AND [IsDeleted] = 0;
IF @ExistingAtVariantId IS NOT NULL SET @M2AtVariantId = @ExistingAtVariantId;

IF NOT EXISTS (SELECT 1 FROM [CarVariants] WHERE [Id] = @M2AtVariantId)
BEGIN
    INSERT INTO [CarVariants] (
        [Id], [CarModelId], [FuelTypeId], [Name], [Slug], [TrimCode], [ModelYear],
        [BasePrice], [DepositAmount], [Seats], [Doors], [Horsepower], [TorqueNm],
        [AccelerationZeroToHundred], [TopSpeedKmh], [Drivetrain], [Transmission],
        [Status], [IsDefaultVariant], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @M2AtVariantId, @M2ModelId, @GasolineFuelTypeId,
        N'Coupé M Steptronic', N'bmw-m2-coupe-m-steptronic', N'BMW-M2-G87-AT', 2025,
        0.00, 0.00, 4, 2, 480, 600,
        4.00, 250, N'RWD', N'M Steptronic 8 cấp',
        N'Published', 1, SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarVariants]
    SET [FuelTypeId] = @GasolineFuelTypeId,
        [Name] = N'Coupé M Steptronic',
        [Slug] = N'bmw-m2-coupe-m-steptronic',
        [TrimCode] = N'BMW-M2-G87-AT',
        [ModelYear] = 2025,
        [BasePrice] = 0.00,
        [DepositAmount] = 0.00,
        [Seats] = 4,
        [Doors] = 2,
        [Horsepower] = 480,
        [TorqueNm] = 600,
        [AccelerationZeroToHundred] = 4.00,
        [TopSpeedKmh] = 250,
        [Drivetrain] = N'RWD',
        [Transmission] = N'M Steptronic 8 cấp',
        [IsDefaultVariant] = 1,
        [Status] = N'Published',
        [UpdatedAt] = SYSUTCDATETIME(),
        [IsDeleted] = 0
    WHERE [Id] = @M2AtVariantId;
END

-- 2B. Upsert Second CarVariant: Coupé Số sàn 6 cấp (6MT, 480 HP, 550 Nm, 4.2s, BasePrice/Deposit = 0)
DECLARE @ExistingMtVariantId UNIQUEIDENTIFIER;
SELECT @ExistingMtVariantId = [Id] FROM [CarVariants] WHERE [CarModelId] = @M2ModelId AND [Slug] = N'bmw-m2-coupe-6mt' AND [IsDeleted] = 0;
IF @ExistingMtVariantId IS NOT NULL SET @M2MtVariantId = @ExistingMtVariantId;

IF NOT EXISTS (SELECT 1 FROM [CarVariants] WHERE [Id] = @M2MtVariantId)
BEGIN
    INSERT INTO [CarVariants] (
        [Id], [CarModelId], [FuelTypeId], [Name], [Slug], [TrimCode], [ModelYear],
        [BasePrice], [DepositAmount], [Seats], [Doors], [Horsepower], [TorqueNm],
        [AccelerationZeroToHundred], [TopSpeedKmh], [Drivetrain], [Transmission],
        [Status], [IsDefaultVariant], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt]
    )
    VALUES (
        @M2MtVariantId, @M2ModelId, @GasolineFuelTypeId,
        N'Coupé Số sàn 6 cấp', N'bmw-m2-coupe-6mt', N'BMW-M2-G87-MT', 2025,
        0.00, 0.00, 4, 2, 480, 550,
        4.20, 250, N'RWD', N'Số sàn 6 cấp M',
        N'Published', 0, SYSUTCDATETIME(), SYSUTCDATETIME(), 0, NULL
    );
END
ELSE
BEGIN
    UPDATE [CarVariants]
    SET [FuelTypeId] = @GasolineFuelTypeId,
        [Name] = N'Coupé Số sàn 6 cấp',
        [Slug] = N'bmw-m2-coupe-6mt',
        [TrimCode] = N'BMW-M2-G87-MT',
        [ModelYear] = 2025,
        [BasePrice] = 0.00,
        [DepositAmount] = 0.00,
        [Seats] = 4,
        [Doors] = 2,
        [Horsepower] = 480,
        [TorqueNm] = 550,
        [AccelerationZeroToHundred] = 4.20,
        [TopSpeedKmh] = 250,
        [Drivetrain] = N'RWD',
        [Transmission] = N'Số sàn 6 cấp M',
        [IsDefaultVariant] = 0,
        [Status] = N'Published',
        [UpdatedAt] = SYSUTCDATETIME(),
        [IsDeleted] = 0
    WHERE [Id] = @M2MtVariantId;
END

-- 2C. Upsert CarSpecifications for both M2 variants (strictly ICE specs — zero EV battery/charging/range fields)
DELETE FROM [CarSpecifications] WHERE [CarVariantId] IN (@M2AtVariantId, @M2MtVariantId);

INSERT INTO [CarSpecifications] ([Id], [CarVariantId], [Category], [SpecKey], [SpecLabel], [SpecValue], [Unit], [DisplayOrder]) VALUES
(NEWID(), @M2AtVariantId, N'Động cơ',     N'engine',       N'Động cơ',            N'3.0L I6 M TwinPower Turbo (S58)', NULL,   1),
(NEWID(), @M2AtVariantId, N'Động cơ',     N'displacement', N'Dung tích xi-lanh',  N'2.993',                           N'cc',  2),
(NEWID(), @M2AtVariantId, N'Hiệu năng',   N'power',        N'Công suất cực đại',  N'480 (353 kW)',                    N'HP',  3),
(NEWID(), @M2AtVariantId, N'Hiệu năng',   N'torque',       N'Mô-men xoắn cực đại', N'600',                            N'Nm',  4),
(NEWID(), @M2AtVariantId, N'Hiệu năng',   N'accel',        N'Tăng tốc 0–100 km/h', N'4.0',                            N'giây', 5),
(NEWID(), @M2AtVariantId, N'Hiệu năng',   N'top_speed',    N'Vận tốc tối đa',     N'250 (285 với M Driver''s)',       N'km/h', 6),
(NEWID(), @M2AtVariantId, N'Truyền động', N'drivetrain',   N'Hệ dẫn động',        N'Cầu sau (RWD) · Active M Diff',   NULL,   7),
(NEWID(), @M2AtVariantId, N'Truyền động', N'transmission', N'Hộp số',             N'M Steptronic 8 cấp Drivelogic',   NULL,   8),
(NEWID(), @M2AtVariantId, N'Kích thước',  N'dimensions',   N'Dài × Rộng × Cao',   N'4.580 × 1.887 × 1.403',           N'mm',  9),
(NEWID(), @M2AtVariantId, N'Kích thước',  N'wheelbase',    N'Chiều dài cơ sở',    N'2.747',                           N'mm',  10),
(NEWID(), @M2AtVariantId, N'Kích thước',  N'fuel_tank',    N'Dung tích bình xăng', N'52',                             N'lít', 11),

(NEWID(), @M2MtVariantId, N'Động cơ',     N'engine',       N'Động cơ',            N'3.0L I6 M TwinPower Turbo (S58)', NULL,   1),
(NEWID(), @M2MtVariantId, N'Động cơ',     N'displacement', N'Dung tích xi-lanh',  N'2.993',                           N'cc',  2),
(NEWID(), @M2MtVariantId, N'Hiệu năng',   N'power',        N'Công suất cực đại',  N'480 (353 kW)',                    N'HP',  3),
(NEWID(), @M2MtVariantId, N'Hiệu năng',   N'torque',       N'Mô-men xoắn cực đại', N'550',                            N'Nm',  4),
(NEWID(), @M2MtVariantId, N'Hiệu năng',   N'accel',        N'Tăng tốc 0–100 km/h', N'4.2',                            N'giây', 5),
(NEWID(), @M2MtVariantId, N'Hiệu năng',   N'top_speed',    N'Vận tốc tối đa',     N'250 (285 với M Driver''s)',       N'km/h', 6),
(NEWID(), @M2MtVariantId, N'Truyền động', N'drivetrain',   N'Hệ dẫn động',        N'Cầu sau (RWD) · Active M Diff',   NULL,   7),
(NEWID(), @M2MtVariantId, N'Truyền động', N'transmission', N'Hộp số',             N'Số sàn 6 cấp M (Gear Shift Assistant)', NULL, 8),
(NEWID(), @M2MtVariantId, N'Kích thước',  N'dimensions',   N'Dài × Rộng × Cao',   N'4.580 × 1.887 × 1.403',           N'mm',  9),
(NEWID(), @M2MtVariantId, N'Kích thước',  N'wheelbase',    N'Chiều dài cơ sở',    N'2.747',                           N'mm',  10),
(NEWID(), @M2MtVariantId, N'Kích thước',  N'fuel_tank',    N'Dung tích bình xăng', N'52',                             N'lít', 11);

-- 3. Sync 5 official BMW M2 gallery photos idempotently
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/bmw/m2/exterior-01.webp', N'BMW M2 Coupé (G87) – góc trước 3/4 màu Xanh Zandvoort Blue vận hành trên đường thử ướt với mâm thể thao M màu đen'),
(2, N'Exterior', 0, N'/storage/images/bmw/m2/exterior-02.webp', N'BMW M2 Coupé (G87) – góc chính diện phía trước màu Xanh Zandvoort Blue nổi bật lưới tản nhiệt nan ngang không viền, hốc gió vuông và đèn pha LED'),
(3, N'Exterior', 0, N'/storage/images/bmw/m2/exterior-03.webp', N'BMW M2 Coupé (G87) – góc sau 3/4 màu Xanh BMW Individual Java Green Metallic với mui carbon M, mâm 930M bạc và cụm 4 ống xả đen'),
(4, N'Interior', 0, N'/storage/images/bmw/m2/interior-01.webp', N'BMW M2 Coupé (G87) – khoang lái với vô-lăng M Alcantara đáy phẳng đánh dấu đỏ 12 giờ, màn hình cong BMW Curved Display OS 8.5, ốp carbon và cần số sàn 6 cấp'),
(5, N'Interior', 0, N'/storage/images/bmw/m2/interior-02.webp', N'BMW M2 Coupé (G87) – hàng ghế thể thao M Sport bọc da Vernasca đen phối chỉ nhấn đỏ cùng logo M2 phát sáng trên tựa đầu');

MERGE [CarImages] AS target
USING @Gallery AS src
   ON target.[CarModelId] = @M2ModelId AND target.[Url] = src.[Url]
WHEN MATCHED THEN
    UPDATE SET
        target.[CarVariantId] = NULL,
        target.[AltText] = src.[AltText],
        target.[ImageType] = src.[ImageType],
        target.[DisplayOrder] = src.[DisplayOrder],
        target.[IsPrimary] = src.[IsPrimary]
WHEN NOT MATCHED THEN
    INSERT ([Id], [CarModelId], [CarVariantId], [Url], [AltText], [ImageType], [DisplayOrder], [IsPrimary])
    VALUES (NEWID(), @M2ModelId, NULL, src.[Url], src.[AltText], src.[ImageType], src.[DisplayOrder], src.[IsPrimary]);

DELETE FROM [CarImages]
WHERE [CarModelId] = @M2ModelId
  AND [Url] NOT IN (SELECT [Url] FROM @Gallery);

-- 4. Upsert Car3DAssets, MaterialMappings & CameraPresets for BOTH BMW M2 variants
DECLARE @AssetTargets TABLE (
    VariantId UNIQUEIDENTIFIER NOT NULL,
    AssetId UNIQUEIDENTIFIER NOT NULL,
    AssetName NVARCHAR(200) NOT NULL
);

DECLARE @ExistingAtAssetId UNIQUEIDENTIFIER;
SELECT TOP (1) @ExistingAtAssetId = [Id] FROM [Car3DAssets] WHERE [CarVariantId] = @M2AtVariantId AND [IsDeleted] = 0 ORDER BY [IsActive] DESC, [Version] DESC;
IF @ExistingAtAssetId IS NOT NULL SET @M2AtAssetId = @ExistingAtAssetId;

DECLARE @ExistingMtAssetId UNIQUEIDENTIFIER;
SELECT TOP (1) @ExistingMtAssetId = [Id] FROM [Car3DAssets] WHERE [CarVariantId] = @M2MtVariantId AND [IsDeleted] = 0 ORDER BY [IsActive] DESC, [Version] DESC;
IF @ExistingMtAssetId IS NOT NULL SET @M2MtAssetId = @ExistingMtAssetId;

INSERT INTO @AssetTargets (VariantId, AssetId, AssetName) VALUES
(@M2AtVariantId, @M2AtAssetId, N'BMW M2 Coupé (G87) M Steptronic – 3D Studio (USDZ)'),
(@M2MtVariantId, @M2MtAssetId, N'BMW M2 Coupé (G87) Số sàn 6 cấp – 3D Studio (USDZ)');

MERGE [Car3DAssets] AS target
USING @AssetTargets AS src
   ON target.[Id] = src.[AssetId]
WHEN MATCHED THEN
    UPDATE SET
        target.[CarVariantId] = src.[VariantId],
        target.[AssetName] = src.[AssetName],
        target.[GlbPath] = @ModelPath,
        target.[FileSizeBytes] = @ModelBytes,
        target.[Sha256Checksum] = @ModelSha256,
        target.[CompressionType] = N'USDZ',
        target.[FallbackImageUrl] = @HeroUrl,
        target.[ScaleFactor] = 1,
        target.[OffsetX] = 0,
        target.[OffsetY] = 0,
        target.[OffsetZ] = 0,
        target.[RotationY] = 0,
        target.[SupportsDoorAnimation] = 1,
        target.[SupportsHoodAnimation] = 0,
        target.[SupportsTrunkAnimation] = 0,
        target.[IsPlaceholder] = 0,
        target.[IsActive] = 1,
        target.[IsDeleted] = 0
WHEN NOT MATCHED THEN
    INSERT ([Id], [CarVariantId], [Version], [AssetName], [GlbPath], [FileSizeBytes], [Sha256Checksum],
            [CompressionType], [FallbackImageUrl], [ScaleFactor], [OffsetX], [OffsetY], [OffsetZ], [RotationY],
            [SupportsDoorAnimation], [SupportsHoodAnimation], [SupportsTrunkAnimation],
            [IsPlaceholder], [IsActive], [CreatedAt], [IsDeleted])
    VALUES (src.[AssetId], src.[VariantId], 1, src.[AssetName], @ModelPath, @ModelBytes, @ModelSha256,
            N'USDZ', @HeroUrl, 1, 0, 0, 0, 0,
            1, 0, 0,
            0, 1, SYSUTCDATETIME(), 0);

DELETE FROM [MaterialMappings] WHERE [Car3DAssetId] IN (@M2AtAssetId, @M2MtAssetId);

-- BodyPaint targets Paint_Material1_0$ (bmwM2DoorRig splits red-square paint UVs from M Performance decals and clears map).
-- BrakeCaliper strictly targets the 532 isolated caliper body meshes (CallipersCalliperA_Zone_Material1_0$).
-- Taillight targets isolated red taillight glass (Window_Geo_lodA_.*_red_glass_0$).
-- WheelRim and SeatLeather are intentionally omitted because Wheel1A combines tire+rotor+rim on 1 atlas
-- and InteriorC combines seats+dashboard+switches on 1 atlas.
INSERT INTO [MaterialMappings]
    ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
SELECT NEWID(), a.[AssetId], m.[SemanticRole], m.[Pattern], 1, m.[DefaultHex], m.[Finish], m.[Roughness], m.[Metalness], m.[Clearcoat]
FROM @AssetTargets a
CROSS JOIN (VALUES
    (N'BodyPaint',    N'Paint_Material1_0$',                       N'#74B5E6', N'Glossy', 0.14, 0.22, 1.00),
    (N'BrakeCaliper', N'CallipersCalliperA_Zone_Material1_0$',     N'#C8102E', N'Glossy', 0.24, 0.38, 0.85),
    (N'Taillight',    N'Window_Geo_lodA_.*_red_glass_0$',          N'#FF2400', N'Glossy', 0.10, 0.05, 0.90)
) AS m([SemanticRole], [Pattern], [DefaultHex], [Finish], [Roughness], [Metalness], [Clearcoat]);

DELETE FROM [CameraPresets] WHERE [Car3DAssetId] IN (@M2AtAssetId, @M2MtAssetId);

INSERT INTO [CameraPresets]
    ([Id], [Car3DAssetId], [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov], [LinkedOptionGroupCode], [DisplayOrder])
SELECT NEWID(), a.[AssetId], c.[Code], c.[Label], c.[PX], c.[PY], c.[PZ], c.[TX], c.[TY], c.[TZ], c.[Fov], c.[Grp], c.[Ord]
FROM @AssetTargets a
CROSS JOIN (VALUES
    (N'CINEMATIC', N'Điện ảnh',    4.20, 1.48,  4.35,  0.00, 0.58,  0.00, 36.0, N'EXTERIOR', 1),
    (N'FRONT',     N'Phía trước',  0.00, 1.15,  5.10,  0.00, 0.56,  0.00, 38.0, NULL,        2),
    (N'REAR',      N'Phía sau',    0.00, 1.24, -5.10,  0.00, 0.58,  0.00, 38.0, NULL,        3),
    (N'WHEELS',    N'Mâm & Phanh', 2.92, 0.64,  2.18,  0.79, 0.34,  1.38, 32.0, N'WHEELS',   4),
    (N'INTERIOR',  N'Nội thất',    2.05, 1.38, -0.52, -0.12, 0.72,  0.25, 36.0, N'INTERIOR', 5)
) AS c([Code], [Label], [PX], [PY], [PZ], [TX], [TY], [TZ], [Fov], [Grp], [Ord]);

-- 5. Archive BMW i7 ONLY after BMW M2 is Published with gallery & 3D assets intact
--    Preserve BMW i7 CarModel / CarVariant IDs & IsDeleted = 0 so historical references remain intact.
IF EXISTS (SELECT 1 FROM [CarModels] WHERE [Id] = @M2ModelId AND [Status] = N'Published')
   AND EXISTS (SELECT 1 FROM [CarImages] WHERE [CarModelId] = @M2ModelId)
   AND EXISTS (SELECT 1 FROM [Car3DAssets] WHERE [Id] = @M2AtAssetId AND [IsActive] = 1 AND [IsPlaceholder] = 0)
BEGIN
    UPDATE [CarModels]
    SET [Status] = N'Archived',
        [IsFeatured] = 0
    WHERE [Slug] = N'bmw-i7' AND [IsDeleted] = 0;

    UPDATE v
    SET v.[Status] = N'Archived'
    FROM [CarVariants] v
    INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
    WHERE m.[Slug] = N'bmw-i7' AND v.[IsDeleted] = 0;
END

COMMIT TRANSACTION;

-- Verification queries
SELECT [Id], [Slug], [Name], [Status], [LaunchYear], [IsIllustrativeData]
FROM [CarModels]
WHERE [Slug] IN (N'bmw-m2', N'bmw-i7', N'bmw-m4-competition', N'bmw-xm')
ORDER BY [Slug];

SELECT v.[Id], m.[Slug], v.[Name], v.[TrimCode], v.[BasePrice], v.[DepositAmount], v.[Horsepower], v.[TorqueNm], v.[AccelerationZeroToHundred], v.[TopSpeedKmh], v.[Seats], v.[Doors], v.[Drivetrain], v.[Transmission], v.[Status], v.[IsDefaultVariant]
FROM [CarVariants] v
INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
WHERE m.[Slug] IN (N'bmw-m2', N'bmw-i7')
ORDER BY m.[Slug], v.[IsDefaultVariant] DESC;

SELECT [DisplayOrder], [ImageType], [IsPrimary], [Url]
FROM [CarImages]
WHERE [CarModelId] = @M2ModelId
ORDER BY [DisplayOrder];

SELECT [Id], [AssetName], [GlbPath], [FileSizeBytes], [SupportsDoorAnimation], [IsPlaceholder], [IsActive]
FROM [Car3DAssets]
WHERE [Id] IN (@M2AtAssetId, @M2MtAssetId);

SELECT [Car3DAssetId], COUNT(1) AS [MaterialMappingCount] FROM [MaterialMappings] WHERE [Car3DAssetId] IN (@M2AtAssetId, @M2MtAssetId) GROUP BY [Car3DAssetId];
SELECT [Car3DAssetId], COUNT(1) AS [CameraPresetCount] FROM [CameraPresets] WHERE [Car3DAssetId] IN (@M2AtAssetId, @M2MtAssetId) GROUP BY [Car3DAssetId];
SELECT [CarVariantId], COUNT(1) AS [SpecCount] FROM [CarSpecifications] WHERE [CarVariantId] IN (@M2AtVariantId, @M2MtVariantId) GROUP BY [CarVariantId];
