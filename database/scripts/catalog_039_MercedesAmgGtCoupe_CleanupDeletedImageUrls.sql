-- =============================================================================
-- AUTO360 Post-Acceptance Cleanup — Remove Deleted Mercedes-Benz AMG GT Coupé Image URLs
-- Databases: auto360_catalog_db, auto360_configurator_db, auto360_inventory_db (verify)
-- Safe to re-run multiple times (idempotent):
--   - Preserves AMG GT Coupé CarModel / CarVariant IDs, Name ('AMG GT Coupé'),
--     Archived status, IsDeleted = 0, and Inventory VIN W1K7X8KB0TA000301 so
--     historical Orders / Quotations / VINs / Appointments / SavedConfigurations remain intact.
--   - Replaces all deleted /storage/images/mercedes-benz/amg-gt-coupe/* image URLs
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

DECLARE @GtCoupeModelId UNIQUEIDENTIFIER;
SELECT @GtCoupeModelId = [Id]
FROM [dbo].[CarModels]
WHERE [Slug] = N'mercedes-amg-gt-coupe' AND [IsDeleted] = 0;

IF @GtCoupeModelId IS NOT NULL
BEGIN
    DECLARE @KeepImageId UNIQUEIDENTIFIER;
    SELECT TOP (1) @KeepImageId = [Id]
    FROM [dbo].[CarImages]
    WHERE [CarModelId] = @GtCoupeModelId
    ORDER BY [IsPrimary] DESC, [DisplayOrder] ASC, [Id] ASC;

    IF @KeepImageId IS NOT NULL
    BEGIN
        UPDATE [dbo].[CarImages]
        SET [CarVariantId] = NULL,
            [Url] = @FallbackUrl,
            [AltText] = N'Mercedes-Benz AMG GT Coupé – ảnh mặc định chung (mẫu xe lưu trữ)',
            [ImageType] = N'Hero',
            [DisplayOrder] = 1,
            [IsPrimary] = 1
        WHERE [Id] = @KeepImageId;

        DELETE FROM [dbo].[CarImages]
        WHERE [CarModelId] = @GtCoupeModelId
          AND [Id] <> @KeepImageId;
    END
END

UPDATE [dbo].[CarImages]
SET [Url] = @FallbackUrl
WHERE [Url] LIKE N'%/storage/images/mercedes-benz/amg-gt-coupe/%';

UPDATE [dbo].[Car3DAssets]
SET [FallbackImageUrl] = @FallbackUrl
WHERE [FallbackImageUrl] LIKE N'%/storage/images/mercedes-benz/amg-gt-coupe/%';

COMMIT TRANSACTION;

-- 2. Clean auto360_configurator_db (preserve AMG GT Coupé name & historical configs)
USE [auto360_configurator_db];
BEGIN TRANSACTION;

UPDATE [dbo].[VariantPriceSnapshots]
SET [ThumbnailUrl] = @FallbackUrl
WHERE [ThumbnailUrl] LIKE N'%/storage/images/mercedes-benz/amg-gt-coupe/%';

UPDATE [dbo].[SavedConfigurations]
SET [ThumbnailUrl] = @FallbackUrl
WHERE [ThumbnailUrl] LIKE N'%/storage/images/mercedes-benz/amg-gt-coupe/%';

COMMIT TRANSACTION;

-- 3. Verification output
SELECT N'auto360_catalog_db.CarImages' AS [Scope],
       COUNT(1) AS [RemainingGtCoupeImageUrls]
FROM [auto360_catalog_db].[dbo].[CarImages]
WHERE [Url] LIKE N'%/storage/images/mercedes-benz/amg-gt-coupe/%'
UNION ALL
SELECT N'auto360_catalog_db.Car3DAssets',
       COUNT(1)
FROM [auto360_catalog_db].[dbo].[Car3DAssets]
WHERE [FallbackImageUrl] LIKE N'%/storage/images/mercedes-benz/amg-gt-coupe/%'
UNION ALL
SELECT N'auto360_configurator_db.VariantPriceSnapshots',
       COUNT(1)
FROM [auto360_configurator_db].[dbo].[VariantPriceSnapshots]
WHERE [ThumbnailUrl] LIKE N'%/storage/images/mercedes-benz/amg-gt-coupe/%'
UNION ALL
SELECT N'auto360_configurator_db.SavedConfigurations',
       COUNT(1)
FROM [auto360_configurator_db].[dbo].[SavedConfigurations]
WHERE [ThumbnailUrl] LIKE N'%/storage/images/mercedes-benz/amg-gt-coupe/%';

SELECT cm.[Id], cm.[Slug], cm.[Name], cm.[Status], cm.[IsDeleted], ci.[Id] AS [ImageId], ci.[Url]
FROM [auto360_catalog_db].[dbo].[CarModels] cm
LEFT JOIN [auto360_catalog_db].[dbo].[CarImages] ci ON ci.[CarModelId] = cm.[Id]
WHERE cm.[Slug] = N'mercedes-amg-gt-coupe';

SELECT [CarVariantId], [ModelName], [ThumbnailUrl]
FROM [auto360_configurator_db].[dbo].[VariantPriceSnapshots]
WHERE [CarVariantId] = '01A21CF2-4DF8-74E2-9097-4AB8330CFBA4' OR [ModelName] LIKE N'%GT Coup%';

SELECT [Id], [Vin], [ModelSlug], [Status]
FROM [auto360_inventory_db].[dbo].[InventoryVehicles]
WHERE [ModelSlug] = N'mercedes-amg-gt-coupe' OR [Vin] = N'W1K7X8KB0TA000301';
