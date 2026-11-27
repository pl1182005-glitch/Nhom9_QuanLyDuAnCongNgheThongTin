-- ============================================================================
-- AUTO360_DB – Idempotent T-SQL Reference Seed Script (Lookups & SystemSettings)
-- Target: Microsoft SQL Server 2022 | Database: AUTO360_DB
-- Note: Full transactional seeding (including Identity users with secure User-Secret
--       passwords, 24 CarModels, 30 CarVariants, 3D assets, Options & Rules) runs
--       automatically via AUTO360.Infrastructure.Persistence.Seed.DatabaseSeeder.
--       This SQL script provides an idempotent SSMS reference seed for core lookups.
-- ============================================================================
USE [AUTO360_DB];
GO

SET NOCOUNT ON;

IF NOT EXISTS (SELECT 1 FROM Segments WHERE Slug = N'supercar')
    INSERT INTO Segments (Id, Name, Slug, Description, DisplayOrder)
    VALUES (NEWID(), N'Siêu xe (Supercar)', N'supercar', N'Hiệu năng đỉnh cao và khí động học đường đua', 1);

IF NOT EXISTS (SELECT 1 FROM Segments WHERE Slug = N'sports')
    INSERT INTO Segments (Id, Name, Slug, Description, DisplayOrder)
    VALUES (NEWID(), N'Xe thể thao (Sports)', N'sports', N'Cảm giác lái thuần khiết, cân bằng tối ưu', 2);

IF NOT EXISTS (SELECT 1 FROM Segments WHERE Slug = N'luxury-sedan')
    INSERT INTO Segments (Id, Name, Slug, Description, DisplayOrder)
    VALUES (NEWID(), N'Sedan Hạng sang', N'luxury-sedan', N'Đẳng cấp doanh nhân và tiện nghi thượng lưu', 3);

IF NOT EXISTS (SELECT 1 FROM Segments WHERE Slug = N'luxury-suv')
    INSERT INTO Segments (Id, Name, Slug, Description, DisplayOrder)
    VALUES (NEWID(), N'SUV Cao cấp', N'luxury-suv', N'Đa dụng hạng sang mạnh mẽ mọi cung đường', 4);

IF NOT EXISTS (SELECT 1 FROM Segments WHERE Slug = N'electric-mobility')
    INSERT INTO Segments (Id, Name, Slug, Description, DisplayOrder)
    VALUES (NEWID(), N'Xe điện thông minh (EV)', N'electric-mobility', N'Kỷ nguyên di chuyển không phát thải', 5);

IF NOT EXISTS (SELECT 1 FROM FuelTypes WHERE Slug = N'electric')
    INSERT INTO FuelTypes (Id, Name, Slug, BadgeLabel, DisplayOrder)
    VALUES (NEWID(), N'Thuần điện (BEV)', N'electric', N'Thuần điện', 1);

IF NOT EXISTS (SELECT 1 FROM FuelTypes WHERE Slug = N'hybrid')
    INSERT INTO FuelTypes (Id, Name, Slug, BadgeLabel, DisplayOrder)
    VALUES (NEWID(), N'Plug-in Hybrid (PHEV)', N'hybrid', N'Hybrid', 2);

IF NOT EXISTS (SELECT 1 FROM FuelTypes WHERE Slug = N'gasoline')
    INSERT INTO FuelTypes (Id, Name, Slug, BadgeLabel, DisplayOrder)
    VALUES (NEWID(), N'Xăng hiệu năng cao', N'gasoline', N'Xăng', 3);

IF NOT EXISTS (SELECT 1 FROM FuelTypes WHERE Slug = N'mild-hybrid')
    INSERT INTO FuelTypes (Id, Name, Slug, BadgeLabel, DisplayOrder)
    VALUES (NEWID(), N'Mild Hybrid', N'mild-hybrid', N'MHEV', 4);

PRINT N'AUTO360_DB core reference lookups verified idempotently.';
GO
