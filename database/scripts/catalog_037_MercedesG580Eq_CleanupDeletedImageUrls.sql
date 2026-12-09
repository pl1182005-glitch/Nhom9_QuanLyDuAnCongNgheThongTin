-- =============================================================================
-- AUTO360 Post-Acceptance Cleanup — Remove Deleted Mercedes-Benz G 580 EQ Image URLs
-- Databases: auto360_catalog_db, auto360_configurator_db
-- Safe to re-run multiple times (idempotent):
--   - Preserves G 580 EQ CarModel / CarVariant IDs, Name ('G 580 EQ'), Archived
--     status, and IsDeleted = 0 so historical Orders / Quotations / VINs /
--     Appointments / SavedConfigurations remain intact.
--   - Replaces all deleted /storage/images/mercedes-benz/g580-eq/* image URLs
--     with the shared neutral fallback /storage/images/poc-coupe-fallback.svg.
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @FallbackUrl NVARCHAR(500) = N'/storage/images/poc-coupe-fallback.svg';

-- 1. Clean auto360_catalog_db
USE [auto360_catalog_db];
BEGIN TRANSACTION;

DECLARE @G580ModelId UNIQUEIDENTIFIER;
SELECT @G580ModelId = [Id]
FROM [dbo].[CarModels]
WHERE [Slug] = N'mercedes-g580-eq' AND [IsDeleted] = 0;

IF @G580ModelId IS NOT NULL
BEGIN
    DECLARE @KeepImageId UNIQUEIDENTIFIER;
    SELECT TOP (1) @KeepImageId = [Id]
    FROM [dbo].[CarImages]
    WHERE [CarModelId] = @G580ModelId
    ORDER BY [IsPrimary] DESC, [DisplayOrder] ASC, [Id] ASC;

    IF @KeepImageId IS NOT NULL
    BEGIN
        UPDATE [dbo].[CarImages]
        SET [CarVariantId] = NULL,
            [Url] = @FallbackUrl,
            [AltText] = N'Mercedes-Benz G 580 EQ – ảnh mặc định chung (mẫu xe lưu trữ)',
            [ImageType] = N'Hero',
            [DisplayOrder] = 1,
            [IsPrimary] = 1
        WHERE [Id] = @KeepImageId;

        DELETE FROM [dbo].[CarImages]
        WHERE [CarModelId] = @G580ModelId
          AND [Id] <> @KeepImageId;
    END
END

UPDATE [dbo].[CarImages]
SET [Url] = @FallbackUrl
WHERE [Url] LIKE N'%/storage/images/mercedes-benz/g580-eq/%';

UPDATE [dbo].[Car3DAssets]
SET [FallbackImageUrl] = @FallbackUrl
WHERE [FallbackImageUrl] LIKE N'%/storage/images/mercedes-benz/g580-eq/%';

COMMIT TRANSACTION;

-- 2. Clean auto360_configurator_db (preserve G 580 EQ name & historical configs)
USE [auto360_configurator_db];
BEGIN TRANSACTION;

UPDATE [dbo].[VariantPriceSnapshots]
SET [ThumbnailUrl] = @FallbackUrl
WHERE [ThumbnailUrl] LIKE N'%/storage/images/mercedes-benz/g580-eq/%';

UPDATE [dbo].[SavedConfigurations]
SET [ThumbnailUrl] = @FallbackUrl
WHERE [ThumbnailUrl] LIKE N'%/storage/images/mercedes-benz/g580-eq/%';

COMMIT TRANSACTION;

-- 3. Verification output
SELECT N'auto360_catalog_db.CarImages' AS [Scope],
       COUNT(1) AS [RemainingG580ImageUrls]
FROM [auto360_catalog_db].[dbo].[CarImages]
WHERE [Url] LIKE N'%/storage/images/mercedes-benz/g580-eq/%'
UNION ALL
SELECT N'auto360_catalog_db.Car3DAssets',
       COUNT(1)
FROM [auto360_catalog_db].[dbo].[Car3DAssets]
WHERE [FallbackImageUrl] LIKE N'%/storage/images/mercedes-benz/g580-eq/%'
UNION ALL
SELECT N'auto360_configurator_db.VariantPriceSnapshots',
       COUNT(1)
FROM [auto360_configurator_db].[dbo].[VariantPriceSnapshots]
WHERE [ThumbnailUrl] LIKE N'%/storage/images/mercedes-benz/g580-eq/%'
UNION ALL
SELECT N'auto360_configurator_db.SavedConfigurations',
       COUNT(1)
FROM [auto360_configurator_db].[dbo].[SavedConfigurations]
WHERE [ThumbnailUrl] LIKE N'%/storage/images/mercedes-benz/g580-eq/%';

SELECT cm.[Id], cm.[Slug], cm.[Name], cm.[Status], cm.[IsDeleted], ci.[Id] AS [ImageId], ci.[Url]
FROM [auto360_catalog_db].[dbo].[CarModels] cm
LEFT JOIN [auto360_catalog_db].[dbo].[CarImages] ci ON ci.[CarModelId] = cm.[Id]
WHERE cm.[Slug] = N'mercedes-g580-eq';

SELECT [CarVariantId], [ModelName], [ThumbnailUrl]
FROM [auto360_configurator_db].[dbo].[VariantPriceSnapshots]
WHERE [ModelName] LIKE N'%G 580%';
