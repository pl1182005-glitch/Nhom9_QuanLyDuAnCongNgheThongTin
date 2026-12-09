-- =============================================================================
-- AUTO360 Catalog DB — Idempotent VinFast VF 9 Media Gallery
-- Database: auto360_catalog_db
-- Safe to re-run multiple times: preserves existing CarModel / primary CarImage IDs
-- and never inserts duplicate CarImages rows.
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @ModelId UNIQUEIDENTIFIER;
SELECT @ModelId = [Id]
FROM [CarModels]
WHERE [Slug] = N'vinfast-vf9' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel vinfast-vf9 not found in auto360_catalog_db.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/vinfast/vf9/front-three-quarter-grey-bridge.webp';

-- 1. Update CarImages idempotently (Hero -> Exterior -> Interior)
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/vinfast/vf9/front-three-quarter-grey-bridge.webp', N'VinFast VF 9 – góc 3/4 đầu xe màu Xám Neptune Grey lăn bánh trên cầu hiện đại với dải đèn định vị LED cánh chim chữ V'),
(2, N'Exterior', 0, N'/storage/images/vinfast/vf9/duo-front-rear-studio.webp',           N'VinFast VF 9 – cặp đôi màu Xanh Deep Ocean và Đen Jet Black tôn dáng SUV điện hạng E cỡ lớn trong không gian kiến trúc'),
(3, N'Exterior', 0, N'/storage/images/vinfast/vf9/rear-three-quarter-grey-villa.webp',   N'VinFast VF 9 – góc 3/4 đuôi xe màu xám với dải đèn hậu LED trải ngang, tay nắm cửa ẩn và bộ mâm đa chấu 21 inch'),
(4, N'Interior', 0, N'/storage/images/vinfast/vf9/interior-cockpit-saddle-brown.webp',   N'VinFast VF 9 – khoang lái tối giản bọc da màu Nâu Saddle Brown, màn hình cảm ứng trung tâm 15,6 inch và đèn viền nội thất');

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
        [AltText] = N'VinFast VF 9 – góc 3/4 đầu xe màu Xám Neptune Grey lăn bánh trên cầu hiện đại với dải đèn định vị LED cánh chim chữ V',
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

-- 2. Update FallbackImageUrl on active Car3DAssets for VinFast VF 9 if any exist
UPDATE a
SET a.[FallbackImageUrl] = @HeroUrl
FROM [Car3DAssets] a
INNER JOIN [CarVariants] v ON v.[Id] = a.[CarVariantId]
WHERE v.[CarModelId] = @ModelId
  AND v.[IsDeleted] = 0
  AND a.[IsDeleted] = 0
  AND a.[IsActive] = 1;

COMMIT TRANSACTION;

SELECT [Id], [DisplayOrder], [ImageType], [IsPrimary], [Url]
FROM [CarImages]
WHERE [CarModelId] = @ModelId
ORDER BY [DisplayOrder] ASC;
