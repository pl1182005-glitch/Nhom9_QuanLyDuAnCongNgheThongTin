using AUTO360.Configurator.API.Domain;
using Microsoft.EntityFrameworkCore;

namespace AUTO360.Configurator.API.Persistence;

public sealed class ConfiguratorSeeder(ConfiguratorServiceDbContext db)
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
                db.ChangeTracker.Clear();
                await using var tx = await db.Database.BeginTransactionAsync(ct);
                await db.Database.ExecuteSqlRawAsync(
                    "EXEC sp_getapplock @Resource = 'AUTO360_Configurator_Seed', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 30000;",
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
        var groupSpecs = new OptionGroup[]
        {
            new() { Code = "EXTERIOR", Name = "Ngoại thất", Description = "Màu sơn PBR, khí động học và kẹp phanh", LinkedCameraPresetCode = "CINEMATIC", SelectionMode = OptionSelectionMode.Multiple, DisplayOrder = 1 },
            new() { Code = "WHEELS", Name = "Mâm & Lốp xe", Description = "Thiết kế mâm đúc, kích thước và màu sơn mâm", LinkedCameraPresetCode = "WHEELS", SelectionMode = OptionSelectionMode.Single, DisplayOrder = 2 },
            new() { Code = "INTERIOR", Name = "Nội thất", Description = "Chất liệu da cao cấp, màu ghế và ốp trang trí", LinkedCameraPresetCode = "INTERIOR", SelectionMode = OptionSelectionMode.Multiple, DisplayOrder = 3 },
            new() { Code = "PERFORMANCE", Name = "Vận hành & Hiệu năng", Description = "Phanh gốm, hệ thống treo và ống xả thể thao", LinkedCameraPresetCode = "CINEMATIC", SelectionMode = OptionSelectionMode.Multiple, DisplayOrder = 4 },
            new() { Code = "TECHNOLOGY", Name = "Công nghệ & Tiện nghi", Description = "HUD, Camera 360, âm thanh Hi-End và hỗ trợ lái", LinkedCameraPresetCode = "INTERIOR", SelectionMode = OptionSelectionMode.Multiple, DisplayOrder = 5 },
            new() { Code = "PACKAGES", Name = "Gói trang bị", Description = "Các gói nâng cấp đồng bộ tối ưu chi phí", LinkedCameraPresetCode = "CINEMATIC", SelectionMode = OptionSelectionMode.Multiple, DisplayOrder = 6 }
        };

        var existingGroups = await db.OptionGroups.Select(g => g.Code).ToHashSetAsync(ct);
        foreach (var g in groupSpecs)
        {
            if (!existingGroups.Contains(g.Code)) db.OptionGroups.Add(g);
        }
        await db.SaveChangesAsync(ct);

        var groups = await db.OptionGroups.ToDictionaryAsync(g => g.Code, ct);

        var optionSpecs = new Option[]
        {
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "PAINT_RACING_RED_MET", SubCategory = "Paint", Name = "Đỏ Đua Ánh Kim (Racing Red)", Description = "Sơn kim loại đa lớp chuẩn thể thao AUTO360", HexColor = "#D71920", PaintFinish = PaintFinishType.Metallic, Metalness = 0.78m, Roughness = 0.24m, Clearcoat = 1.00m, ClearcoatRoughness = 0.08m, DefaultPriceDelta = 0m, IsDefault = true, DisplayOrder = 1 },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "PAINT_OBSIDIAN_GLOSS", SubCategory = "Paint", Name = "Đen Obsidian Bóng", Description = "Lớp phủ bóng sâu sang trọng chuẩn showroom", HexColor = "#111317", PaintFinish = PaintFinishType.Glossy, Metalness = 0.15m, Roughness = 0.22m, Clearcoat = 1.00m, ClearcoatRoughness = 0.06m, DefaultPriceDelta = 0m, DisplayOrder = 2 },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "PAINT_PLATINUM_PEARL", SubCategory = "Paint", Name = "Trắng Platinum Ngọc Trai", Description = "Ánh ngọc trai tinh khiết có độ óng cao", HexColor = "#ECEEF1", PaintFinish = PaintFinishType.Pearl, Metalness = 0.62m, Roughness = 0.18m, Clearcoat = 1.00m, ClearcoatRoughness = 0.04m, DefaultPriceDelta = 85_000_000m, DisplayOrder = 3 },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "PAINT_TITANIUM_MET", SubCategory = "Paint", Name = "Bạc Titanium Ánh Kim", Description = "Tôn vinh đường gân khí động học sắc nét", HexColor = "#9EA5AE", PaintFinish = PaintFinishType.Metallic, Metalness = 0.78m, Roughness = 0.24m, Clearcoat = 1.00m, ClearcoatRoughness = 0.08m, DefaultPriceDelta = 65_000_000m, DisplayOrder = 4 },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "PAINT_STEALTH_MATTE", SubCategory = "Paint", Name = "Xám Carbon Nhám Satin", Description = "Bề mặt nhám Satin độc quyền hiệu năng cao", HexColor = "#2D3138", PaintFinish = PaintFinishType.Matte, Metalness = 0.45m, Roughness = 0.62m, Clearcoat = 0.12m, ClearcoatRoughness = 0.45m, DefaultPriceDelta = 145_000_000m, DisplayOrder = 5 },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "PAINT_COBALT_MET", SubCategory = "Paint", Name = "Xanh Cobalt Thể Thao", Description = "Sắc xanh đậm ánh kim đặc trưng đường đua", HexColor = "#15428B", PaintFinish = PaintFinishType.Metallic, Metalness = 0.78m, Roughness = 0.24m, Clearcoat = 1.00m, ClearcoatRoughness = 0.08m, DefaultPriceDelta = 92_000_000m, DisplayOrder = 6 },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "EXT_REAR_WING_CARBON", SubCategory = "Spoiler", Name = "Cánh gió sau Carbon GT", Description = "Tăng lực ép khí động học cầu sau ở tốc độ cao (hiển thị trực tiếp 3D)", DefaultPriceDelta = 135_000_000m, DisplayOrder = 7 },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "CALIPER_RED", SubCategory = "BrakeCaliper", Name = "Kẹp phanh Đỏ Thể Thao", HexColor = "#D71920", DefaultPriceDelta = 0m, IsDefault = true, DisplayOrder = 8 },
            new() { OptionGroupId = groups["EXTERIOR"].Id, Code = "CALIPER_YELLOW_PCCB", SubCategory = "BrakeCaliper", Name = "Kẹp phanh Gốm Vàng PCCB", HexColor = "#E5B80B", DefaultPriceDelta = 45_000_000m, DisplayOrder = 9 },

            new() { OptionGroupId = groups["WHEELS"].Id, Code = "WHEEL_20_TITANIUM", SubCategory = "RimDesign", Name = "Mâm đúc 20 inch Bạc Titanium", Description = "Mâm hợp kim tiêu chuẩn nhẹ tối ưu độ êm", HexColor = "#C2C6CD", DefaultPriceDelta = 0m, IsDefault = true, DisplayOrder = 10 },
            new() { OptionGroupId = groups["WHEELS"].Id, Code = "WHEEL_21_SATIN_BLACK", SubCategory = "RimDesign", Name = "Mâm thể thao 21 inch Đen Satin", Description = "Mâm đa chấu thể thao phủ sơn đen Satin", HexColor = "#1E2025", DefaultPriceDelta = 95_000_000m, DisplayOrder = 11 },
            new() { OptionGroupId = groups["WHEELS"].Id, Code = "WHEEL_21_FORGED_AURUM", SubCategory = "RimDesign", Name = "Mâm rèn 21 inch Vàng Aurum", Description = "Mâm rèn siêu nhẹ Motorsport mạ vàng Aurum", HexColor = "#9E8555", DefaultPriceDelta = 148_000_000m, DisplayOrder = 12 },

            new() { OptionGroupId = groups["INTERIOR"].Id, Code = "INT_OBSIDIAN_LEATHER", SubCategory = "SeatColor", Name = "Da Nappa Đen Obsidian", Description = "Ghế bọc da Nappa cao cấp khâu tay màu đen", HexColor = "#232428", DefaultPriceDelta = 0m, IsDefault = true, DisplayOrder = 13 },
            new() { OptionGroupId = groups["INTERIOR"].Id, Code = "INT_BORDEAUX_LEATHER", SubCategory = "SeatColor", Name = "Da Nappa Đỏ Bordeaux", Description = "Nội thất da Đỏ Bordeaux đầy cảm xúc thể thao", HexColor = "#691B22", DefaultPriceDelta = 88_000_000m, DisplayOrder = 14 },
            new() { OptionGroupId = groups["INTERIOR"].Id, Code = "INT_COGNAC_LEATHER", SubCategory = "SeatColor", Name = "Da Nâu Cognac Cổ Điển", Description = "Da thuộc tự nhiên màu Cognac thượng lưu", HexColor = "#7A4A2A", DefaultPriceDelta = 96_000_000m, DisplayOrder = 15 },
            new() { OptionGroupId = groups["INTERIOR"].Id, Code = "INT_TRIM_CARBON", SubCategory = "Trim", Name = "Ốp nội thất sợi Carbon Mờ", Description = "Bảng táp-lô và bệ trung tâm sợi Carbon nguyên khối", DefaultPriceDelta = 72_000_000m, DisplayOrder = 16 },

            new() { OptionGroupId = groups["PERFORMANCE"].Id, Code = "PERF_CERAMIC_BRAKES", SubCategory = "Brakes", Name = "Hệ thống phanh Gốm Carbon (PCCB)", Description = "Đĩa phanh gốm composite siêu bền chịu nhiệt đường đua", DefaultPriceDelta = 420_000_000m, DisplayOrder = 17 },
            new() { OptionGroupId = groups["PERFORMANCE"].Id, Code = "PERF_SPORT_EXHAUST", SubCategory = "Engine", Name = "Hệ thống ống xả Thể thao Chủ động", Description = "Van xả điện tử tùy chỉnh âm thanh động cơ", DefaultPriceDelta = 140_000_000m, DisplayOrder = 18 },

            new() { OptionGroupId = groups["TECHNOLOGY"].Id, Code = "TECH_HUD_360", SubCategory = "Tech", Name = "Màn hình HUD & Camera 360 độ 3D", Description = "Hiển thị kính lái thực tế ảo kết hợp toàn cảnh 3D", DefaultPriceDelta = 68_000_000m, DisplayOrder = 19 },
            new() { OptionGroupId = groups["TECHNOLOGY"].Id, Code = "TECH_HIEND_AUDIO", SubCategory = "Tech", Name = "Hệ thống âm thanh Burmester 3D High-End", Description = "21 loa công suất 1.455W tối ưu khoang lái", DefaultPriceDelta = 185_000_000m, DisplayOrder = 20 },
            new() { OptionGroupId = groups["TECHNOLOGY"].Id, Code = "TECH_ADAS_PRO", SubCategory = "Tech", Name = "Gói Hỗ trợ Lái Thông minh ADAS Pro", Description = "Giữ làn thích ứng, cảnh báo điểm mù & đỗ xe tự động", DefaultPriceDelta = 112_000_000m, DisplayOrder = 21 },

            new() { OptionGroupId = groups["PACKAGES"].Id, Code = "PKG_CARBON_SPORT", SubCategory = "Package", Name = "Gói Carbon Sport Package", Description = "Bao gồm Cánh gió Carbon GT và Ốp nội thất sợi Carbon Mờ (tiết kiệm 27 triệu ₫)", DefaultPriceDelta = 180_000_000m, DisplayOrder = 22 },
            new() { OptionGroupId = groups["PACKAGES"].Id, Code = "PKG_LUXURY_TECH", SubCategory = "Package", Name = "Gói Luxury Technology Package", Description = "Bao gồm HUD + Camera 360 và Âm thanh 3D High-End (tiết kiệm 28 triệu ₫)", DefaultPriceDelta = 225_000_000m, DisplayOrder = 23 }
        };

        var existingOptions = await db.Options.IgnoreQueryFilters().Select(o => o.Code).ToHashSetAsync(ct);
        foreach (var opt in optionSpecs)
        {
            if (!existingOptions.Contains(opt.Code)) db.Options.Add(opt);
        }
        await db.SaveChangesAsync(ct);

        var options = await db.Options.IgnoreQueryFilters().ToDictionaryAsync(o => o.Code, ct);

        var ruleSpecs = new (string Source, string Target, OptionRuleType Type, string Msg)[]
        {
            ("PKG_CARBON_SPORT", "EXT_REAR_WING_CARBON", OptionRuleType.Includes, "Cánh gió sau Carbon GT đã được bao gồm trong Gói Carbon Sport Package (0 ₫ phát sinh)."),
            ("PKG_CARBON_SPORT", "INT_TRIM_CARBON", OptionRuleType.Includes, "Ốp nội thất sợi Carbon Mờ đã được bao gồm trong Gói Carbon Sport Package (0 ₫ phát sinh)."),
            ("PKG_LUXURY_TECH", "TECH_HUD_360", OptionRuleType.Includes, "Màn hình HUD & Camera 360 đã được bao gồm trong Gói Luxury Technology Package (0 ₫ phát sinh)."),
            ("PKG_LUXURY_TECH", "TECH_HIEND_AUDIO", OptionRuleType.Includes, "Hệ thống âm thanh 3D High-End đã được bao gồm trong Gói Luxury Technology Package (0 ₫ phát sinh)."),
            ("PERF_CERAMIC_BRAKES", "CALIPER_YELLOW_PCCB", OptionRuleType.Requires, "Hệ thống phanh Gốm Carbon (PCCB) yêu cầu kẹp phanh Gốm Vàng PCCB."),
            ("PKG_CARBON_SPORT", "WHEEL_20_TITANIUM", OptionRuleType.Conflicts, "Gói Carbon Sport Package xung đột với Mâm tiêu chuẩn 20 inch (vui lòng chuyển sang mâm 21 inch).")
        };

        var existingRules = (await db.OptionRules
                .IgnoreQueryFilters()
                .Where(r => r.CarVariantId == null)
                .Select(r => new { r.SourceOptionId, r.TargetOptionId, r.RuleType })
                .ToListAsync(ct))
            .Select(x => (x.SourceOptionId, x.TargetOptionId, x.RuleType))
            .ToHashSet();

        foreach (var r in ruleSpecs)
        {
            if (!options.TryGetValue(r.Source, out var srcOpt) || !options.TryGetValue(r.Target, out var tgtOpt))
                continue;
            if (existingRules.Add((srcOpt.Id, tgtOpt.Id, r.Type)))
            {
                db.OptionRules.Add(new OptionRule
                {
                    CarVariantId = null,
                    SourceOptionId = srcOpt.Id,
                    TargetOptionId = tgtOpt.Id,
                    RuleType = r.Type,
                    Message = r.Msg,
                    IsActive = true
                });
            }
        }
        await db.SaveChangesAsync(ct);
    }
}
