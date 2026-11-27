using AUTO360.Application.Common.Interfaces;
using AUTO360.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace AUTO360.Application.Modules.System;

public sealed record SystemMetricsDto(
    int Brands,
    int CarModels,
    int CarVariants,
    int Assets3D,
    int Options,
    int Showrooms,
    int AvailableInventory);

public sealed record SystemOverviewDto(
    string Product,
    string Slogan,
    string Phase,
    string Database,
    SystemMetricsDto Metrics,
    DateTime ServerTimeUtc);

public sealed record BrandPreviewDto(
    Guid Id,
    string Name,
    string Slug,
    string Country,
    string? Description,
    int ModelCount);

public interface ISystemStatusService
{
    Task<SystemOverviewDto> GetOverviewAsync(CancellationToken ct = default);
    Task<IReadOnlyList<BrandPreviewDto>> GetBrandsPreviewAsync(CancellationToken ct = default);
}

public sealed class SystemStatusService(IApplicationDbContext db) : ISystemStatusService
{
    public async Task<SystemOverviewDto> GetOverviewAsync(CancellationToken ct = default)
    {
        var brandsCount = await db.Brands.AsNoTracking().CountAsync(b => b.IsActive, ct);
        var modelsCount = await db.CarModels.AsNoTracking().CountAsync(m => m.Status == PublishStatus.Published, ct);
        var variantsCount = await db.CarVariants.AsNoTracking().CountAsync(v => v.Status == PublishStatus.Published, ct);
        var assets3DCount = await db.Car3DAssets.AsNoTracking().CountAsync(a => a.IsActive, ct);
        var optionsCount = await db.Options.AsNoTracking().CountAsync(o => o.IsActive, ct);
        var showroomsCount = await db.Showrooms.AsNoTracking().CountAsync(s => s.IsActive, ct);
        var inventoryAvailable = await db.InventoryVehicles.AsNoTracking().CountAsync(i => i.Status == InventoryStatus.Available, ct);

        return new SystemOverviewDto(
            Product: "AUTO360 – Premium Automotive Digital Showroom & 3D Car Configurator",
            Slogan: "AUTO360 – Configure Your Dream Car.",
            Phase: "Phase 1 – Foundation",
            Database: "AUTO360_DB (Microsoft SQL Server)",
            Metrics: new SystemMetricsDto(
                Brands: brandsCount,
                CarModels: modelsCount,
                CarVariants: variantsCount,
                Assets3D: assets3DCount,
                Options: optionsCount,
                Showrooms: showroomsCount,
                AvailableInventory: inventoryAvailable),
            ServerTimeUtc: DateTime.UtcNow);
    }

    public async Task<IReadOnlyList<BrandPreviewDto>> GetBrandsPreviewAsync(CancellationToken ct = default)
    {
        return await db.Brands
            .AsNoTracking()
            .Where(b => b.IsActive)
            .OrderBy(b => b.DisplayOrder)
            .Select(b => new BrandPreviewDto(
                b.Id,
                b.Name,
                b.Slug,
                b.Country,
                b.Description,
                b.CarModels.Count(m => m.Status == PublishStatus.Published)))
            .ToListAsync(ct);
    }
}
