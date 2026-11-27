using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using AUTO360.Domain.Entities;
using AUTO360.Domain.Enums;
using AUTO360.Domain.Security;
using AUTO360.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace AUTO360.Infrastructure.Persistence.Seed;

public sealed partial class DatabaseSeeder(
    Auto360DbContext db,
    UserManager<ApplicationUser> userManager,
    RoleManager<ApplicationRole> roleManager,
    IConfiguration configuration,
    ILogger<DatabaseSeeder> logger)
{
    public async Task SeedAsync(bool isDevelopment = false, CancellationToken ct = default)
    {
        await SeedPermissionsAndRolesAsync(ct);
        var users = await SeedDevelopmentUsersAsync(isDevelopment, ct);
        var showrooms = await SeedShowroomsAsync(users, ct);
        var lookups = await SeedLookupsAsync(ct);
        var brands = await SeedBrandsAsync(ct);
        var variants = await SeedCatalogAndAssets3DAsync(brands, lookups, ct);
        var options = await SeedConfiguratorAsync(variants, ct);
        await SeedOperationsAndSalesAsync(showrooms, variants, options, users, ct);
        await SeedCmsAndSettingsAsync(users, ct);
    }

    private async Task SeedPermissionsAndRolesAsync(CancellationToken ct)
    {
        var existingCodes = await db.Permissions.Select(p => p.Code).ToHashSetAsync(ct);
        foreach (var (code, module, displayName) in PermissionCodes.All)
        {
            if (!existingCodes.Contains(code))
            {
                db.Permissions.Add(new Permission { Code = code, Module = module, DisplayName = displayName });
            }
        }
        await db.SaveChangesAsync(ct);

        var roleDescriptions = new Dictionary<string, string>
        {
            [RoleNames.SuperAdmin] = "Toàn quyền quản trị hệ thống AUTO360 và phân quyền RBAC",
            [RoleNames.ShowroomManager] = "Quản lý toàn diện chi nhánh showroom được phân công",
            [RoleNames.SalesStaff] = "Tư vấn khách hàng, báo giá, lịch lái thử và đơn hàng chi nhánh",
            [RoleNames.InventoryStaff] = "Quản lý kho xe VIN, nhập xuất chuyển kho và giữ xe",
            [RoleNames.MarketingStaff] = "Quản trị CMS, tin tức, banner, khuyến mãi và media",
            [RoleNames.Accountant] = "Đối soát tiền cọc, xác nhận thanh toán, hoàn tiền và báo cáo tài chính",
            [RoleNames.Content3DManager] = "Quản lý mô hình 3D GLB, mapping mesh/material và option cấu hình",
            [RoleNames.Customer] = "Khách hàng sử dụng Customer Portal, My Garage và đặt xe"
        };

        foreach (var roleName in RoleNames.All)
        {
            if (!await roleManager.RoleExistsAsync(roleName))
            {
                var created = await roleManager.CreateAsync(new ApplicationRole
                {
                    Id = Guid.CreateVersion7(),
                    Name = roleName,
                    Description = roleDescriptions[roleName],
                    IsSystemRole = true
                });
                EnsureIdentitySucceeded(created, $"create role {roleName}");
            }
        }

        var allPerms = await db.Permissions.ToDictionaryAsync(p => p.Code, p => p.Id, ct);
        var allRoles = await roleManager.Roles.ToDictionaryAsync(r => r.Name!, r => r.Id, ct);

        var matrix = new Dictionary<string, string[]>
        {
            [RoleNames.SuperAdmin] = [.. allPerms.Keys],
            [RoleNames.ShowroomManager] =
            [
                PermissionCodes.BrandView, PermissionCodes.VehicleView, PermissionCodes.VehicleCreate,
                PermissionCodes.VehicleUpdate, PermissionCodes.VehiclePublish, PermissionCodes.Asset3DView,
                PermissionCodes.OptionView, PermissionCodes.InventoryView, PermissionCodes.InventoryManage,
                PermissionCodes.OrderView, PermissionCodes.OrderApprove, PermissionCodes.OrderCancel,
                PermissionCodes.PaymentView, PermissionCodes.AppointmentManage, PermissionCodes.CustomerManage,
                PermissionCodes.ReportView, PermissionCodes.ReportExport
            ],
            [RoleNames.SalesStaff] =
            [
                PermissionCodes.BrandView, PermissionCodes.VehicleView, PermissionCodes.OptionView,
                PermissionCodes.InventoryView, PermissionCodes.OrderView, PermissionCodes.OrderApprove,
                PermissionCodes.PaymentView, PermissionCodes.AppointmentManage, PermissionCodes.CustomerManage
            ],
            [RoleNames.InventoryStaff] =
            [
                PermissionCodes.BrandView, PermissionCodes.VehicleView,
                PermissionCodes.InventoryView, PermissionCodes.InventoryManage, PermissionCodes.OrderView
            ],
            [RoleNames.MarketingStaff] =
            [
                PermissionCodes.BrandView, PermissionCodes.BrandCreate, PermissionCodes.BrandUpdate,
                PermissionCodes.VehicleView, PermissionCodes.VehicleCreate, PermissionCodes.VehicleUpdate,
                PermissionCodes.Asset3DView, PermissionCodes.OptionView, PermissionCodes.CmsManage,
                PermissionCodes.ReportView, PermissionCodes.SystemAllShowrooms
            ],
            [RoleNames.Accountant] =
            [
                PermissionCodes.BrandView, PermissionCodes.VehicleView, PermissionCodes.InventoryView,
                PermissionCodes.OrderView, PermissionCodes.PaymentView, PermissionCodes.PaymentConfirm,
                PermissionCodes.PaymentRefund, PermissionCodes.ReportView, PermissionCodes.ReportExport,
                PermissionCodes.SystemAllShowrooms
            ],
            [RoleNames.Content3DManager] =
            [
                PermissionCodes.BrandView, PermissionCodes.VehicleView, PermissionCodes.VehicleUpdate,
                PermissionCodes.Asset3DView, PermissionCodes.Asset3DUpload, PermissionCodes.Asset3DUpdate,
                PermissionCodes.Asset3DDelete, PermissionCodes.OptionView, PermissionCodes.OptionCreate,
                PermissionCodes.OptionUpdate, PermissionCodes.SystemAllShowrooms
            ],
            [RoleNames.Customer] = []
        };

        var existingPairs = await db.RolePermissions
            .Select(rp => new { rp.RoleId, rp.PermissionId })
            .ToListAsync(ct);
        var pairSet = existingPairs.Select(x => (x.RoleId, x.PermissionId)).ToHashSet();

        foreach (var (roleName, permCodes) in matrix)
        {
            var roleId = allRoles[roleName];
            foreach (var permCode in permCodes)
            {
                var permId = allPerms[permCode];
                if (pairSet.Add((roleId, permId)))
                {
                    db.RolePermissions.Add(new RolePermission { RoleId = roleId, PermissionId = permId });
                }
            }
        }
        await db.SaveChangesAsync(ct);
    }

    private async Task<Dictionary<string, ApplicationUser>> SeedDevelopmentUsersAsync(bool isDevelopment, CancellationToken ct)
    {
        var result = new Dictionary<string, ApplicationUser>(StringComparer.OrdinalIgnoreCase);

        if (!isDevelopment)
        {
            logger.LogInformation("Skipping demo account seeding outside Development environment.");
            return result;
        }

        var demoPassword = configuration["Seed:DemoPassword"]
            ?? Environment.GetEnvironmentVariable("AUTO360_DEV_SEED_PASSWORD");

        if (string.IsNullOrWhiteSpace(demoPassword))
        {
            logger.LogWarning("Seed:DemoPassword is not configured in User Secrets; skipping demo user creation.");
            return result;
        }

        var demoAccounts = new (string Key, string Email, string FullName, string Phone, string Role, LeadTemperature? Lead)[]
        {
            ("superadmin", "superadmin@auto360.local", "Nguyễn Minh Quân (Super Admin)", "0901000001", RoleNames.SuperAdmin, null),
            ("manager", "manager.hcm@auto360.local", "Trần Quốc Bảo (Quản lý Showroom Q1)", "0901000002", RoleNames.ShowroomManager, null),
            ("sales", "sales.hcm@auto360.local", "Lê Hoàng Anh (Chuyên viên Kinh doanh)", "0901000003", RoleNames.SalesStaff, null),
            ("inventory", "inventory.hcm@auto360.local", "Phạm Đức Thịnh (Quản lý Kho VIN)", "0901000004", RoleNames.InventoryStaff, null),
            ("marketing", "marketing@auto360.local", "Võ Thanh Thảo (Chuyên viên Marketing)", "0901000005", RoleNames.MarketingStaff, null),
            ("accountant", "accountant@auto360.local", "Đặng Thu Hà (Kế toán trưởng)", "0901000006", RoleNames.Accountant, null),
            ("content3d", "studio3d@auto360.local", "Hoàng Gia Huy (Quản trị 3D Studio)", "0901000007", RoleNames.Content3DManager, null),
            ("customer1", "khachhang1@auto360.local", "Nguyễn Tuấn Kiệt", "0908111222", RoleNames.Customer, LeadTemperature.Hot),
            ("customer2", "khachhang2@auto360.local", "Trần Ngọc Mai", "0908333444", RoleNames.Customer, LeadTemperature.Warm)
        };

        foreach (var acc in demoAccounts)
        {
            var user = await userManager.FindByEmailAsync(acc.Email);
            if (user is null)
            {
                user = new ApplicationUser
                {
                    Id = Guid.CreateVersion7(),
                    UserName = acc.Email,
                    Email = acc.Email,
                    EmailConfirmed = true,
                    FullName = acc.FullName,
                    PhoneNumber = acc.Phone,
                    IsActive = true,
                    LeadTemperature = acc.Lead
                };
                EnsureIdentitySucceeded(await userManager.CreateAsync(user, demoPassword), $"seed user {acc.Email}");
            }

            if (!await userManager.IsInRoleAsync(user, acc.Role))
            {
                EnsureIdentitySucceeded(await userManager.AddToRoleAsync(user, acc.Role), $"assign role {acc.Role} to {acc.Email}");
            }
            result[acc.Key] = user;
        }

        return result;
    }

    private async Task<Dictionary<string, Showroom>> SeedShowroomsAsync(Dictionary<string, ApplicationUser> users, CancellationToken ct)
    {
        var specs = new Showroom[]
        {
            new()
            {
                Code = "SR-HCM-Q1",
                Name = "AUTO360 Flagship Studio TP.HCM",
                Address = "88 Đồng Khởi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh",
                City = "TP. Hồ Chí Minh",
                Phone = "028 3899 3600",
                Email = "hcm@auto360.local",
                OpeningHours = "08:30 – 20:30 (Thứ 2 – Chủ Nhật)",
                Latitude = 10.775658m,
                Longitude = 106.703429m,
                ImageUrl = "/storage/images/poc-coupe-fallback.svg"
            },
            new()
            {
                Code = "SR-HN-TH",
                Name = "AUTO360 Gallery Hà Nội",
                Address = "18 Xuân Diệu, Quận Tây Hồ, Hà Nội",
                City = "Hà Nội",
                Phone = "024 3799 3600",
                Email = "hanoi@auto360.local",
                OpeningHours = "08:30 – 20:00 (Thứ 2 – Chủ Nhật)",
                Latitude = 21.064245m,
                Longitude = 105.823482m,
                ImageUrl = "/storage/images/poc-coupe-fallback.svg"
            },
            new()
            {
                Code = "SR-DN-HC",
                Name = "AUTO360 Lounge Đà Nẵng",
                Address = "246 Bạch Đằng, Quận Hải Châu, Đà Nẵng",
                City = "Đà Nẵng",
                Phone = "0236 388 3600",
                Email = "danang@auto360.local",
                OpeningHours = "08:30 – 19:30 (Thứ 2 – Chủ Nhật)",
                Latitude = 16.067780m,
                Longitude = 108.224930m,
                ImageUrl = "/storage/images/poc-coupe-fallback.svg"
            }
        };

        var existingCodes = await db.Showrooms.IgnoreQueryFilters().Select(s => s.Code).ToHashSetAsync(ct);
        foreach (var sr in specs)
        {
            if (!existingCodes.Contains(sr.Code))
            {
                db.Showrooms.Add(sr);
            }
        }
        await db.SaveChangesAsync(ct);

        var showrooms = await db.Showrooms.ToDictionaryAsync(s => s.Code, ct);
        if (showrooms.TryGetValue("SR-HCM-Q1", out var hcm))
        {
            foreach (var staffKey in new[] { "manager", "sales", "inventory" })
            {
                if (users.TryGetValue(staffKey, out var staffUser))
                {
                    var exists = await db.StaffShowrooms.AnyAsync(
                        ss => ss.UserId == staffUser.Id && ss.ShowroomId == hcm.Id, ct);
                    if (!exists)
                    {
                        db.StaffShowrooms.Add(new StaffShowroom
                        {
                            UserId = staffUser.Id,
                            ShowroomId = hcm.Id,
                            IsPrimary = true
                        });
                    }
                }
            }
            await db.SaveChangesAsync(ct);
        }

        return showrooms;
    }

    private sealed record Lookups(
        Dictionary<string, Segment> Segments,
        Dictionary<string, BodyType> BodyTypes,
        Dictionary<string, FuelType> FuelTypes);

    private async Task<Lookups> SeedLookupsAsync(CancellationToken ct)
    {
        var segs = new Segment[]
        {
            new() { Name = "Siêu xe (Supercar)", Slug = "supercar", Description = "Hiệu năng đỉnh cao và khí động học đường đua", DisplayOrder = 1 },
            new() { Name = "Xe thể thao (Sports)", Slug = "sports", Description = "Cảm giác lái thuần khiết, cân bằng tối ưu", DisplayOrder = 2 },
            new() { Name = "Sedan Hạng sang", Slug = "luxury-sedan", Description = "Đẳng cấp doanh nhân và tiện nghi thượng lưu", DisplayOrder = 3 },
            new() { Name = "SUV Cao cấp", Slug = "luxury-suv", Description = "Đa dụng hạng sang mạnh mẽ mọi cung đường", DisplayOrder = 4 },
            new() { Name = "Xe điện thông minh (EV)", Slug = "electric-mobility", Description = "Kỷ nguyên di chuyển không phát thải", DisplayOrder = 5 }
        };
        var existingSegs = await db.Segments.Select(x => x.Slug).ToHashSetAsync(ct);
        foreach (var s in segs) if (!existingSegs.Contains(s.Slug)) db.Segments.Add(s);

        var bodies = new BodyType[]
        {
            new() { Name = "Coupe", Slug = "coupe", IconName = "coupe", DisplayOrder = 1 },
            new() { Name = "Sedan", Slug = "sedan", IconName = "sedan", DisplayOrder = 2 },
            new() { Name = "SUV", Slug = "suv", IconName = "suv", DisplayOrder = 3 },
            new() { Name = "Roadster / Spider", Slug = "roadster", IconName = "roadster", DisplayOrder = 4 },
            new() { Name = "Gran Turismo", Slug = "gran-turismo", IconName = "gt", DisplayOrder = 5 },
            new() { Name = "MPV / Crossover", Slug = "crossover", IconName = "crossover", DisplayOrder = 6 }
        };
        var existingBodies = await db.BodyTypes.Select(x => x.Slug).ToHashSetAsync(ct);
        foreach (var bt in bodies) if (!existingBodies.Contains(bt.Slug)) db.BodyTypes.Add(bt);

        var fuels = new FuelType[]
        {
            new() { Name = "Thuần điện (BEV)", Slug = "electric", BadgeLabel = "Thuần điện", DisplayOrder = 1 },
            new() { Name = "Plug-in Hybrid (PHEV)", Slug = "hybrid", BadgeLabel = "Hybrid", DisplayOrder = 2 },
            new() { Name = "Xăng hiệu năng cao", Slug = "gasoline", BadgeLabel = "Xăng", DisplayOrder = 3 },
            new() { Name = "Mild Hybrid", Slug = "mild-hybrid", BadgeLabel = "MHEV", DisplayOrder = 4 }
        };
        var existingFuels = await db.FuelTypes.Select(x => x.Slug).ToHashSetAsync(ct);
        foreach (var ft in fuels) if (!existingFuels.Contains(ft.Slug)) db.FuelTypes.Add(ft);

        await db.SaveChangesAsync(ct);

        return new Lookups(
            await db.Segments.ToDictionaryAsync(x => x.Slug, ct),
            await db.BodyTypes.ToDictionaryAsync(x => x.Slug, ct),
            await db.FuelTypes.ToDictionaryAsync(x => x.Slug, ct));
    }

    private async Task<Dictionary<string, Brand>> SeedBrandsAsync(CancellationToken ct)
    {
        var brandSpecs = new (string Name, string Slug, string Country, string Desc, int Order)[]
        {
            ("Porsche", "porsche", "Đức", "Biểu tượng kỹ nghệ xe thể thao chuẩn xác từ Stuttgart.", 1),
            ("BMW", "bmw", "Đức", "Cảm giác lái phấn khích kết hợp công nghệ tương lai từ Munich.", 2),
            ("Mercedes-Benz", "mercedes-benz", "Đức", "Chuẩn mực sang trọng hiện đại và công nghệ an toàn hàng đầu.", 3),
            ("Audi", "audi", "Đức", "Tiên phong công nghệ dẫn động Quattro và ánh sáng kỹ thuật số.", 4),
            ("Ferrari", "ferrari", "Ý", "Huyền thoại siêu xe đường đua và thủ công đỉnh cao từ Maranello.", 5),
            ("Lamborghini", "lamborghini", "Ý", "Thiết kế góc cạnh táo bạo và sức mạnh siêu xe từ Sant'Agata.", 6),
            ("Toyota", "toyota", "Nhật Bản", "Độ bền bỉ chuẩn mực kết hợp công nghệ Hybrid dẫn đầu toàn cầu.", 7),
            ("VinFast", "vinfast", "Việt Nam", "Thương hiệu xe điện thông minh vươn tầm quốc tế của Việt Nam.", 8)
        };

        var existing = await db.Brands.IgnoreQueryFilters().Select(b => b.Slug).ToHashSetAsync(ct);
        foreach (var b in brandSpecs)
        {
            if (!existing.Contains(b.Slug))
            {
                db.Brands.Add(new Brand
                {
                    Name = b.Name,
                    Slug = b.Slug,
                    Country = b.Country,
                    Description = b.Desc,
                    LogoUrl = "/storage/images/poc-coupe-fallback.svg",
                    BannerUrl = "/storage/images/poc-coupe-fallback.svg",
                    DisplayOrder = b.Order,
                    IsActive = true
                });
            }
        }
        await db.SaveChangesAsync(ct);
        return await db.Brands.ToDictionaryAsync(b => b.Slug, ct);
    }

    private async Task<List<CarVariant>> SeedCatalogAndAssets3DAsync(
        Dictionary<string, Brand> brands,
        Lookups lookups,
        CancellationToken ct)
    {
        var glbDiskPath = ResolveStoragePath("models", "poc-coupe.glb");
        var (glbSize, glbSha256) = File.Exists(glbDiskPath)
            ? ComputeFileStats(glbDiskPath)
            : (590_280L, "5578d3d76fa7e1e9000000000000000000000000000000000000000000000000");

        var catalogData = new (string Brand, string Seg, string Body, string Fuel, string Model, string Slug, string Tagline, int Year, bool Featured, bool NewRel, string Trim, decimal Price, int Hp, int Torque, decimal Accel, int TopSpeed, byte Seats, string Drive, string Trans, bool Has3D)[]
        {
            ("porsche", "sports", "coupe", "gasoline", "911 Carrera", "porsche-911-carrera", "Biểu tượng thể thao vượt thời gian (dữ liệu minh họa).", 2026, true, true, "Carrera GTS", 9_450_000_000m, 541, 610, 3.0m, 312, 4, "RWD", "PDK 8 cấp", true),
            ("porsche", "electric-mobility", "gran-turismo", "electric", "Taycan", "porsche-taycan", "Linh hồn xe thể thao thuần điện (dữ liệu minh họa).", 2026, true, true, "Turbo GT", 8_990_000_000m, 789, 1240, 2.3m, 290, 4, "AWD", "Tự động 2 cấp điện", true),
            ("porsche", "luxury-suv", "suv", "hybrid", "Cayenne Coupé", "porsche-cayenne-coupe", "SUV thể thao đa dụng hạng sang (dữ liệu minh họa).", 2026, false, false, "E-Hybrid", 6_790_000_000m, 470, 650, 4.9m, 254, 5, "AWD", "Tiptronic S 8 cấp", false),

            ("bmw", "sports", "coupe", "gasoline", "M4 Competition", "bmw-m4-competition", "Hiệu năng đường đua M Motorsport (dữ liệu minh họa).", 2026, true, false, "M xDrive", 5_690_000_000m, 530, 650, 3.5m, 290, 4, "AWD", "M Steptronic 8 cấp", true),
            ("bmw", "electric-mobility", "sedan", "electric", "i7", "bmw-i7", "Kiệt tác sedan điện thượng lưu (dữ liệu minh họa).", 2026, false, true, "xDrive60 Excellence", 7_199_000_000m, 544, 745, 4.7m, 240, 5, "AWD", "Đơn cấp điện", false),
            ("bmw", "luxury-suv", "suv", "hybrid", "XM", "bmw-xm", "SUV hiệu năng cao M Hybrid (dữ liệu minh họa).", 2026, false, false, "Label Red", 10_999_000_000m, 748, 1000, 3.8m, 290, 5, "AWD", "M Steptronic 8 cấp", false),

            ("mercedes-benz", "sports", "coupe", "gasoline", "AMG GT Coupé", "mercedes-amg-gt-coupe", "Thủ công một kỹ sư – một động cơ (dữ liệu minh họa).", 2026, true, true, "AMG GT 63 4MATIC+", 11_490_000_000m, 585, 800, 3.2m, 315, 4, "AWD", "AMG SPEEDSHIFT MCT 9G", true),
            ("mercedes-benz", "luxury-sedan", "sedan", "mild-hybrid", "S-Class Maybach", "mercedes-maybach-s680", "Chuẩn mực xa hoa cho doanh nhân (dữ liệu minh họa).", 2026, true, false, "S 680 4MATIC", 15_990_000_000m, 612, 900, 4.5m, 250, 4, "AWD", "9G-TRONIC", false),
            ("mercedes-benz", "luxury-suv", "suv", "electric", "G 580 EQ", "mercedes-g580-eq", "Huyền thoại địa hình bước vào kỷ nguyên điện (dữ liệu minh họa).", 2026, false, true, "Edition One", 8_680_000_000m, 587, 1164, 4.7m, 180, 5, "AWD", "4 mô-tơ độc lập", false),

            ("audi", "electric-mobility", "gran-turismo", "electric", "RS e-tron GT", "audi-rs-etron-gt", "Gran Turismo thuần điện chuẩn Quattro (dữ liệu minh họa).", 2026, true, false, "Performance", 6_490_000_000m, 925, 1027, 2.5m, 250, 4, "AWD", "2 cấp điện", false),
            ("audi", "luxury-suv", "suv", "mild-hybrid", "RS Q8", "audi-rs-q8", "SUV coupe thể thao đầy uy lực (dữ liệu minh họa).", 2026, false, false, "Performance", 7_850_000_000m, 640, 850, 3.6m, 305, 5, "AWD", "Tiptronic 8 cấp", false),
            ("audi", "luxury-sedan", "sedan", "mild-hybrid", "A8 L", "audi-a8l", "Tinh giản hiện đại và công nghệ ánh sáng (dữ liệu minh họa).", 2026, false, false, "55 TFSI Quattro", 5_490_000_000m, 340, 500, 5.7m, 250, 5, "AWD", "Tiptronic 8 cấp", false),

            ("ferrari", "supercar", "coupe", "hybrid", "296 GTB", "ferrari-296-gtb", "Siêu xe V6 Hybrid sắc bén từ Maranello (dữ liệu minh họa).", 2026, true, true, "Assetto Fiorano", 23_500_000_000m, 830, 740, 2.9m, 330, 2, "RWD", "F1 DCT 8 cấp", false),
            ("ferrari", "supercar", "roadster", "gasoline", "12Cilindri Spider", "ferrari-12cilindri-spider", "Bản giao hưởng V12 hút khí tự nhiên (dữ liệu minh họa).", 2026, false, true, "Spider V12", 32_800_000_000m, 830, 678, 2.95m, 340, 2, "RWD", "F1 DCT 8 cấp", false),
            ("ferrari", "luxury-suv", "suv", "gasoline", "Purosangue", "ferrari-purosangue", "Siêu SUV 4 cửa thuần chất Ferrari (dữ liệu minh họa).", 2026, false, false, "V12 Standard", 39_000_000_000m, 725, 716, 3.3m, 310, 4, "AWD", "DCT 8 cấp", false),

            ("lamborghini", "supercar", "coupe", "hybrid", "Revuelto", "lamborghini-revuelto", "Siêu xe V12 Plug-in Hybrid HPEV (dữ liệu minh họa).", 2026, true, true, "HPEV V12", 43_990_000_000m, 1015, 1062, 2.5m, 350, 2, "AWD", "DCT 8 cấp", false),
            ("lamborghini", "supercar", "coupe", "hybrid", "Temerario", "lamborghini-temerario", "Siêu xe V8 tăng áp kép vòng tua 10.000 rpm (dữ liệu minh họa).", 2026, false, true, "Alleggerita", 24_900_000_000m, 920, 730, 2.7m, 343, 2, "AWD", "DCT 8 cấp", false),
            ("lamborghini", "luxury-suv", "suv", "hybrid", "Urus SE", "lamborghini-urus-se", "Siêu SUV Hybrid mạnh mẽ nhất phân khúc (dữ liệu minh họa).", 2026, false, false, "SE PHEV", 16_500_000_000m, 800, 950, 3.4m, 312, 5, "AWD", "Tự động 8 cấp", false),

            ("toyota", "sports", "coupe", "gasoline", "GR Supra", "toyota-gr-supra", "Xe thể thao coupe thuần chất GAZOO Racing (dữ liệu minh họa).", 2026, false, false, "3.0 RZ", 3_250_000_000m, 387, 500, 4.1m, 250, 2, "RWD", "Tự động 8 cấp", false),
            ("toyota", "luxury-suv", "suv", "hybrid", "Land Cruiser 300", "toyota-land-cruiser-300", "Vua địa hình sang trọng bền bỉ (dữ liệu minh họa).", 2026, false, false, "VX-R Hybrid", 4_580_000_000m, 457, 790, 6.2m, 210, 7, "AWD", "Tự động 10 cấp", false),
            ("toyota", "luxury-sedan", "sedan", "hybrid", "Camry", "toyota-camry-hev", "Sedan doanh nhân tiết kiệm nhiên liệu Hybrid (dữ liệu minh họa).", 2026, false, false, "2.5 HEV Top", 1_530_000_000m, 234, 221, 7.2m, 200, 5, "FWD", "e-CVT", false),

            ("vinfast", "electric-mobility", "suv", "electric", "VF 9", "vinfast-vf9", "SUV điện full-size hạng E tiên phong (dữ liệu minh họa).", 2026, true, true, "Plus 6 chỗ Ghế cơ trưởng", 1_699_000_000m, 402, 620, 6.5m, 200, 6, "AWD", "Đơn cấp điện", false),
            ("vinfast", "electric-mobility", "suv", "electric", "VF 8", "vinfast-vf8", "SUV điện thông minh chuẩn toàn cầu (dữ liệu minh họa).", 2026, false, false, "Lux Plus", 1_359_000_000m, 402, 620, 5.5m, 200, 5, "AWD", "Đơn cấp điện", false),
            ("vinfast", "electric-mobility", "crossover", "electric", "VF 7", "vinfast-vf7", "C-SUV điện thiết kế tương lai đầy cá tính (dữ liệu minh họa).", 2026, false, true, "Plus Trần kính", 999_000_000m, 349, 500, 5.8m, 175, 5, "AWD", "Đơn cấp điện", false)
        };

        var existingModelSlugs = await db.CarModels.IgnoreQueryFilters().Select(m => m.Slug).ToHashSetAsync(ct);
        foreach (var c in catalogData)
        {
            if (existingModelSlugs.Contains(c.Slug)) continue;

            var model = new CarModel
            {
                BrandId = brands[c.Brand].Id,
                SegmentId = lookups.Segments[c.Seg].Id,
                BodyTypeId = lookups.BodyTypes[c.Body].Id,
                Name = c.Model,
                Slug = c.Slug,
                Tagline = c.Tagline,
                Description = $"{brands[c.Brand].Name} {c.Model} – {c.Tagline} Thông số và giá niêm yết là dữ liệu minh họa phục vụ hệ thống showroom AUTO360.",
                LaunchYear = c.Year,
                Status = PublishStatus.Published,
                IsFeatured = c.Featured,
                IsNewRelease = c.NewRel,
                IsIllustrativeData = true,
                SeoTitle = $"{brands[c.Brand].Name} {c.Model} | AUTO360",
                SeoDescription = c.Tagline
            };

            var variant = BuildVariant(model, lookups.FuelTypes[c.Fuel].Id, c.Brand, c.Trim, c.Year, c.Price, c.Hp, c.Torque, c.Accel, c.TopSpeed, c.Seats, c.Drive, c.Trans, isDefault: true);
            model.Images.Add(new CarImage
            {
                CarVariant = variant,
                Url = "/storage/images/poc-coupe-fallback.svg",
                AltText = $"{brands[c.Brand].Name} {c.Model} {c.Trim}",
                ImageType = CarImageType.Hero,
                DisplayOrder = 1,
                IsPrimary = true
            });

            if (c.Has3D)
            {
                variant.Assets3D.Add(BuildPlaceholderAsset($"{brands[c.Brand].Name} {c.Model}", glbSize, glbSha256));
            }

            model.Variants.Add(variant);
            db.CarModels.Add(model);
        }
        await db.SaveChangesAsync(ct);

        // Normalize any pre-existing non-ASCII variant slugs cleanly (e.g. Vietnamese diacritics)
        var allVariantsBeforeMulti = await db.CarVariants.Include(v => v.CarModel).ToListAsync(ct);
        foreach (var v in allVariantsBeforeMulti)
        {
            var normalized = ToAsciiSlug(v.Slug);
            if (!string.Equals(v.Slug, normalized, StringComparison.Ordinal))
            {
                v.Slug = normalized;
            }
        }
        await db.SaveChangesAsync(ct);

        // Add secondary trim variants for flagship models so multi-variant selection is seeded across brands
        var secondaryTrims = new (string ModelSlug, string FuelSlug, string BrandSlug, string Trim, int Year, decimal Price, int Hp, int Torque, decimal Accel, int TopSpeed, byte Seats, string Drive, string Trans, bool Has3D)[]
        {
            ("porsche-911-carrera", "gasoline", "porsche", "Carrera S", 2026, 8_290_000_000m, 480, 530, 3.3m, 308, 4, "RWD", "PDK 8 cấp", true),
            ("porsche-taycan", "electric", "porsche", "4S Cross Turismo", 2026, 6_150_000_000m, 598, 710, 3.8m, 240, 4, "AWD", "Tự động 2 cấp điện", true),
            ("bmw-m4-competition", "gasoline", "bmw", "M4 CS", 2026, 6_890_000_000m, 550, 650, 3.4m, 302, 4, "AWD", "M Steptronic 8 cấp", true),
            ("mercedes-amg-gt-coupe", "gasoline", "mercedes-benz", "AMG GT 43", 2026, 8_490_000_000m, 421, 500, 4.6m, 280, 4, "RWD", "AMG SPEEDSHIFT MCT 9G", false),
            ("ferrari-296-gtb", "hybrid", "ferrari", "296 GTS Spider", 2026, 25_900_000_000m, 830, 740, 2.9m, 330, 2, "RWD", "F1 DCT 8 cấp", false),
            ("vinfast-vf9", "electric", "vinfast", "Eco 7 chỗ", 2026, 1_499_000_000m, 402, 620, 6.8m, 200, 7, "AWD", "Đơn cấp điện", false)
        };

        var modelsBySlug = await db.CarModels.ToDictionaryAsync(m => m.Slug, ct);
        var existingVariantSlugs = await db.CarVariants.IgnoreQueryFilters().Select(v => v.Slug).ToHashSetAsync(ct);

        foreach (var t in secondaryTrims)
        {
            if (!modelsBySlug.TryGetValue(t.ModelSlug, out var model)) continue;
            var slug = ToAsciiSlug($"{t.ModelSlug}-{t.Trim}");
            if (existingVariantSlugs.Contains(slug)) continue;

            var variant = BuildVariant(model, lookups.FuelTypes[t.FuelSlug].Id, t.BrandSlug, t.Trim, t.Year, t.Price, t.Hp, t.Torque, t.Accel, t.TopSpeed, t.Seats, t.Drive, t.Trans, isDefault: false);
            if (t.Has3D)
            {
                variant.Assets3D.Add(BuildPlaceholderAsset($"{brands[t.BrandSlug].Name} {model.Name} {t.Trim}", glbSize, glbSha256));
            }
            db.CarVariants.Add(variant);
            existingVariantSlugs.Add(slug);
        }
        await db.SaveChangesAsync(ct);

        var envSpecs = new EnvironmentPreset[]
        {
            new() { Code = "OBSIDIAN_STUDIO", Name = "Studio Đêm Obsidian", BackgroundColorHex = "#08090B", FloorColorHex = "#0D0E12", FloorRoughness = 0.32m, AmbientIntensity = 0.28m, KeyLightIntensity = 1.45m, IsNightMode = true, IsDefault = true },
            new() { Code = "PLATINUM_GALLERY", Name = "Phòng trưng bày Ánh sáng Ngày", BackgroundColorHex = "#1E2127", FloorColorHex = "#262A31", FloorRoughness = 0.38m, AmbientIntensity = 0.60m, KeyLightIntensity = 2.20m, IsNightMode = false, IsDefault = false },
            new() { Code = "CARBON_NIGHT", Name = "Đêm Đô thị Carbon", BackgroundColorHex = "#050608", FloorColorHex = "#0A0B0F", FloorRoughness = 0.25m, AmbientIntensity = 0.20m, KeyLightIntensity = 1.15m, IsNightMode = true, IsDefault = false }
        };
        var existingEnvs = await db.EnvironmentPresets.Select(e => e.Code).ToHashSetAsync(ct);
        foreach (var ep in envSpecs) if (!existingEnvs.Contains(ep.Code)) db.EnvironmentPresets.Add(ep);
        await db.SaveChangesAsync(ct);

        return await db.CarVariants.Include(v => v.CarModel).ThenInclude(m => m.Brand).OrderBy(v => v.Slug).ToListAsync(ct);
    }

    private static CarVariant BuildVariant(
        CarModel model, Guid fuelTypeId, string brandSlug, string trim, int year, decimal price,
        int hp, int torque, decimal accel, int topSpeed, byte seats, string drive, string trans, bool isDefault)
    {
        var variant = new CarVariant
        {
            CarModel = model,
            CarModelId = model.Id,
            FuelTypeId = fuelTypeId,
            Name = trim,
            Slug = ToAsciiSlug($"{model.Slug}-{trim}"),
            TrimCode = $"{brandSlug[..Math.Min(3, brandSlug.Length)].ToUpperInvariant()}-{year}",
            ModelYear = year,
            BasePrice = price,
            DepositAmount = Math.Max(50_000_000m, Math.Round(price * 0.05m / 10_000_000m) * 10_000_000m),
            Seats = seats,
            Doors = seats <= 2 ? (byte)2 : (byte)4,
            Horsepower = hp,
            TorqueNm = torque,
            AccelerationZeroToHundred = accel,
            TopSpeedKmh = topSpeed,
            Drivetrain = drive,
            Transmission = trans,
            Status = PublishStatus.Published,
            IsDefaultVariant = isDefault
        };

        variant.Specifications.Add(new CarSpecification { Category = "Hiệu năng", SpecKey = "power", SpecLabel = "Công suất cực đại", SpecValue = $"{hp}", Unit = "HP", DisplayOrder = 1 });
        variant.Specifications.Add(new CarSpecification { Category = "Hiệu năng", SpecKey = "torque", SpecLabel = "Mô-men xoắn cực đại", SpecValue = $"{torque}", Unit = "Nm", DisplayOrder = 2 });
        variant.Specifications.Add(new CarSpecification { Category = "Hiệu năng", SpecKey = "accel", SpecLabel = "Tăng tốc 0–100 km/h", SpecValue = $"{accel:0.0#}", Unit = "giây", DisplayOrder = 3 });
        variant.Specifications.Add(new CarSpecification { Category = "Hiệu năng", SpecKey = "top_speed", SpecLabel = "Tốc độ tối đa", SpecValue = $"{topSpeed}", Unit = "km/h", DisplayOrder = 4 });
        variant.Specifications.Add(new CarSpecification { Category = "Truyền động", SpecKey = "drivetrain", SpecLabel = "Hệ dẫn động", SpecValue = drive, DisplayOrder = 5 });
        variant.Specifications.Add(new CarSpecification { Category = "Truyền động", SpecKey = "transmission", SpecLabel = "Hộp số", SpecValue = trans, DisplayOrder = 6 });
        return variant;
    }

    private static Car3DAsset BuildPlaceholderAsset(string title, long glbSize, string glbSha256)
    {
        var asset = new Car3DAsset
        {
            Version = 1,
            AssetName = $"{title} – Technical 3D Placeholder",
            GlbPath = "/storage/models/poc-coupe.glb",
            FileSizeBytes = glbSize,
            Sha256Checksum = glbSha256,
            CompressionType = CompressionType.None,
            FallbackImageUrl = "/storage/images/poc-coupe-fallback.svg",
            ScaleFactor = 1.0m,
            IsPlaceholder = true,
            IsActive = true
        };
        asset.MaterialMappings.Add(new MaterialMapping { SemanticRole = SemanticMaterialRole.BodyPaint, TargetMaterialPattern = "Mat_BodyPaint", DefaultHexColor = "#D71920", DefaultFinishType = PaintFinishType.Metallic, DefaultMetalness = 0.78m, DefaultRoughness = 0.24m, DefaultClearcoat = 1.0m });
        asset.MaterialMappings.Add(new MaterialMapping { SemanticRole = SemanticMaterialRole.BrakeCaliper, TargetMaterialPattern = "Mat_BrakeCaliper", DefaultHexColor = "#D71920" });
        asset.MaterialMappings.Add(new MaterialMapping { SemanticRole = SemanticMaterialRole.WheelRim, TargetMaterialPattern = "Mat_RimMetal", DefaultHexColor = "#C2C6CD" });
        asset.MaterialMappings.Add(new MaterialMapping { SemanticRole = SemanticMaterialRole.SeatLeather, TargetMaterialPattern = "Mat_InteriorLeather", DefaultHexColor = "#232428" });
        asset.MaterialMappings.Add(new MaterialMapping { SemanticRole = SemanticMaterialRole.Headlight, TargetMaterialPattern = "Mat_Headlight" });
        asset.MaterialMappings.Add(new MaterialMapping { SemanticRole = SemanticMaterialRole.Taillight, TargetMaterialPattern = "Mat_Taillight" });
        asset.MeshMappings.Add(new MeshMapping { OptionCode = "EXT_REAR_WING_CARBON", TargetMeshPattern = "Rear_Wing", ActionType = MeshActionType.ToggleVisibility, DefaultVisible = true });
        asset.CameraPresets.Add(new CameraPreset { PresetCode = "CINEMATIC", Label = "Điện ảnh", PosX = 4.5m, PosY = 1.75m, PosZ = 4.6m, TargetY = 0.55m, Fov = 38m, LinkedOptionGroupCode = "EXTERIOR", DisplayOrder = 1 });
        asset.CameraPresets.Add(new CameraPreset { PresetCode = "FRONT", Label = "Phía trước", PosX = 0m, PosY = 1.35m, PosZ = 5.4m, TargetY = 0.55m, Fov = 38m, DisplayOrder = 2 });
        asset.CameraPresets.Add(new CameraPreset { PresetCode = "REAR", Label = "Phía sau", PosX = 0m, PosY = 1.45m, PosZ = -5.4m, TargetY = 0.55m, Fov = 38m, DisplayOrder = 3 });
        asset.CameraPresets.Add(new CameraPreset { PresetCode = "WHEELS", Label = "Mâm & Phanh", PosX = 2.7m, PosY = 0.72m, PosZ = 2.25m, TargetX = 0.85m, TargetY = 0.36m, TargetZ = 1.35m, Fov = 34m, LinkedOptionGroupCode = "WHEELS", DisplayOrder = 4 });
        asset.CameraPresets.Add(new CameraPreset { PresetCode = "INTERIOR", Label = "Nội thất", PosX = 0.35m, PosY = 1.25m, PosZ = -0.35m, TargetY = 0.76m, TargetZ = 0.65m, Fov = 50m, LinkedOptionGroupCode = "INTERIOR", DisplayOrder = 5 });
        return asset;
    }

    private async Task<Dictionary<string, Option>> SeedConfiguratorAsync(List<CarVariant> variants, CancellationToken ct)
    {
        var groupSpecs = new OptionGroup[]
        {
            new() { Code = "EXTERIOR", Name = "Ngoại thất", Description = "Màu sơn PBR, khí động học và kẹp phanh", LinkedCameraPresetCode = "CINEMATIC", SelectionMode = OptionSelectionMode.Multiple, DisplayOrder = 1 },
            new() { Code = "WHEELS", Name = "Mâm & Lốp xe", Description = "Thiết kế mâm đúc, kích thước và màu sơn mâm", LinkedCameraPresetCode = "WHEELS", SelectionMode = OptionSelectionMode.Single, DisplayOrder = 2 },
            new() { Code = "INTERIOR", Name = "Nội thất", Description = "Chất liệu da cao cấp, màu ghế và ốp trang trí", LinkedCameraPresetCode = "INTERIOR", SelectionMode = OptionSelectionMode.Multiple, DisplayOrder = 3 },
            new() { Code = "PERFORMANCE", Name = "Vận hành & Hiệu năng", Description = "Phanh gốm, hệ thống treo và ống xả thể thao", LinkedCameraPresetCode = "CINEMATIC", SelectionMode = OptionSelectionMode.Multiple, DisplayOrder = 4 },
            new() { Code = "TECHNOLOGY", Name = "Công nghệ & Tiện nghi", Description = "HUD, Camera 360, âm thanh Hi-End và hỗ trợ lái", LinkedCameraPresetCode = "INTERIOR", SelectionMode = OptionSelectionMode.Multiple, DisplayOrder = 5 },
            new() { Code = "PACKAGES", Name = "Gói trang bị", Description = "Các gói nâng cấp đồng bộ tối ưu chi phí", LinkedCameraPresetCode = "CINEMATIC", SelectionMode = OptionSelectionMode.Multiple, DisplayOrder = 6 }
        };
        var existingGroupCodes = await db.OptionGroups.Select(g => g.Code).ToHashSetAsync(ct);
        foreach (var g in groupSpecs) if (!existingGroupCodes.Contains(g.Code)) db.OptionGroups.Add(g);
        await db.SaveChangesAsync(ct);

        var groups = await db.OptionGroups.ToDictionaryAsync(g => g.Code, ct);

        var optionSpecs = new Option[]
        {
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "PAINT_RACING_RED_MET", SubCategory = "Paint", Name = "Đỏ Đua Ánh Kim (Racing Red)", HexColor = "#D71920", PaintFinish = PaintFinishType.Metallic, Metalness = 0.78m, Roughness = 0.24m, Clearcoat = 1.00m, ClearcoatRoughness = 0.08m, DefaultPriceDelta = 0m },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "PAINT_OBSIDIAN_GLOSS", SubCategory = "Paint", Name = "Đen Obsidian Bóng", HexColor = "#111317", PaintFinish = PaintFinishType.Glossy, Metalness = 0.15m, Roughness = 0.22m, Clearcoat = 1.00m, ClearcoatRoughness = 0.06m, DefaultPriceDelta = 0m },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "PAINT_PLATINUM_PEARL", SubCategory = "Paint", Name = "Trắng Platinum Ngọc Trai", HexColor = "#ECEEF1", PaintFinish = PaintFinishType.Pearl, Metalness = 0.62m, Roughness = 0.18m, Clearcoat = 1.00m, ClearcoatRoughness = 0.04m, DefaultPriceDelta = 85_000_000m },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "PAINT_TITANIUM_MET", SubCategory = "Paint", Name = "Bạc Titanium Ánh Kim", HexColor = "#9EA5AE", PaintFinish = PaintFinishType.Metallic, Metalness = 0.78m, Roughness = 0.24m, Clearcoat = 1.00m, ClearcoatRoughness = 0.08m, DefaultPriceDelta = 65_000_000m },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "PAINT_STEALTH_MATTE", SubCategory = "Paint", Name = "Xám Carbon Nhám Satin", HexColor = "#2D3138", PaintFinish = PaintFinishType.Matte, Metalness = 0.45m, Roughness = 0.62m, Clearcoat = 0.12m, ClearcoatRoughness = 0.45m, DefaultPriceDelta = 145_000_000m },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "PAINT_COBALT_MET", SubCategory = "Paint", Name = "Xanh Cobalt Thể Thao", HexColor = "#15428B", PaintFinish = PaintFinishType.Metallic, Metalness = 0.78m, Roughness = 0.24m, Clearcoat = 1.00m, ClearcoatRoughness = 0.08m, DefaultPriceDelta = 92_000_000m },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "EXT_REAR_WING_CARBON", SubCategory = "Spoiler", Name = "Cánh gió sau Carbon GT", Description = "Tăng lực ép khí động học cầu sau ở tốc độ cao", DefaultPriceDelta = 135_000_000m },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "CALIPER_RED", SubCategory = "BrakeCaliper", Name = "Kẹp phanh Đỏ Thể Thao", HexColor = "#D71920", DefaultPriceDelta = 0m },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "CALIPER_YELLOW_PCCB", SubCategory = "BrakeCaliper", Name = "Kẹp phanh Gốm Vàng PCCB", HexColor = "#E5B80B", DefaultPriceDelta = 45_000_000m },
            new() { OptionGroupId = groups["WHEELS"].Id, Code = "WHEEL_20_TITANIUM", SubCategory = "RimDesign", Name = "Mâm đúc 20 inch Bạc Titanium", HexColor = "#C2C6CD", DefaultPriceDelta = 0m },
            new() { OptionGroupId = groups["WHEELS"].Id, Code = "WHEEL_21_SATIN_BLACK", SubCategory = "RimDesign", Name = "Mâm thể thao 21 inch Đen Satin", HexColor = "#1E2025", DefaultPriceDelta = 95_000_000m },
            new() { OptionGroupId = groups["WHEELS"].Id, Code = "WHEEL_21_FORGED_AURUM", SubCategory = "RimDesign", Name = "Mâm rèn 21 inch Vàng Aurum", HexColor = "#9E8555", DefaultPriceDelta = 148_000_000m },
            new() { OptionGroupId = groups["INTERIOR"].Id, Code = "INT_OBSIDIAN_LEATHER", SubCategory = "SeatColor", Name = "Da Nappa Đen Obsidian", HexColor = "#232428", DefaultPriceDelta = 0m },
            new() { OptionGroupId = groups["INTERIOR"].Id, Code = "INT_BORDEAUX_LEATHER", SubCategory = "SeatColor", Name = "Da Nappa Đỏ Bordeaux", HexColor = "#691B22", DefaultPriceDelta = 88_000_000m },
            new() { OptionGroupId = groups["INTERIOR"].Id, Code = "INT_COGNAC_LEATHER", SubCategory = "SeatColor", Name = "Da Nâu Cognac Cổ Điển", HexColor = "#7A4A2A", DefaultPriceDelta = 96_000_000m },
            new() { OptionGroupId = groups["INTERIOR"].Id, Code = "INT_TRIM_CARBON", SubCategory = "Trim", Name = "Ốp nội thất sợi Carbon Mờ", DefaultPriceDelta = 72_000_000m },
            new() { OptionGroupId = groups["PERFORMANCE"].Id, Code = "PERF_CERAMIC_BRAKES", SubCategory = "Brakes", Name = "Hệ thống phanh Gốm Carbon (PCCB)", DefaultPriceDelta = 420_000_000m },
            new() { OptionGroupId = groups["PERFORMANCE"].Id, Code = "PERF_SPORT_EXHAUST", SubCategory = "Engine", Name = "Hệ thống ống xả Thể thao Chủ động", DefaultPriceDelta = 140_000_000m },
            new() { OptionGroupId = groups["TECHNOLOGY"].Id, Code = "TECH_HUD_360", SubCategory = "Tech", Name = "Màn hình HUD & Camera 360 độ 3D", DefaultPriceDelta = 68_000_000m },
            new() { OptionGroupId = groups["TECHNOLOGY"].Id, Code = "TECH_HIEND_AUDIO", SubCategory = "Tech", Name = "Hệ thống âm thanh Burmester 3D High-End", DefaultPriceDelta = 185_000_000m },
            new() { OptionGroupId = groups["TECHNOLOGY"].Id, Code = "TECH_ADAS_PRO", SubCategory = "Tech", Name = "Gói Hỗ trợ Lái Thông minh ADAS Pro", DefaultPriceDelta = 112_000_000m },
            new() { OptionGroupId = groups["PACKAGES"].Id, Code = "PKG_CARBON_SPORT", SubCategory = "Package", Name = "Gói Carbon Sport Package", Description = "Bao gồm Cánh gió Carbon GT và Ốp nội thất sợi Carbon Mờ", DefaultPriceDelta = 180_000_000m },
            new() { OptionGroupId = groups["PACKAGES"].Id, Code = "PKG_LUXURY_TECH", SubCategory = "Package", Name = "Gói Luxury Technology Package", Description = "Bao gồm HUD + Camera 360 và Âm thanh 3D High-End", DefaultPriceDelta = 225_000_000m }
        };

        var existingOptionCodes = await db.Options.IgnoreQueryFilters().Select(o => o.Code).ToHashSetAsync(ct);
        foreach (var opt in optionSpecs) if (!existingOptionCodes.Contains(opt.Code)) db.Options.Add(opt);
        await db.SaveChangesAsync(ct);

        var options = await db.Options.ToDictionaryAsync(o => o.Code, ct);

        // Ensure all variants have their options assigned and NEVER lock a single paint color with IsRequired = true
        var defaultCodes = new HashSet<string> { "PAINT_RACING_RED_MET", "CALIPER_RED", "WHEEL_20_TITANIUM", "INT_OBSIDIAN_LEATHER" };
        var existingVos = await db.VariantOptions.ToListAsync(ct);
        var existingVoSet = existingVos.Select(vo => (vo.CarVariantId, vo.OptionId)).ToHashSet();

        // Fix any previously seeded IsRequired=true on single paint swatches
        var redPaintId = options["PAINT_RACING_RED_MET"].Id;
        foreach (var vo in existingVos.Where(v => v.OptionId == redPaintId && v.IsRequired))
        {
            vo.IsRequired = false;
        }

        foreach (var v in variants)
        {
            int orderIdx = 1;
            foreach (var opt in options.Values)
            {
                if (existingVoSet.Add((v.Id, opt.Id)))
                {
                    db.VariantOptions.Add(new VariantOption
                    {
                        CarVariantId = v.Id,
                        OptionId = opt.Id,
                        IsDefault = defaultCodes.Contains(opt.Code),
                        IsRequired = false,
                        IsAvailable = true,
                        DisplayOrder = orderIdx
                    });
                }
                orderIdx++;
            }
        }
        await db.SaveChangesAsync(ct);

        var ruleSpecs = new (string Source, string Target, OptionRuleType Type, string Msg)[]
        {
            ("PKG_CARBON_SPORT", "EXT_REAR_WING_CARBON", OptionRuleType.Includes, "Cánh gió sau Carbon GT đã được bao gồm trong Gói Carbon Sport Package (0 ₫ phát sinh)."),
            ("PKG_CARBON_SPORT", "INT_TRIM_CARBON", OptionRuleType.Includes, "Ốp nội thất sợi Carbon Mờ đã được bao gồm trong Gói Carbon Sport Package (0 ₫ phát sinh)."),
            ("PKG_LUXURY_TECH", "TECH_HUD_360", OptionRuleType.Includes, "Màn hình HUD & Camera 360 đã được bao gồm trong Gói Luxury Technology Package."),
            ("PKG_LUXURY_TECH", "TECH_HIEND_AUDIO", OptionRuleType.Includes, "Hệ thống âm thanh 3D High-End đã được bao gồm trong Gói Luxury Technology Package."),
            ("PERF_CERAMIC_BRAKES", "CALIPER_YELLOW_PCCB", OptionRuleType.Requires, "Hệ thống phanh Gốm Carbon (PCCB) yêu cầu kẹp phanh Gốm Vàng PCCB."),
            ("PKG_CARBON_SPORT", "WHEEL_20_TITANIUM", OptionRuleType.Conflicts, "Gói Carbon Sport Package xung đột với Mâm tiêu chuẩn 20 inch (vui lòng chọn mâm 21 inch).")
        };

        var existingRuleKeys = await db.OptionRules
            .Select(r => new { r.SourceOptionId, r.TargetOptionId, r.RuleType })
            .ToListAsync(ct);
        var ruleKeySet = existingRuleKeys.Select(x => (x.SourceOptionId, x.TargetOptionId, x.RuleType)).ToHashSet();

        foreach (var r in ruleSpecs)
        {
            var srcId = options[r.Source].Id;
            var tgtId = options[r.Target].Id;
            if (ruleKeySet.Add((srcId, tgtId, r.Type)))
            {
                db.OptionRules.Add(new OptionRule
                {
                    SourceOptionId = srcId,
                    TargetOptionId = tgtId,
                    RuleType = r.Type,
                    Message = r.Msg
                });
            }
        }
        await db.SaveChangesAsync(ct);

        return options;
    }

    private async Task SeedOperationsAndSalesAsync(
        Dictionary<string, Showroom> showrooms,
        List<CarVariant> variants,
        Dictionary<string, Option> options,
        Dictionary<string, ApplicationUser> users,
        CancellationToken ct)
    {
        if (!showrooms.TryGetValue("SR-HCM-Q1", out var hcm)
            || !showrooms.TryGetValue("SR-HN-TH", out var hn)
            || !showrooms.TryGetValue("SR-DN-HC", out var dn))
        {
            return;
        }

        // Map each VIN explicitly by ModelSlug (never fragile positional array indexing!)
        var defaultVariantByModelSlug = variants
            .Where(v => v.IsDefaultVariant)
            .GroupBy(v => v.CarModel.Slug)
            .ToDictionary(g => g.Key, g => g.First());

        var sampleVins = new (string Vin, string ModelSlug, Showroom Sr, string Color, InventoryStatus Status)[]
        {
            ("WP0ZZZ99ZTS000101", "porsche-911-carrera", hcm, "Đỏ Đua Ánh Kim", InventoryStatus.Available),
            ("WP0ZZZ99ZTS000102", "porsche-911-carrera", hn, "Đen Obsidian Bóng", InventoryStatus.Available),
            ("WP0ZZZ99ZTS000103", "porsche-taycan", hcm, "Trắng Platinum Ngọc Trai", InventoryStatus.Available),
            ("WBS43AZ00TC000201", "bmw-m4-competition", hcm, "Xám Carbon Nhám Satin", InventoryStatus.Available),
            ("W1K7X8KB0TA000301", "mercedes-amg-gt-coupe", hcm, "Bạc Titanium Ánh Kim", InventoryStatus.Reserved),
            ("W1K7X8KB0TA000302", "mercedes-maybach-s680", hn, "Đen Obsidian Bóng", InventoryStatus.Available),
            ("WAUZZZFW9T7000401", "audi-rs-etron-gt", dn, "Xanh Cobalt Thể Thao", InventoryStatus.Available),
            ("ZFF99SLA0T0000501", "ferrari-296-gtb", hcm, "Đỏ Đua Ánh Kim", InventoryStatus.Available),
            ("ZHWUC1ZD0TL000601", "lamborghini-revuelto", hcm, "Xám Carbon Nhám Satin", InventoryStatus.InTransit),
            ("RLNVF9000TS000801", "vinfast-vf9", hcm, "Trắng Platinum Ngọc Trai", InventoryStatus.Available),
            ("RLNVF8000TS000802", "vinfast-vf8", hn, "Đen Obsidian Bóng", InventoryStatus.Available),
            ("RLNVF7000TS000803", "vinfast-vf7", dn, "Xanh Cobalt Thể Thao", InventoryStatus.Available)
        };

        var existingVehicles = await db.InventoryVehicles.IgnoreQueryFilters()
            .ToDictionaryAsync(v => v.Vin, ct);

        foreach (var item in sampleVins)
        {
            if (!defaultVariantByModelSlug.TryGetValue(item.ModelSlug, out var variant)) continue;

            if (existingVehicles.TryGetValue(item.Vin, out var existing))
            {
                // Reconcile variant mapping if previously misaligned
                if (existing.CarVariantId != variant.Id)
                {
                    existing.CarVariantId = variant.Id;
                    existing.SellingPrice = variant.BasePrice;
                }
            }
            else
            {
                var inv = new InventoryVehicle
                {
                    Vin = item.Vin,
                    CarVariantId = variant.Id,
                    ShowroomId = item.Sr.Id,
                    ExteriorColorName = item.Color,
                    SellingPrice = variant.BasePrice,
                    Status = item.Status,
                    StockInDate = DateTime.UtcNow.AddDays(-10)
                };
                db.InventoryVehicles.Add(inv);
                existingVehicles[item.Vin] = inv;
            }
        }
        await db.SaveChangesAsync(ct);

        // Ensure the Reserved sample VIN has a matching Active VehicleReservation record
        if (existingVehicles.TryGetValue("W1K7X8KB0TA000301", out var reservedCar)
            && users.TryGetValue("customer2", out var customer2)
            && users.TryGetValue("sales", out var salesStaff))
        {
            var hasActiveRes = await db.VehicleReservations.AnyAsync(
                r => r.InventoryVehicleId == reservedCar.Id && r.Status == ReservationStatus.Active, ct);
            if (!hasActiveRes)
            {
                db.VehicleReservations.Add(new VehicleReservation
                {
                    InventoryVehicleId = reservedCar.Id,
                    CustomerId = customer2.Id,
                    ReservedBy = salesStaff.Id,
                    ReservedAtUtc = DateTime.UtcNow.AddHours(-3),
                    ExpiresAtUtc = DateTime.UtcNow.AddHours(45),
                    Status = ReservationStatus.Active
                });
                await db.SaveChangesAsync(ct);
            }
        }

        // Seed appointment slots idempotently per (ShowroomId, SlotDate, StartTime)
        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));
        var timeBlocks = new (TimeOnly Start, TimeOnly End)[]
        {
            (new TimeOnly(9, 0), new TimeOnly(10, 30)),
            (new TimeOnly(10, 30), new TimeOnly(12, 0)),
            (new TimeOnly(14, 0), new TimeOnly(15, 30)),
            (new TimeOnly(16, 0), new TimeOnly(17, 30))
        };
        var existingSlotKeys = await db.AppointmentSlots
            .Select(s => new { s.ShowroomId, s.SlotDate, s.StartTime })
            .ToListAsync(ct);
        var slotKeySet = existingSlotKeys.Select(x => (x.ShowroomId, x.SlotDate, x.StartTime)).ToHashSet();

        foreach (var sr in showrooms.Values)
        {
            for (int d = 1; d <= 14; d++)
            {
                var date = today.AddDays(d);
                foreach (var (start, end) in timeBlocks)
                {
                    if (slotKeySet.Add((sr.Id, date, start)))
                    {
                        db.AppointmentSlots.Add(new AppointmentSlot
                        {
                            ShowroomId = sr.Id,
                            SlotDate = date,
                            StartTime = start,
                            EndTime = end,
                            MaxCapacity = 3
                        });
                    }
                }
            }
        }
        await db.SaveChangesAsync(ct);

        if (users.TryGetValue("customer1", out var customer1)
            && defaultVariantByModelSlug.TryGetValue("porsche-911-carrera", out var flagship))
        {
            var paint = options["PAINT_STEALTH_MATTE"];
            var wheel = options["WHEEL_21_SATIN_BLACK"];
            var optTotal = paint.DefaultPriceDelta + wheel.DefaultPriceDelta;
            var actorId = users.TryGetValue("sales", out var salesUser) ? salesUser.Id : customer1.Id;

            if (!await db.Configurations.IgnoreQueryFilters().AnyAsync(c => c.ShareCode == "A360-911GTS", ct))
            {
                var cfg = new Configuration
                {
                    ShareCode = "A360-911GTS",
                    UserId = customer1.Id,
                    CarVariantId = flagship.Id,
                    Name = "911 Carrera GTS Stealth Edition",
                    BasePriceSnapshot = flagship.BasePrice,
                    OptionsTotalSnapshot = optTotal,
                    GrandTotalSnapshot = flagship.BasePrice + optTotal
                };
                cfg.Items.Add(new ConfigurationItem { OptionId = paint.Id, PriceDeltaAtSave = paint.DefaultPriceDelta });
                cfg.Items.Add(new ConfigurationItem { OptionId = wheel.Id, PriceDeltaAtSave = wheel.DefaultPriceDelta });
                db.Configurations.Add(cfg);
            }

            if (!await db.Appointments.AnyAsync(a => a.AppointmentCode == "APT-2026-0001", ct))
            {
                var firstSlot = await db.AppointmentSlots
                    .Where(s => s.ShowroomId == hcm.Id && s.CurrentBookedCount < s.MaxCapacity)
                    .OrderBy(s => s.SlotDate).ThenBy(s => s.StartTime)
                    .FirstAsync(ct);
                firstSlot.CurrentBookedCount += 1;

                db.Appointments.Add(new Appointment
                {
                    AppointmentCode = "APT-2026-0001",
                    CustomerId = customer1.Id,
                    ShowroomId = hcm.Id,
                    AppointmentSlotId = firstSlot.Id,
                    CarModelId = flagship.CarModelId,
                    CarVariantId = flagship.Id,
                    AssignedSalesId = actorId,
                    AppointmentType = AppointmentType.TestDrive,
                    CustomerName = customer1.FullName,
                    CustomerPhone = customer1.PhoneNumber ?? "0908111222",
                    CustomerEmail = customer1.Email!,
                    Notes = "Đăng ký trải nghiệm lái thử mẫu 911 Carrera GTS.",
                    Status = AppointmentStatus.Confirmed
                });
            }

            var existingOrder = await db.Orders
                .Include(o => o.StatusHistory)
                .FirstOrDefaultAsync(o => o.OrderCode == "ORD-2026-0001", ct);

            if (existingOrder is null)
            {
                var order = new Order
                {
                    OrderCode = "ORD-2026-0001",
                    CustomerId = customer1.Id,
                    ShowroomId = hcm.Id,
                    CarVariantId = flagship.Id,
                    AssignedSalesId = actorId,
                    Status = OrderStatus.DepositPaid,
                    BasePriceSnapshot = flagship.BasePrice,
                    OptionsTotalSnapshot = optTotal,
                    GrandTotalSnapshot = flagship.BasePrice + optTotal,
                    RequiredDepositAmount = flagship.DepositAmount,
                    PaidDepositAmount = flagship.DepositAmount,
                    ConfigurationJsonSnapshot = "{\"shareCode\":\"A360-911GTS\",\"note\":\"Sample Seed Snapshot\"}",
                    CustomerFullNameSnapshot = customer1.FullName,
                    CustomerPhoneSnapshot = customer1.PhoneNumber ?? "0908111222",
                    CustomerEmailSnapshot = customer1.Email!
                };
                order.Items.Add(new OrderItem { OptionId = paint.Id, OptionCodeSnapshot = paint.Code, OptionNameSnapshot = paint.Name, OptionGroupNameSnapshot = "Ngoại thất", UnitPriceSnapshot = paint.DefaultPriceDelta });
                order.Items.Add(new OrderItem { OptionId = wheel.Id, OptionCodeSnapshot = wheel.Code, OptionNameSnapshot = wheel.Name, OptionGroupNameSnapshot = "Mâm & Lốp xe", UnitPriceSnapshot = wheel.DefaultPriceDelta });
                order.StatusHistory.Add(new OrderStatusHistory
                {
                    FromStatus = OrderStatus.PendingDeposit,
                    ToStatus = OrderStatus.DepositPaid,
                    ChangedBy = actorId,
                    Reason = "Khách hàng hoàn tất đặt cọc mô phỏng Sandbox (Seed Data)."
                });
                order.Payments.Add(new Payment
                {
                    PaymentCode = "PAY-2026-0001",
                    CustomerId = customer1.Id,
                    IdempotencyKey = "SEED-IDEMP-0001",
                    PaymentType = PaymentType.Deposit,
                    Provider = "MockSandboxGateway",
                    Amount = flagship.DepositAmount,
                    Status = PaymentStatus.Succeeded,
                    IsSandbox = true,
                    ExternalTransactionRef = "SBX-TXN-20260001",
                    PaidAtUtc = DateTime.UtcNow.AddDays(-1)
                });
                db.Orders.Add(order);
            }
            else if (existingOrder.StatusHistory.Count == 0)
            {
                existingOrder.StatusHistory.Add(new OrderStatusHistory
                {
                    FromStatus = OrderStatus.PendingDeposit,
                    ToStatus = OrderStatus.DepositPaid,
                    ChangedBy = actorId,
                    Reason = "Khách hàng hoàn tất đặt cọc mô phỏng Sandbox (Seed Data)."
                });
            }

            await db.SaveChangesAsync(ct);
        }
    }

    private async Task SeedCmsAndSettingsAsync(Dictionary<string, ApplicationUser> users, CancellationToken ct)
    {
        Guid? authorId = users.TryGetValue("marketing", out var mkt) ? mkt.Id : null;

        if (!await db.Banners.IgnoreQueryFilters().AnyAsync(ct))
        {
            db.Banners.AddRange(
                new Banner
                {
                    Placement = "HomeHero",
                    Title = "AUTO360 – Configure Your Dream Car.",
                    Subtitle = "Trải nghiệm showroom ô tô kỹ thuật số 3D đa thương hiệu với vật liệu PBR chân thực theo thời gian thực.",
                    CtaText = "Khám phá Studio 3D",
                    CtaUrl = "/cars",
                    MediaUrl = "/storage/images/poc-coupe-fallback.svg",
                    Status = PublishStatus.Published,
                    DisplayOrder = 1
                },
                new Banner
                {
                    Placement = "HomePromo",
                    Title = "Ưu đãi Đặt cọc Sớm Mùa Triển lãm 2026",
                    Subtitle = "Tặng gói chăm sóc phủ gốm bảo vệ sơn cao cấp cho khách hàng đặt cấu hình trực tuyến.",
                    CtaText = "Xem chi tiết ưu đãi",
                    CtaUrl = "/promotions",
                    MediaUrl = "/storage/images/poc-coupe-fallback.svg",
                    Status = PublishStatus.Published,
                    DisplayOrder = 2
                }
            );
        }

        var articleSpecs = new Article[]
        {
            new()
            {
                Title = "Trải nghiệm Virtual Car Studio 3D thế hệ mới tại AUTO360",
                Slug = "trai-nghiem-virtual-car-studio-3d-auto360",
                Category = "News",
                Summary = "Khách hàng có thể tùy chỉnh từng lớp sơn Metallic, Matte, Pearl và kiểm tra tương thích trang bị ngay trên trình duyệt.",
                SanitizedHtmlContent = "<p>AUTO360 mang không gian trưng bày xe sang chuẩn điện ảnh lên nền tảng số, kết nối trực tiếp kho xe và báo giá minh bạch từ SQL Server.</p>",
                CoverImageUrl = "/storage/images/poc-coupe-fallback.svg",
                AuthorId = authorId,
                Status = PublishStatus.Published,
                PublishAtUtc = DateTime.UtcNow.AddDays(-2)
            },
            new()
            {
                Title = "Phân biệt 4 công nghệ sơn cao cấp: Glossy, Metallic, Matte và Pearl",
                Slug = "phan-biet-4-cong-nghe-son-cao-cap",
                Category = "Guide",
                Summary = "Tìm hiểu khác biệt về độ sâu ánh sáng, lớp phủ clearcoat và cách bảo dưỡng từng loại sơn xe sang.",
                SanitizedHtmlContent = "<p>Mỗi dòng sơn mang cá tính riêng từ vẻ bóng sâu cổ điển của Glossy tới chất lì hiện đại của Satin Matte.</p>",
                CoverImageUrl = "/storage/images/poc-coupe-fallback.svg",
                AuthorId = authorId,
                Status = PublishStatus.Published,
                PublishAtUtc = DateTime.UtcNow.AddDays(-5)
            }
        };
        var existingArticleSlugs = await db.Articles.IgnoreQueryFilters().Select(a => a.Slug).ToHashSetAsync(ct);
        foreach (var art in articleSpecs) if (!existingArticleSlugs.Contains(art.Slug)) db.Articles.Add(art);

        if (!await db.Promotions.IgnoreQueryFilters().AnyAsync(p => p.Code == "AUTO360-VIP2026", ct))
        {
            db.Promotions.Add(new Promotion
            {
                Code = "AUTO360-VIP2026",
                Title = "Gói Đặc quyền Cá nhân hóa AUTO360",
                Description = "Ưu đãi trực tiếp 100.000.000 ₫ cho gói tùy chọn cá nhân hóa khi đặt cọc trực tuyến (chương trình minh họa).",
                DiscountType = DiscountType.FixedAmount,
                DiscountValue = 100_000_000m,
                MinOrderAmount = 3_000_000_000m,
                StartAtUtc = DateTime.UtcNow.AddDays(-7),
                EndAtUtc = DateTime.UtcNow.AddDays(90),
                BannerImageUrl = "/storage/images/poc-coupe-fallback.svg",
                Status = PublishStatus.Published
            });
        }

        var pageSpecs = new Page[]
        {
            new() { Title = "Câu hỏi thường gặp (FAQ)", Slug = "faq", PageType = "FAQ", SanitizedHtmlContent = "<h2>Câu hỏi thường gặp</h2><p>Mọi cấu hình xe trên AUTO360 đều được xác thực giá và tương thích trực tiếp tại máy chủ.</p>", Status = PublishStatus.Published },
            new() { Title = "Chính sách bảo mật", Slug = "privacy-policy", PageType = "Privacy", SanitizedHtmlContent = "<h2>Chính sách bảo mật</h2><p>AUTO360 cam kết bảo vệ dữ liệu khách hàng theo chuẩn bảo mật hiện đại.</p>", Status = PublishStatus.Published },
            new() { Title = "Điều khoản sử dụng", Slug = "terms-of-service", PageType = "Terms", SanitizedHtmlContent = "<h2>Điều khoản sử dụng</h2><p>Các khoản thanh toán đặt cọc trong môi trường đồ án hoạt động ở chế độ mô phỏng Sandbox.</p>", Status = PublishStatus.Published }
        };
        var existingPageSlugs = await db.Pages.IgnoreQueryFilters().Select(p => p.Slug).ToHashSetAsync(ct);
        foreach (var pg in pageSpecs) if (!existingPageSlugs.Contains(pg.Slug)) db.Pages.Add(pg);

        if (!await db.NavigationItems.AnyAsync(ct))
        {
            db.NavigationItems.AddRange(
                new NavigationItem { MenuLocation = "HeaderMain", Label = "Dòng xe", Url = "/cars", DisplayOrder = 1 },
                new NavigationItem { MenuLocation = "HeaderMain", Label = "Showroom 3D", Url = "/showroom-3d", DisplayOrder = 2 },
                new NavigationItem { MenuLocation = "HeaderMain", Label = "Cấu hình xe", Url = "/configure", DisplayOrder = 3 },
                new NavigationItem { MenuLocation = "HeaderMain", Label = "So sánh", Url = "/compare", DisplayOrder = 4 },
                new NavigationItem { MenuLocation = "HeaderMain", Label = "Lái thử", Url = "/test-drive", DisplayOrder = 5 },
                new NavigationItem { MenuLocation = "HeaderMain", Label = "Tài chính", Url = "/finance", DisplayOrder = 6 }
            );
        }

        var settingSpecs = new SystemSetting[]
        {
            new()
            {
                SettingKey = "finance.rolling_cost_defaults",
                SettingGroup = "Finance",
                IsPublic = true,
                Description = "Tham số ước tính chi phí lăn bánh minh họa tại Việt Nam (không phải báo giá tài chính chính thức).",
                ValueJson = "{\"registrationFeeRateHcm\":0.10,\"registrationFeeRateHanoi\":0.12,\"registrationFeeRateOther\":0.10,\"evRegistrationFeeRate\":0.00,\"plateFeeHcmHanoi\":20000000,\"plateFeeOther\":1000000,\"inspectionFee\":340000,\"roadMaintenanceFeePerYear\":1560000,\"civilLiabilityInsurance\":480700,\"defaultAnnualInterestRate\":0.085,\"disclaimer\":\"Số liệu ước tính minh họa tham khảo, không phải báo giá tài chính chính thức.\"}"
            },
            new()
            {
                SettingKey = "booking.rules",
                SettingGroup = "Booking",
                IsPublic = true,
                Description = "Quy tắc đặt và hủy lịch hẹn lái thử",
                ValueJson = "{\"minCancelHoursBeforeSlot\":4,\"defaultReservationHoldHours\":48}"
            }
        };
        var existingSettingKeys = await db.SystemSettings.Select(s => s.SettingKey).ToHashSetAsync(ct);
        foreach (var st in settingSpecs) if (!existingSettingKeys.Contains(st.SettingKey)) db.SystemSettings.Add(st);

        await db.SaveChangesAsync(ct);
    }

    private static void EnsureIdentitySucceeded(IdentityResult result, string action)
    {
        if (!result.Succeeded)
        {
            var errors = string.Join("; ", result.Errors.Select(e => e.Description));
            throw new InvalidOperationException($"Identity failed to {action}: {errors}");
        }
    }

    public static string ToAsciiSlug(string input)
    {
        var replaced = input
            .Replace('đ', 'd').Replace('Đ', 'D')
            .Replace("+", "-plus-");
        var normalized = replaced.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(normalized.Length);
        foreach (var ch in normalized)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
            {
                sb.Append(char.ToLowerInvariant(ch));
            }
        }
        var ascii = NonSlugCharsRegex().Replace(sb.ToString(), "-").Trim('-');
        return MultiHyphenRegex().Replace(ascii, "-");
    }

    [GeneratedRegex("[^a-z0-9-]+")]
    private static partial Regex NonSlugCharsRegex();

    [GeneratedRegex("-{2,}")]
    private static partial Regex MultiHyphenRegex();

    private static string ResolveStoragePath(params string[] segments)
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine([dir.FullName, "storage", .. segments]);
            if (File.Exists(candidate)) return candidate;
            dir = dir.Parent;
        }
        return Path.Combine([Directory.GetCurrentDirectory(), "storage", .. segments]);
    }

    private static (long Size, string Sha256) ComputeFileStats(string path)
    {
        var bytes = File.ReadAllBytes(path);
        var hash = Convert.ToHexStringLower(SHA256.HashData(bytes));
        return (bytes.LongLength, hash);
    }
}
