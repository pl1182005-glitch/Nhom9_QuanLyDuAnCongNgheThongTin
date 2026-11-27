using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using AUTO360.Catalog.API.Domain;
using Microsoft.EntityFrameworkCore;

namespace AUTO360.Catalog.API.Persistence;

public sealed partial class CatalogSeeder(CatalogServiceDbContext db)
{
    private static readonly SemaphoreSlim SeedGate = new(1, 1);

    public async Task SeedAsync(CancellationToken ct = default)
    {
        await SeedGate.WaitAsync(ct);
        try
        {
            var strategy = db.Database.CreateExecutionStrategy();
            await strategy.ExecuteAsync(async () =>
            {
                await using var tx = await db.Database.BeginTransactionAsync(ct);
                await db.Database.ExecuteSqlRawAsync(
                    "EXEC sp_getapplock @Resource = 'AUTO360_Catalog_Seed', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 30000;",
                    ct);
                await SeedInternalAsync(ct);
                await tx.CommitAsync(ct);
            });
        }
        finally
        {
            SeedGate.Release();
        }
    }

    private async Task SeedInternalAsync(CancellationToken ct)
    {
        var segs = new Segment[]
        {
            new() { Name = "Siêu xe (Supercar)", Slug = "supercar", Description = "Hiệu năng đỉnh cao và khí động học đường đua", DisplayOrder = 1 },
            new() { Name = "Xe thể thao (Sports)", Slug = "sports", Description = "Cảm giác lái thuần khiết, cân bằng tối ưu", DisplayOrder = 2 },
            new() { Name = "Sedan Hạng sang", Slug = "luxury-sedan", Description = "Đẳng cấp doanh nhân và tiện nghi thượng lưu", DisplayOrder = 3 },
            new() { Name = "SUV Cao cấp", Slug = "luxury-suv", Description = "Đa dụng hạng sang mạnh mẽ mọi cung đường", DisplayOrder = 4 },
            new() { Name = "Xe điện thông minh (EV)", Slug = "electric-mobility", Description = "Kỷ nguyên di chuyển không phát thải", DisplayOrder = 5 }
        };
        var exSeg = await db.Segments.Select(x => x.Slug).ToHashSetAsync(ct);
        foreach (var s in segs) if (!exSeg.Contains(s.Slug)) db.Segments.Add(s);

        var bodies = new BodyType[]
        {
            new() { Name = "Coupe", Slug = "coupe", IconName = "coupe", DisplayOrder = 1 },
            new() { Name = "Sedan", Slug = "sedan", IconName = "sedan", DisplayOrder = 2 },
            new() { Name = "SUV", Slug = "suv", IconName = "suv", DisplayOrder = 3 },
            new() { Name = "Roadster / Spider", Slug = "roadster", IconName = "roadster", DisplayOrder = 4 },
            new() { Name = "Gran Turismo", Slug = "gran-turismo", IconName = "gt", DisplayOrder = 5 },
            new() { Name = "MPV / Crossover", Slug = "crossover", IconName = "crossover", DisplayOrder = 6 }
        };
        var exBody = await db.BodyTypes.Select(x => x.Slug).ToHashSetAsync(ct);
        foreach (var b in bodies) if (!exBody.Contains(b.Slug)) db.BodyTypes.Add(b);

        var fuels = new FuelType[]
        {
            new() { Name = "Thuần điện (BEV)", Slug = "electric", BadgeLabel = "Thuần điện", DisplayOrder = 1 },
            new() { Name = "Plug-in Hybrid (PHEV)", Slug = "hybrid", BadgeLabel = "Hybrid", DisplayOrder = 2 },
            new() { Name = "Xăng hiệu năng cao", Slug = "gasoline", BadgeLabel = "Xăng", DisplayOrder = 3 },
            new() { Name = "Mild Hybrid", Slug = "mild-hybrid", BadgeLabel = "MHEV", DisplayOrder = 4 }
        };
        var exFuel = await db.FuelTypes.Select(x => x.Slug).ToHashSetAsync(ct);
        foreach (var f in fuels) if (!exFuel.Contains(f.Slug)) db.FuelTypes.Add(f);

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
        var exBrand = await db.Brands.IgnoreQueryFilters().Select(x => x.Slug).ToHashSetAsync(ct);
        foreach (var br in brandSpecs)
        {
            if (!exBrand.Contains(br.Slug))
            {
                db.Brands.Add(new Brand
                {
                    Name = br.Name, Slug = br.Slug, Country = br.Country, Description = br.Desc,
                    LogoUrl = "/storage/images/poc-coupe-fallback.svg",
                    BannerUrl = "/storage/images/poc-coupe-fallback.svg",
                    DisplayOrder = br.Order, IsActive = true
                });
            }
        }
        await db.SaveChangesAsync(ct);

        var segMap = await db.Segments.ToDictionaryAsync(x => x.Slug, ct);
        var bodyMap = await db.BodyTypes.ToDictionaryAsync(x => x.Slug, ct);
        var fuelMap = await db.FuelTypes.ToDictionaryAsync(x => x.Slug, ct);
        var brandMap = await db.Brands.ToDictionaryAsync(x => x.Slug, ct);

        var glbPath = ResolveStoragePath("models", "poc-coupe.glb");
        var (glbSize, glbSha256) = File.Exists(glbPath)
            ? ComputeFileStats(glbPath)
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

        var exModels = await db.CarModels.IgnoreQueryFilters().Select(m => m.Slug).ToHashSetAsync(ct);
        foreach (var c in catalogData)
        {
            if (exModels.Contains(c.Slug)) continue;
            var model = new CarModel
            {
                BrandId = brandMap[c.Brand].Id,
                SegmentId = segMap[c.Seg].Id,
                BodyTypeId = bodyMap[c.Body].Id,
                Name = c.Model,
                Slug = c.Slug,
                Tagline = c.Tagline,
                Description = $"{brandMap[c.Brand].Name} {c.Model} – {c.Tagline}",
                LaunchYear = c.Year,
                Status = PublishStatus.Published,
                IsFeatured = c.Featured,
                IsNewRelease = c.NewRel,
                IsIllustrativeData = true,
                SeoTitle = $"{brandMap[c.Brand].Name} {c.Model} | AUTO360",
                SeoDescription = c.Tagline
            };
            var variant = BuildVariant(model, fuelMap[c.Fuel].Id, c.Brand, c.Trim, c.Year, c.Price, c.Hp, c.Torque, c.Accel, c.TopSpeed, c.Seats, c.Drive, c.Trans, true);
            model.Images.Add(new CarImage { CarVariantId = variant.Id, Url = "/storage/images/poc-coupe-fallback.svg", AltText = $"{brandMap[c.Brand].Name} {c.Model}", ImageType = CarImageType.Hero, DisplayOrder = 1, IsPrimary = true });
            if (c.Has3D) variant.Assets3D.Add(BuildPlaceholderAsset($"{brandMap[c.Brand].Name} {c.Model}", glbSize, glbSha256));
            model.Variants.Add(variant);
            db.CarModels.Add(model);
        }
        await db.SaveChangesAsync(ct);

        var secondaryTrims = new (string ModelSlug, string FuelSlug, string BrandSlug, string Trim, int Year, decimal Price, int Hp, int Torque, decimal Accel, int TopSpeed, byte Seats, string Drive, string Trans, bool Has3D)[]
        {
            ("porsche-911-carrera", "gasoline", "porsche", "Carrera S", 2026, 8_290_000_000m, 480, 530, 3.3m, 308, 4, "RWD", "PDK 8 cấp", true),
            ("porsche-taycan", "electric", "porsche", "4S Cross Turismo", 2026, 6_150_000_000m, 598, 710, 3.8m, 240, 4, "AWD", "Tự động 2 cấp điện", true),
            ("bmw-m4-competition", "gasoline", "bmw", "M4 CS", 2026, 6_890_000_000m, 550, 650, 3.4m, 302, 4, "AWD", "M Steptronic 8 cấp", true),
            ("mercedes-amg-gt-coupe", "gasoline", "mercedes-benz", "AMG GT 43", 2026, 8_490_000_000m, 421, 500, 4.6m, 280, 4, "RWD", "AMG SPEEDSHIFT MCT 9G", false),
            ("ferrari-296-gtb", "hybrid", "ferrari", "296 GTS Spider", 2026, 25_900_000_000m, 830, 740, 2.9m, 330, 2, "RWD", "F1 DCT 8 cấp", false),
            ("vinfast-vf9", "electric", "vinfast", "Eco 7 chỗ", 2026, 1_499_000_000m, 402, 620, 6.8m, 200, 7, "AWD", "Đơn cấp điện", false)
        };
        var modelMap = await db.CarModels.ToDictionaryAsync(m => m.Slug, ct);
        var exVariants = await db.CarVariants.IgnoreQueryFilters().Select(v => v.Slug).ToHashSetAsync(ct);
        foreach (var t in secondaryTrims)
        {
            if (!modelMap.TryGetValue(t.ModelSlug, out var model)) continue;
            var slug = ToAsciiSlug($"{t.ModelSlug}-{t.Trim}");
            if (exVariants.Contains(slug)) continue;
            var v = BuildVariant(model, fuelMap[t.FuelSlug].Id, t.BrandSlug, t.Trim, t.Year, t.Price, t.Hp, t.Torque, t.Accel, t.TopSpeed, t.Seats, t.Drive, t.Trans, false);
            if (t.Has3D) v.Assets3D.Add(BuildPlaceholderAsset($"{brandMap[t.BrandSlug].Name} {model.Name} {t.Trim}", glbSize, glbSha256));
            db.CarVariants.Add(v);
            exVariants.Add(slug);
        }

        var envs = new EnvironmentPreset[]
        {
            new() { Code = "OBSIDIAN_STUDIO", Name = "Studio Đêm Obsidian", BackgroundColorHex = "#08090B", FloorColorHex = "#0D0E12", FloorRoughness = 0.32m, AmbientIntensity = 0.28m, KeyLightIntensity = 1.45m, IsNightMode = true, IsDefault = true },
            new() { Code = "PLATINUM_GALLERY", Name = "Phòng trưng bày Ánh sáng Ngày", BackgroundColorHex = "#1E2127", FloorColorHex = "#262A31", FloorRoughness = 0.38m, AmbientIntensity = 0.60m, KeyLightIntensity = 2.20m, IsNightMode = false, IsDefault = false },
            new() { Code = "CARBON_NIGHT", Name = "Đêm Đô thị Carbon", BackgroundColorHex = "#050608", FloorColorHex = "#0A0B0F", FloorRoughness = 0.25m, AmbientIntensity = 0.20m, KeyLightIntensity = 1.15m, IsNightMode = true, IsDefault = false }
        };
        var exEnv = await db.EnvironmentPresets.Select(e => e.Code).ToHashSetAsync(ct);
        foreach (var e in envs) if (!exEnv.Contains(e.Code)) db.EnvironmentPresets.Add(e);

        await db.SaveChangesAsync(ct);
    }

    private static CarVariant BuildVariant(
        CarModel model, Guid fuelTypeId, string brandSlug, string trim, int year, decimal price,
        int hp, int torque, decimal accel, int topSpeed, byte seats, string drive, string trans, bool isDefault)
    {
        var v = new CarVariant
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
        v.Specifications.Add(new CarSpecification { Category = "Hiệu năng", SpecKey = "power", SpecLabel = "Công suất cực đại", SpecValue = $"{hp}", Unit = "HP", DisplayOrder = 1 });
        v.Specifications.Add(new CarSpecification { Category = "Hiệu năng", SpecKey = "torque", SpecLabel = "Mô-men xoắn cực đại", SpecValue = $"{torque}", Unit = "Nm", DisplayOrder = 2 });
        v.Specifications.Add(new CarSpecification { Category = "Hiệu năng", SpecKey = "accel", SpecLabel = "Tăng tốc 0–100 km/h", SpecValue = $"{accel:0.0#}", Unit = "giây", DisplayOrder = 3 });
        v.Specifications.Add(new CarSpecification { Category = "Hiệu năng", SpecKey = "top_speed", SpecLabel = "Tốc độ tối đa", SpecValue = $"{topSpeed}", Unit = "km/h", DisplayOrder = 4 });
        v.Specifications.Add(new CarSpecification { Category = "Truyền động", SpecKey = "drivetrain", SpecLabel = "Hệ dẫn động", SpecValue = drive, DisplayOrder = 5 });
        v.Specifications.Add(new CarSpecification { Category = "Truyền động", SpecKey = "transmission", SpecLabel = "Hộp số", SpecValue = trans, DisplayOrder = 6 });
        return v;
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
        asset.MeshMappings.Add(new MeshMapping { OptionCode = "EXT_REAR_WING_CARBON", TargetMeshPattern = "Rear_Wing", ActionType = MeshActionType.ToggleVisibility, DefaultVisible = false });
        asset.CameraPresets.Add(new CameraPreset { PresetCode = "CINEMATIC", Label = "Điện ảnh", PosX = 4.5m, PosY = 1.75m, PosZ = 4.6m, TargetY = 0.55m, Fov = 38m, LinkedOptionGroupCode = "EXTERIOR", DisplayOrder = 1 });
        asset.CameraPresets.Add(new CameraPreset { PresetCode = "FRONT", Label = "Phía trước", PosX = 0m, PosY = 1.35m, PosZ = 5.4m, TargetY = 0.55m, Fov = 38m, DisplayOrder = 2 });
        asset.CameraPresets.Add(new CameraPreset { PresetCode = "REAR", Label = "Phía sau", PosX = 0m, PosY = 1.45m, PosZ = -5.4m, TargetY = 0.55m, Fov = 38m, DisplayOrder = 3 });
        asset.CameraPresets.Add(new CameraPreset { PresetCode = "WHEELS", Label = "Mâm & Phanh", PosX = 2.7m, PosY = 0.72m, PosZ = 2.25m, TargetX = 0.85m, TargetY = 0.36m, TargetZ = 1.35m, Fov = 34m, LinkedOptionGroupCode = "WHEELS", DisplayOrder = 4 });
        asset.CameraPresets.Add(new CameraPreset { PresetCode = "INTERIOR", Label = "Nội thất", PosX = 0.35m, PosY = 1.25m, PosZ = -0.35m, TargetY = 0.76m, TargetZ = 0.65m, Fov = 50m, LinkedOptionGroupCode = "INTERIOR", DisplayOrder = 5 });
        return asset;
    }

    public static string ToAsciiSlug(string input)
    {
        var replaced = input.Replace('đ', 'd').Replace('Đ', 'D').Replace("+", "-plus-");
        var normalized = replaced.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(normalized.Length);
        foreach (var ch in normalized)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
                sb.Append(char.ToLowerInvariant(ch));
        }
        var ascii = NonSlugCharsRegex().Replace(sb.ToString(), "-").Trim('-');
        return MultiHyphenRegex().Replace(ascii, "-");
    }

    [GeneratedRegex("[^a-z0-9-]+")] private static partial Regex NonSlugCharsRegex();
    [GeneratedRegex("-{2,}")] private static partial Regex MultiHyphenRegex();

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
        return (bytes.LongLength, Convert.ToHexStringLower(SHA256.HashData(bytes)));
    }
}
