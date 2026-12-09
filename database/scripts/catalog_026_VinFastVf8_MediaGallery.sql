-- =============================================================================
-- AUTO360 Catalog DB — Idempotent VinFast VF 8 Media Gallery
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
WHERE [Slug] = N'vinfast-vf8' AND [IsDeleted] = 0;

IF @ModelId IS NULL
BEGIN
    RAISERROR(N'CarModel vinfast-vf8 not found in auto360_catalog_db.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

DECLARE @HeroUrl NVARCHAR(500) = N'/storage/images/vinfast/vf8/front-three-quarter-green-sunset.webp';

-- 1. Update CarImages idempotently (Hero -> Exterior -> Interior)
DECLARE @Gallery TABLE (
    DisplayOrder INT NOT NULL,
    ImageType NVARCHAR(40) NOT NULL,
    IsPrimary BIT NOT NULL,
    Url NVARCHAR(500) NOT NULL,
    AltText NVARCHAR(250) NOT NULL
);

INSERT INTO @Gallery (DisplayOrder, ImageType, IsPrimary, Url, AltText) VALUES
(1, N'Hero',     1, N'/storage/images/vinfast/vf8/front-three-quarter-green-sunset.webp', N'VinFast VF 8 Lux Plus – góc 3/4 đầu xe màu Xanh Deep Ocean ôm cua cung đường ven biển lúc hoàng hôn cùng dải đèn LED chữ V'),
(2, N'Exterior', 0, N'/storage/images/vinfast/vf8/front-three-quarter-crimson-city.webp', N'VinFast VF 8 Lux Plus – màu Đỏ Crimson nổi bật trước khu đô thị hiện đại với mặt ca-lăng khí động học và mâm 20 inch'),
(3, N'Exterior', 0, N'/storage/images/vinfast/vf8/coastal-highway-green.webp',            N'VinFast VF 8 Lux Plus – góc nhìn từ trên cao tôn dáng SUV điện hạng D cân đối cùng cửa sổ trời toàn cảnh trên cung đường biển'),
(4, N'Interior', 0, N'/storage/images/vinfast/vf8/interior-cockpit-saddle-brown.webp',    N'VinFast VF 8 Lux Plus – khoang lái tối giản bọc da Nâu Saddle Brown sang trọng cùng màn hình giải trí trung tâm 15,6 inch'),
(5, N'Interior', 0, N'/storage/images/vinfast/vf8/interior-family-sunroof.webp',          N'VinFast VF 8 Lux Plus – không gian nội thất rộng rãi cho cả gia đình với cửa sổ trời toàn cảnh và cửa gió hàng ghế sau');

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
        [AltText] = N'VinFast VF 8 Lux Plus – góc 3/4 đầu xe màu Xanh Deep Ocean ôm cua cung đường ven biển lúc hoàng hôn cùng dải đèn LED chữ V',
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

-- 2. Update FallbackImageUrl on active Car3DAssets for VinFast VF 8 if any exist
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
