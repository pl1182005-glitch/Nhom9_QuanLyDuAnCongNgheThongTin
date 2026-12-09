-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Porsche Cayenne Coupe Media Gallery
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
WHERE [Slug] = N'porsche-cayenne-coupe' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel porsche-cayenne-coupe not found in auto360_catalog_db.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/porsche/cayenne-coupe/front-three-quarter.webp';

-- 1. Update CarImages idempotently (Exterior Hero -> Exterior -> Interior)
--    Preserve existing primary row ID when replacing placeholder SVG.
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/porsche/cayenne-coupe/front-three-quarter.webp',  N'Porsche Cayenne Coupé – ngoại thất góc trước 3/4'),
(2, N'Exterior', 0, N'/storage/images/porsche/cayenne-coupe/side-driving.webp',         N'Porsche Cayenne Coupé – dáng xe thể thao trên đường đèo'),
(3, N'Exterior', 0, N'/storage/images/porsche/cayenne-coupe/rear-three-quarter.webp',   N'Porsche Cayenne Coupé – góc sau 3/4 và dải đèn hậu'),
(4, N'Interior', 0, N'/storage/images/porsche/cayenne-coupe/interior-cockpit.webp',     N'Porsche Cayenne Coupé – khoang lái kỹ thuật số và vô lăng thể thao'),
(5, N'Interior', 0, N'/storage/images/porsche/cayenne-coupe/interior-sport-seat.webp',  N'Porsche Cayenne Coupé – ghế thể thao bọc da phối họa tiết Pepita'),
(6, N'Interior', 0, N'/storage/images/porsche/cayenne-coupe/interior-cabin-seats.webp', N'Porsche Cayenne Coupé – không gian khoang nội thất trước và sau');

-- Upgrade existing placeholder primary row in-place to preserve its Id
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
        [AltText] = N'Porsche Cayenne Coupé – ngoại thất góc trước 3/4',
        [ImageType] = N'Hero',
        [DisplayOrder] = 1,
        [IsPrimary] = 1
    WHERE [CarModelId] = @ModelId
      AND [Url] = N'/storage/images/poc-coupe-fallback.svg';
END

-- Remove any remaining placeholder SVG rows for this model
DELETE FROM [CarImages]
WHERE [CarModelId] = @ModelId
  AND [Url] = N'/storage/images/poc-coupe-fallback.svg';

-- Upsert all 6 gallery entries cleanly by (CarModelId, Url)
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

-- Remove stale gallery rows outside our verified set (idempotent cleanup)
DELETE FROM [CarImages]
WHERE [CarModelId] = @ModelId
  AND [Url] NOT IN (SELECT [Url] FROM @Gallery);

-- 2. Update FallbackImageUrl on active Car3DAssets for Porsche Cayenne Coupe if any exist
UPDATE a
SET a.[FallbackImageUrl] = @HeroUrl
FROM [Car3DAssets] a
INNER JOIN [CarVariants] v ON v.[Id] = a.[CarVariantId]
WHERE v.[CarModelId] = @ModelId
  AND v.[IsDeleted] = 0
  AND a.[IsDeleted] = 0
  AND a.[IsActive] = 1;

COMMIT TRANSACTION;

-- Verification query
SELECT [Id], [DisplayOrder], [ImageType], [IsPrimary], [Url], [AltText]
FROM [CarImages]
WHERE [CarModelId] = @ModelId
ORDER BY [DisplayOrder] ASC;
