-- =============================================================================
-- AUTO360 Post-Acceptance Cleanup — Remove Deleted BMW i7 Image URLs
-- Databases: auto360_catalog_db, auto360_configurator_db
-- Safe to re-run multiple times (idempotent):
--   - Preserves BMW i7 CarModel / CarVariant IDs, Name ('i7'), Archived
--     status, and IsDeleted = 0 so historical Orders / Quotations / VINs /
--     Appointments / SavedConfigurations remain intact.
--   - Replaces all deleted /storage/images/bmw/i7/* image URLs with the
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

DECLARE @BmwI7ModelId UNIQUEIDENTIFIER;
SELECT @BmwI7ModelId = [Id]
FROM [dbo].[CarModels]
WHERE [Slug] = N'bmw-i7' AND [IsDeleted] = 0;

IF @BmwI7ModelId IS NOT NULL
BEGIN
    DECLARE @KeepImageId UNIQUEIDENTIFIER;
    SELECT TOP (1) @KeepImageId = [Id]
    FROM [dbo].[CarImages]
    WHERE [CarModelId] = @BmwI7ModelId
    ORDER BY [IsPrimary] DESC, [DisplayOrder] ASC, [Id] ASC;

    IF @KeepImageId IS NOT NULL
    BEGIN
        UPDATE [dbo].[CarImages]
        SET [CarVariantId] = NULL,
            [Url] = @FallbackUrl,
            [AltText] = N'BMW i7 – ảnh mặc định chung (mẫu xe lưu trữ)',
            [ImageType] = N'Hero',
            [DisplayOrder] = 1,
            [IsPrimary] = 1
        WHERE [Id] = @KeepImageId;

        DELETE FROM [dbo].[CarImages]
        WHERE [CarModelId] = @BmwI7ModelId
          AND [Id] <> @KeepImageId;
    END
END

UPDATE [dbo].[CarImages]
SET [Url] = @FallbackUrl
WHERE [Url] LIKE N'%/storage/images/bmw/i7/%';

UPDATE [dbo].[Car3DAssets]
SET [FallbackImageUrl] = @FallbackUrl
WHERE [FallbackImageUrl] LIKE N'%/storage/images/bmw/i7/%';

COMMIT TRANSACTION;

-- 2. Clean auto360_configurator_db (preserve BMW i7 name & historical configs)
USE [auto360_configurator_db];
BEGIN TRANSACTION;

UPDATE [dbo].[VariantPriceSnapshots]
SET [ThumbnailUrl] = @FallbackUrl
WHERE [ThumbnailUrl] LIKE N'%/storage/images/bmw/i7/%';

UPDATE [dbo].[SavedConfigurations]
SET [ThumbnailUrl] = @FallbackUrl
WHERE [ThumbnailUrl] LIKE N'%/storage/images/bmw/i7/%';

COMMIT TRANSACTION;

-- 3. Verification output
SELECT N'auto360_catalog_db.CarImages' AS [Scope],
       COUNT(1) AS [RemainingBmwI7ImageUrls]
FROM [auto360_catalog_db].[dbo].[CarImages]
WHERE [Url] LIKE N'%/storage/images/bmw/i7/%'
UNION ALL
SELECT N'auto360_catalog_db.Car3DAssets',
       COUNT(1)
FROM [auto360_catalog_db].[dbo].[Car3DAssets]
WHERE [FallbackImageUrl] LIKE N'%/storage/images/bmw/i7/%'
UNION ALL
SELECT N'auto360_configurator_db.VariantPriceSnapshots',
       COUNT(1)
FROM [auto360_configurator_db].[dbo].[VariantPriceSnapshots]
WHERE [ThumbnailUrl] LIKE N'%/storage/images/bmw/i7/%'
UNION ALL
SELECT N'auto360_configurator_db.SavedConfigurations',
       COUNT(1)
FROM [auto360_configurator_db].[dbo].[SavedConfigurations]
WHERE [ThumbnailUrl] LIKE N'%/storage/images/bmw/i7/%';

SELECT cm.[Id], cm.[Slug], cm.[Name], cm.[Status], cm.[IsDeleted], ci.[Id] AS [ImageId], ci.[Url]
FROM [auto360_catalog_db].[dbo].[CarModels] cm
LEFT JOIN [auto360_catalog_db].[dbo].[CarImages] ci ON ci.[CarModelId] = cm.[Id]
WHERE cm.[Slug] = N'bmw-i7';

SELECT [CarVariantId], [ModelName], [ThumbnailUrl]
FROM [auto360_configurator_db].[dbo].[VariantPriceSnapshots]
WHERE [ModelName] LIKE N'%i7%';
