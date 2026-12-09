-- =============================================================================
-- AUTO360 Catalog DB — Idempotent Configurator 3D Option Material & Mesh Mappings
-- Database: auto360_catalog_db
-- Safe to re-run multiple times: preserves existing Car3DAssets & unrelated mappings,
-- prevents duplicates, and aligns 3D metadata with real USDZ materials/meshes.
-- =============================================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

-- -----------------------------------------------------------------------------
-- 1. Lamborghini Revuelto (F1BCAD15-C3EF-4216-A050-1489ABF1BEE1)
--    Add WheelRim (8 alloy rim/spokes prims) + SeatLeather (20 PelleNera + 36 Alcantara/Forato)
-- -----------------------------------------------------------------------------
DECLARE @RevueltoAssetId UNIQUEIDENTIFIER = 'F1BCAD15-C3EF-4216-A050-1489ABF1BEE1';

IF EXISTS (SELECT 1 FROM [Car3DAssets] WHERE [Id] = @RevueltoAssetId AND [IsDeleted] = 0)
BEGIN
    DECLARE @RevueltoWheelPattern NVARCHAR(200) = N'^CarPaintBlack_material_(?:374|376|378|380|415|417|419|421)$';
    IF EXISTS (
        SELECT 1 FROM [MaterialMappings]
        WHERE [Car3DAssetId] = @RevueltoAssetId AND [SemanticRole] = N'WheelRim'
    )
    BEGIN
        UPDATE [MaterialMappings]
        SET [TargetMaterialPattern] = @RevueltoWheelPattern,
            [UseRegex] = 1,
            [DefaultHexColor] = N'#C2C6CD',
            [DefaultFinishType] = N'Metallic',
            [DefaultRoughness] = 0.28,
            [DefaultMetalness] = 0.78,
            [DefaultClearcoat] = 0.35
        WHERE [Car3DAssetId] = @RevueltoAssetId
          AND [SemanticRole] = N'WheelRim'
          AND [Id] = (
              SELECT TOP (1) [Id] FROM [MaterialMappings]
              WHERE [Car3DAssetId] = @RevueltoAssetId AND [SemanticRole] = N'WheelRim'
              ORDER BY [Id] ASC
          );

        DELETE FROM [MaterialMappings]
        WHERE [Car3DAssetId] = @RevueltoAssetId
          AND [SemanticRole] = N'WheelRim'
          AND [TargetMaterialPattern] <> @RevueltoWheelPattern;
    END
    ELSE
    BEGIN
        INSERT INTO [MaterialMappings]
            ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
        VALUES
            (NEWID(), @RevueltoAssetId, N'WheelRim', @RevueltoWheelPattern, 1, N'#C2C6CD', N'Metallic', 0.28, 0.78, 0.35);
    END

    DECLARE @RevueltoSeatPellePattern NVARCHAR(200) = N'^PelleNera_material_(?:47|49|51|53|55|57|59|61|71|73|91|93|95|97|99|101|1629|1631|1645|1647)$';
    DECLARE @RevueltoSeatAlcantaraPattern NVARCHAR(200) = N'^Alcantara(?:Forato)?_material_(?:3|5|43|45|63|65|67|69|87|89|111|554|570|572|574|576|616|645|1617|1619|1621|1623|1625|1627|1633|1635|1637|1639|1641|1643|1649|1651|1653|1655|1661|1663)$';

    IF EXISTS (
        SELECT 1 FROM [MaterialMappings]
        WHERE [Car3DAssetId] = @RevueltoAssetId
          AND [SemanticRole] = N'SeatLeather'
          AND [TargetMaterialPattern] LIKE N'^PelleNera_material_%'
    )
    BEGIN
        UPDATE [MaterialMappings]
        SET [TargetMaterialPattern] = @RevueltoSeatPellePattern,
            [UseRegex] = 1,
            [DefaultHexColor] = N'#232428',
            [DefaultFinishType] = N'Matte',
            [DefaultRoughness] = 0.74,
            [DefaultMetalness] = 0.04,
            [DefaultClearcoat] = 0.04
        WHERE [Car3DAssetId] = @RevueltoAssetId
          AND [SemanticRole] = N'SeatLeather'
          AND [TargetMaterialPattern] LIKE N'^PelleNera_material_%';
    END
    ELSE
    BEGIN
        INSERT INTO [MaterialMappings]
            ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
        VALUES
            (NEWID(), @RevueltoAssetId, N'SeatLeather', @RevueltoSeatPellePattern, 1, N'#232428', N'Matte', 0.74, 0.04, 0.04);
    END

    IF EXISTS (
        SELECT 1 FROM [MaterialMappings]
        WHERE [Car3DAssetId] = @RevueltoAssetId
          AND [SemanticRole] = N'SeatLeather'
          AND [TargetMaterialPattern] LIKE N'^Alcantara%'
    )
    BEGIN
        UPDATE [MaterialMappings]
        SET [TargetMaterialPattern] = @RevueltoSeatAlcantaraPattern,
            [UseRegex] = 1,
            [DefaultHexColor] = N'#232428',
            [DefaultFinishType] = N'Matte',
            [DefaultRoughness] = 0.78,
            [DefaultMetalness] = 0.02,
            [DefaultClearcoat] = 0.02
        WHERE [Car3DAssetId] = @RevueltoAssetId
          AND [SemanticRole] = N'SeatLeather'
          AND [TargetMaterialPattern] LIKE N'^Alcantara%';
    END
    ELSE
    BEGIN
        INSERT INTO [MaterialMappings]
            ([Id], [Car3DAssetId], [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor], [DefaultFinishType], [DefaultRoughness], [DefaultMetalness], [DefaultClearcoat])
        VALUES
            (NEWID(), @RevueltoAssetId, N'SeatLeather', @RevueltoSeatAlcantaraPattern, 1, N'#232428', N'Matte', 0.78, 0.02, 0.02);
    END

    -- Ensure no stray duplicate SeatLeather rows exist on Revuelto beyond these two patterns
    DELETE FROM [MaterialMappings]
    WHERE [Car3DAssetId] = @RevueltoAssetId
      AND [SemanticRole] = N'SeatLeather'
      AND [TargetMaterialPattern] NOT IN (@RevueltoSeatPellePattern, @RevueltoSeatAlcantaraPattern);
END

-- -----------------------------------------------------------------------------
-- 2. BMW M4 Competition (M xDrive & M4 CS)
--    Map real carbon rear spoiler mesh m4_body_Mesh_0_car_body_m4_car_spoiler1_0_435
-- -----------------------------------------------------------------------------
DECLARE @BmwAssets TABLE (AssetId UNIQUEIDENTIFIER NOT NULL);
INSERT INTO @BmwAssets (AssetId) VALUES
    ('01A21CF2-4DF7-7971-A966-97DD8184D90E'),
    ('01A21CF2-5092-7338-81AD-4E08B1F778A6');

DECLARE @BmwSpoilerPattern NVARCHAR(200) = N'm4_body_Mesh_0_car_body_m4_car_spoiler1_0_435';

UPDATE m
SET m.[TargetMeshPattern] = @BmwSpoilerPattern,
    m.[ActionType] = N'ToggleVisibility',
    m.[GroupKey] = NULL,
    m.[DefaultVisible] = 0
FROM [MeshMappings] m
INNER JOIN @BmwAssets b ON b.[AssetId] = m.[Car3DAssetId]
WHERE m.[OptionCode] = N'EXT_REAR_WING_CARBON';

INSERT INTO [MeshMappings] ([Id], [Car3DAssetId], [OptionCode], [TargetMeshPattern], [ActionType], [GroupKey], [DefaultVisible])
SELECT NEWID(), b.[AssetId], N'EXT_REAR_WING_CARBON', @BmwSpoilerPattern, N'ToggleVisibility', NULL, 0
FROM @BmwAssets b
INNER JOIN [Car3DAssets] a ON a.[Id] = b.[AssetId] AND a.[IsDeleted] = 0
WHERE NOT EXISTS (
    SELECT 1 FROM [MeshMappings] m
    WHERE m.[Car3DAssetId] = b.[AssetId]
      AND m.[OptionCode] = N'EXT_REAR_WING_CARBON'
);

-- -----------------------------------------------------------------------------
-- 3. Porsche 911 Carrera (Carrera GTS & Carrera S)
--    - Narrow SeatLeather pattern so plastic upper dash (plast_leather_all) stays charcoal
--    - Remove copied placeholder Rear_Wing MeshMappings (no wing geometry in USDZ)
--    - Align SupportsDoorAnimation = 1 with verified door rig
-- -----------------------------------------------------------------------------
DECLARE @PorscheAssets TABLE (AssetId UNIQUEIDENTIFIER NOT NULL);
INSERT INTO @PorscheAssets (AssetId) VALUES
    ('01A21CF2-4CFA-7CC6-A15C-E6CA12C6A45B'),
    ('01A21CF2-5091-74BE-82F2-E9839860D9C2');

UPDATE m
SET m.[TargetMaterialPattern] = N'^leather_(?:all|door_[12])_(?:leather_int|leather_perforated)',
    m.[UseRegex] = 1
FROM [MaterialMappings] m
INNER JOIN @PorscheAssets p ON p.[AssetId] = m.[Car3DAssetId]
WHERE m.[SemanticRole] = N'SeatLeather';

DELETE m
FROM [MeshMappings] m
INNER JOIN @PorscheAssets p ON p.[AssetId] = m.[Car3DAssetId]
WHERE m.[OptionCode] = N'EXT_REAR_WING_CARBON'
  AND m.[TargetMeshPattern] = N'Rear_Wing';

UPDATE a
SET a.[SupportsDoorAnimation] = 1
FROM [Car3DAssets] a
INNER JOIN @PorscheAssets p ON p.[AssetId] = a.[Id]
WHERE a.[IsDeleted] = 0;

COMMIT TRANSACTION;
