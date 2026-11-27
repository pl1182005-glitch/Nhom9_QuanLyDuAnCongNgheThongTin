-- ============================================================================
-- AUTO360_DB – Read-Only Seed & Schema Verification Script (SSMS Ready)
-- Server: LAPTOP-89PPR49Q | Database: AUTO360_DB
-- Safe to run anytime: performs SELECT queries only.
-- ============================================================================
USE [AUTO360_DB];
GO

SET NOCOUNT ON;

SELECT COUNT(*) AS TotalBaseTables
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_TYPE = 'BASE TABLE';

SELECT TableName, TotalRows FROM (
    SELECT 1 AS SortOrder, 'Brands' AS TableName, COUNT(*) AS TotalRows FROM Brands
    UNION ALL SELECT 2, 'Segments', COUNT(*) FROM Segments
    UNION ALL SELECT 3, 'BodyTypes', COUNT(*) FROM BodyTypes
    UNION ALL SELECT 4, 'FuelTypes', COUNT(*) FROM FuelTypes
    UNION ALL SELECT 5, 'CarModels', COUNT(*) FROM CarModels
    UNION ALL SELECT 6, 'CarVariants', COUNT(*) FROM CarVariants
    UNION ALL SELECT 7, 'CarSpecifications', COUNT(*) FROM CarSpecifications
    UNION ALL SELECT 8, 'Car3DAssets', COUNT(*) FROM Car3DAssets
    UNION ALL SELECT 9, 'MaterialMappings', COUNT(*) FROM MaterialMappings
    UNION ALL SELECT 10, 'CameraPresets', COUNT(*) FROM CameraPresets
    UNION ALL SELECT 11, 'EnvironmentPresets', COUNT(*) FROM EnvironmentPresets
    UNION ALL SELECT 12, 'OptionGroups', COUNT(*) FROM OptionGroups
    UNION ALL SELECT 13, 'Options', COUNT(*) FROM Options
    UNION ALL SELECT 14, 'VariantOptions', COUNT(*) FROM VariantOptions
    UNION ALL SELECT 15, 'OptionRules', COUNT(*) FROM OptionRules
    UNION ALL SELECT 16, 'Showrooms', COUNT(*) FROM Showrooms
    UNION ALL SELECT 17, 'StaffShowrooms', COUNT(*) FROM StaffShowrooms
    UNION ALL SELECT 18, 'InventoryVehicles', COUNT(*) FROM InventoryVehicles
    UNION ALL SELECT 19, 'AppointmentSlots', COUNT(*) FROM AppointmentSlots
    UNION ALL SELECT 20, 'Appointments', COUNT(*) FROM Appointments
    UNION ALL SELECT 21, 'Configurations', COUNT(*) FROM Configurations
    UNION ALL SELECT 22, 'Orders', COUNT(*) FROM Orders
    UNION ALL SELECT 23, 'Payments', COUNT(*) FROM Payments
    UNION ALL SELECT 24, 'Permissions', COUNT(*) FROM Permissions
    UNION ALL SELECT 25, 'Roles', COUNT(*) FROM Roles
    UNION ALL SELECT 26, 'RolePermissions', COUNT(*) FROM RolePermissions
    UNION ALL SELECT 27, 'Users', COUNT(*) FROM Users
    UNION ALL SELECT 28, 'Banners', COUNT(*) FROM Banners
    UNION ALL SELECT 29, 'Articles', COUNT(*) FROM Articles
    UNION ALL SELECT 30, 'Pages', COUNT(*) FROM Pages
    UNION ALL SELECT 31, 'Promotions', COUNT(*) FROM Promotions
    UNION ALL SELECT 32, 'NavigationItems', COUNT(*) FROM NavigationItems
    UNION ALL SELECT 33, 'SystemSettings', COUNT(*) FROM SystemSettings
) AS Summary
ORDER BY SortOrder;
GO
