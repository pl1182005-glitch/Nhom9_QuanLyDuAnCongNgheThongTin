-- =============================================================================
-- AUTO360 Post-Acceptance Cleanup — Remove Deleted Audi A8 L Image URLs
-- Databases: auto360_catalog_db, auto360_configurator_db
-- Safe to re-run multiple times (idempotent):
--   - Preserves Audi A8 L CarModel / CarVariant IDs, Name ('A8 L'), Archived
--     status, and IsDeleted = 0 so historical Orders / Quotations / VINs /
--     Appointments / SavedConfigurations stay intact.
--   - Replaces all deleted /storage/images/audi/a8l/* image URLs with the
--     shared neutral fallback /storage/images/poc-coupe-fallback.svg.
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @FallbackUrl NVARCHAR(500) = N'/storage/images/poc-coupe-fallback.svg';

-- 1. Clean auto360_catalog_db
USE [auto360_catalog_db];
BEGIN TRANSACTION;

DECLARE @A8LModelId UNIQUEIDENTIFIER;
SELECT @A8LModelId = [Id]
FROM [dbo].[CarModels]
WHERE [Slug] = N'audi-a8l' AND [IsDeleted] = 0;

IF @A8LModelId IS NOT NULL
BEGIN
    DECLARE @KeepImageId UNIQUEIDENTIFIER;
    SELECT TOP (1) @KeepImageId = [Id]
    FROM [dbo].[CarImages]
    WHERE [CarModelId] = @A8LModelId
    ORDER BY [IsPrimary] DESC, [DisplayOrder] ASC, [Id] ASC;

    IF @KeepImageId IS NOT NULL
    BEGIN
        UPDATE [dbo].[CarImages]
        SET [CarVariantId] = NULL,
            [Url] = @FallbackUrl,
            [AltText] = N'Audi A8 L – ảnh mặc định chung (mẫu xe lưu trữ)',
            [ImageType] = N'Hero',
            [DisplayOrder] = 1,
            [IsPrimary] = 1
        WHERE [Id] = @KeepImageId;

        DELETE FROM [dbo].[CarImages]
        WHERE [CarModelId] = @A8LModelId
          AND [Id] <> @KeepImageId;
    END
END

-- Catch-all safety sweep for any remaining catalog references to deleted A8 L folder
UPDATE [dbo].[CarImages]
SET [Url] = @FallbackUrl
WHERE [Url] LIKE N'%/storage/images/audi/a8l/%';

UPDATE [dbo].[Car3DAssets]
SET [FallbackImageUrl] = @FallbackUrl
WHERE [FallbackImageUrl] LIKE N'%/storage/images/audi/a8l/%';

COMMIT TRANSACTION;

-- 2. Clean auto360_configurator_db (preserve A8 L name & historical configs)
USE [auto360_configurator_db];
BEGIN TRANSACTION;

UPDATE [dbo].[VariantPriceSnapshots]
SET [ThumbnailUrl] = @FallbackUrl
WHERE [ThumbnailUrl] LIKE N'%/storage/images/audi/a8l/%';

UPDATE [dbo].[SavedConfigurations]
SET [ThumbnailUrl] = @FallbackUrl
WHERE [ThumbnailUrl] LIKE N'%/storage/images/audi/a8l/%';

COMMIT TRANSACTION;

-- 3. Verification output
SELECT N'auto360_catalog_db.CarImages' AS [Scope],
       COUNT(1) AS [RemainingA8LImageUrls]
FROM [auto360_catalog_db].[dbo].[CarImages]
WHERE [Url] LIKE N'%/storage/images/audi/a8l/%'
UNION ALL
SELECT N'auto360_catalog_db.Car3DAssets',
       COUNT(1)
FROM [auto360_catalog_db].[dbo].[Car3DAssets]
WHERE [FallbackImageUrl] LIKE N'%/storage/images/audi/a8l/%'
UNION ALL
SELECT N'auto360_configurator_db.VariantPriceSnapshots',
       COUNT(1)
FROM [auto360_configurator_db].[dbo].[VariantPriceSnapshots]
WHERE [ThumbnailUrl] LIKE N'%/storage/images/audi/a8l/%'
UNION ALL
SELECT N'auto360_configurator_db.SavedConfigurations',
       COUNT(1)
FROM [auto360_configurator_db].[dbo].[SavedConfigurations]
WHERE [ThumbnailUrl] LIKE N'%/storage/images/audi/a8l/%';

SELECT cm.[Id], cm.[Slug], cm.[Name], cm.[Status], cm.[IsDeleted], ci.[Id] AS [ImageId], ci.[Url]
FROM [auto360_catalog_db].[dbo].[CarModels] cm
LEFT JOIN [auto360_catalog_db].[dbo].[CarImages] ci ON ci.[CarModelId] = cm.[Id]
WHERE cm.[Slug] = N'audi-a8l';

SELECT [CarVariantId], [ModelName], [ThumbnailUrl]
FROM [auto360_configurator_db].[dbo].[VariantPriceSnapshots]
WHERE [ModelName] LIKE N'%A8%';
