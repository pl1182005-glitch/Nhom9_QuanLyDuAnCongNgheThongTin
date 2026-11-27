using System.Text.Json;
using AUTO360.BuildingBlocks.Contracts.Events;
using AUTO360.BuildingBlocks.Messaging;
using AUTO360.BuildingBlocks.Observability;
using AUTO360.BuildingBlocks.Web;
using AUTO360.Catalog.API.Domain;
using AUTO360.Catalog.API.Persistence;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace AUTO360.Catalog.API.Services;

public sealed record BrandDto(Guid Id, string Name, string Slug, string Country, string? Description, string? LogoUrl, int DisplayOrder, bool IsActive, int ModelCount);
public sealed record CreateBrandRequest(string Name, string Country, string? Description, int DisplayOrder = 10);
public sealed record UpdateVariantPriceRequest(decimal NewBasePrice, decimal? NewDepositAmount);

public sealed record CarCardDto(
    Guid Id, string Name, string Slug, string? Tagline, string BrandName, string BrandSlug,
    string SegmentName, string BodyTypeName, int LaunchYear, bool IsFeatured, bool IsNewRelease,
    decimal StartingPrice, int MaxHorsepower, bool Has3DModel, string? ThumbnailUrl, int VariantCount);

public sealed record CarVariantDetailDto(
    Guid Id, string Name, string Slug, string TrimCode, int ModelYear, decimal BasePrice, decimal DepositAmount,
    string FuelTypeName, string FuelBadge, byte Seats, byte Doors, int Horsepower, int TorqueNm,
    decimal? AccelerationZeroToHundred, int? TopSpeedKmh, string Drivetrain, string Transmission,
    bool IsDefaultVariant, bool Has3DAsset);

public sealed record CarDetailDto(
    Guid Id, string Name, string Slug, string? Tagline, string? Description, string BrandName, string BrandSlug,
    string SegmentName, string BodyTypeName, int LaunchYear, bool IsIllustrativeData,
    IReadOnlyList<CarVariantDetailDto> Variants, IReadOnlyList<string> Images);

public sealed record Asset3DDetailDto(
    Guid Id, Guid CarVariantId, int Version, string AssetName, string GlbPath, long FileSizeBytes,
    string Sha256Checksum, string FallbackImageUrl, bool IsPlaceholder,
    IReadOnlyList<object> MaterialMappings, IReadOnlyList<object> MeshMappings, IReadOnlyList<object> CameraPresets);

public sealed record CatalogSummaryDto(int Brands, int CarModels, int CarVariants, int Assets3D, string Database);

public sealed record VariantPricingLookupDto(
    Guid Id, Guid CarModelId, string BrandName, string ModelName, string ModelSlug,
    string VariantName, string VariantSlug, decimal BasePrice, decimal DepositAmount, string? ThumbnailUrl);

public sealed record CarQueryFilter(
    string? Q, string? Brand, string? Segment, string? BodyType, string? FuelType,
    decimal? MinPrice, decimal? MaxPrice, int? Year, byte? Seats, int? MinHp,
    bool? Featured, bool? NewRelease, string? Sort, int Page = 1, int PageSize = 12);

public sealed class CreateBrandValidator : AbstractValidator<CreateBrandRequest>
{
    public CreateBrandValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Country).NotEmpty().MaximumLength(80);
    }
}

public sealed class UpdateVariantPriceValidator : AbstractValidator<UpdateVariantPriceRequest>
{
    public UpdateVariantPriceValidator()
    {
        RuleFor(x => x.NewBasePrice).GreaterThanOrEqualTo(0);
        RuleFor(x => x.NewDepositAmount).GreaterThanOrEqualTo(0).When(x => x.NewDepositAmount.HasValue);
    }
}

public interface ICatalogService
{
    Task<CatalogSummaryDto> GetSummaryAsync(CancellationToken ct = default);
    Task<IReadOnlyList<BrandDto>> GetBrandsAsync(CancellationToken ct = default);
    Task<BrandDto> CreateBrandAsync(CreateBrandRequest req, CancellationToken ct = default);
    Task<object> GetLookupsAsync(CancellationToken ct = default);
    Task<PagedResult<CarCardDto>> GetCarsAsync(CarQueryFilter filter, CancellationToken ct = default);
    Task<CarDetailDto> GetCarBySlugAsync(string slug, CancellationToken ct = default);
    Task<VariantPricingLookupDto> GetVariantPricingLookupAsync(Guid variantId, CancellationToken ct = default);
    Task<CarVariantDetailDto> UpdateVariantPriceAsync(Guid variantId, UpdateVariantPriceRequest req, CancellationToken ct = default);
    Task<Asset3DDetailDto> GetActiveAsset3DByVariantAsync(Guid variantId, CancellationToken ct = default);
}

public sealed class CatalogService(
    CatalogServiceDbContext db,
    IOutboxWriter outbox,
    ICorrelationIdAccessor correlation,
    IHostEnvironment environment,
    IValidator<CreateBrandRequest> brandValidator,
    IValidator<UpdateVariantPriceRequest> priceValidator) : ICatalogService
{
    public async Task<CatalogSummaryDto> GetSummaryAsync(CancellationToken ct = default) =>
        new(
            Brands: await db.Brands.AsNoTracking().CountAsync(b => b.IsActive, ct),
            CarModels: await db.CarModels.AsNoTracking().CountAsync(m => m.Status == PublishStatus.Published, ct),
            CarVariants: await db.CarVariants.AsNoTracking().CountAsync(v => v.Status == PublishStatus.Published && v.CarModel.Status == PublishStatus.Published, ct),
            Assets3D: await db.Car3DAssets.AsNoTracking().CountAsync(a => a.IsActive && a.CarVariant.Status == PublishStatus.Published, ct),
            Database: environment.IsDevelopment() ? "auto360_catalog_db (Microsoft SQL Server)" : "AUTO360 Catalog Service");

    public async Task<IReadOnlyList<BrandDto>> GetBrandsAsync(CancellationToken ct = default) =>
        await db.Brands.AsNoTracking()
            .Where(b => b.IsActive)
            .OrderBy(b => b.DisplayOrder)
            .Select(b => new BrandDto(
                b.Id, b.Name, b.Slug, b.Country, b.Description, b.LogoUrl, b.DisplayOrder, b.IsActive,
                b.CarModels.Count(m => m.Status == PublishStatus.Published)))
            .ToListAsync(ct);

    public async Task<BrandDto> CreateBrandAsync(CreateBrandRequest req, CancellationToken ct = default)
    {
        await brandValidator.ValidateAndThrowAsync(req, ct);
        var slug = CatalogSeeder.ToAsciiSlug(req.Name);
        if (string.IsNullOrWhiteSpace(slug))
        {
            throw new BusinessRuleException("INVALID_BRAND_SLUG", "Tên thương hiệu phải chứa ít nhất một ký tự chữ hoặc số hợp lệ.");
        }
        if (await db.Brands.AnyAsync(b => b.Slug == slug, ct))
        {
            throw new ConflictException("BRAND_SLUG_EXISTS", $"Thương hiệu với slug '{slug}' đã tồn tại.");
        }

        var brand = new Brand
        {
            Name = req.Name.Trim(),
            Slug = slug,
            Country = req.Country.Trim(),
            Description = req.Description?.Trim(),
            LogoUrl = "/storage/images/poc-coupe-fallback.svg",
            BannerUrl = "/storage/images/poc-coupe-fallback.svg",
            DisplayOrder = req.DisplayOrder,
            IsActive = true
        };
        db.Brands.Add(brand);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            throw new ConflictException("BRAND_SLUG_EXISTS", $"Thương hiệu với slug '{slug}' đã tồn tại.");
        }
        return new BrandDto(brand.Id, brand.Name, brand.Slug, brand.Country, brand.Description, brand.LogoUrl, brand.DisplayOrder, brand.IsActive, 0);
    }

    public async Task<object> GetLookupsAsync(CancellationToken ct = default) => new
    {
        segments = await db.Segments.AsNoTracking().OrderBy(x => x.DisplayOrder).ToListAsync(ct),
        bodyTypes = await db.BodyTypes.AsNoTracking().OrderBy(x => x.DisplayOrder).ToListAsync(ct),
        fuelTypes = await db.FuelTypes.AsNoTracking().OrderBy(x => x.DisplayOrder).ToListAsync(ct)
    };

    public async Task<PagedResult<CarCardDto>> GetCarsAsync(CarQueryFilter f, CancellationToken ct = default)
    {
        var page = Math.Max(1, f.Page);
        var pageSize = Math.Clamp(f.PageSize, 1, 100);

        var query = db.CarModels.AsNoTracking()
            .Where(m => m.Status == PublishStatus.Published && m.Brand.IsActive);

        if (!string.IsNullOrWhiteSpace(f.Q))
        {
            var term = f.Q.Trim();
            query = query.Where(m => m.Name.Contains(term) || m.Brand.Name.Contains(term) || (m.Tagline != null && m.Tagline.Contains(term)));
        }
        if (!string.IsNullOrWhiteSpace(f.Brand)) query = query.Where(m => m.Brand.Slug == f.Brand);
        if (!string.IsNullOrWhiteSpace(f.Segment)) query = query.Where(m => m.Segment.Slug == f.Segment);
        if (!string.IsNullOrWhiteSpace(f.BodyType)) query = query.Where(m => m.BodyType.Slug == f.BodyType);
        if (f.Year.HasValue) query = query.Where(m => m.LaunchYear == f.Year.Value);
        if (f.Featured.HasValue) query = query.Where(m => m.IsFeatured == f.Featured.Value);
        if (f.NewRelease.HasValue) query = query.Where(m => m.IsNewRelease == f.NewRelease.Value);

        // Combine variant-level criteria on the SAME Published variant so MinPrice/MaxPrice ranges stay exact
        var hasVariantCriteria = !string.IsNullOrWhiteSpace(f.FuelType)
            || f.MinPrice.HasValue || f.MaxPrice.HasValue
            || f.Seats.HasValue || f.MinHp.HasValue;

        if (hasVariantCriteria)
        {
            query = query.Where(m => m.Variants.Any(v =>
                v.Status == PublishStatus.Published
                && (string.IsNullOrWhiteSpace(f.FuelType) || v.FuelType.Slug == f.FuelType)
                && (!f.MinPrice.HasValue || v.BasePrice >= f.MinPrice.Value)
                && (!f.MaxPrice.HasValue || v.BasePrice <= f.MaxPrice.Value)
                && (!f.Seats.HasValue || v.Seats == f.Seats.Value)
                && (!f.MinHp.HasValue || v.Horsepower >= f.MinHp.Value)));
        }

        var total = await query.CountAsync(ct);

        query = f.Sort switch
        {
            "price_asc" => query.OrderBy(m => m.Variants.Where(v => v.Status == PublishStatus.Published).Min(v => (decimal?)v.BasePrice) ?? decimal.MaxValue),
            "price_desc" => query.OrderByDescending(m => m.Variants.Where(v => v.Status == PublishStatus.Published).Max(v => (decimal?)v.BasePrice) ?? 0m),
            "hp_desc" => query.OrderByDescending(m => m.Variants.Where(v => v.Status == PublishStatus.Published).Max(v => (int?)v.Horsepower) ?? 0),
            _ => query.OrderByDescending(m => m.IsFeatured).ThenBy(m => m.Brand.DisplayOrder).ThenBy(m => m.Name)
        };

        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(m => new CarCardDto(
                m.Id, m.Name, m.Slug, m.Tagline, m.Brand.Name, m.Brand.Slug,
                m.Segment.Name, m.BodyType.Name, m.LaunchYear, m.IsFeatured, m.IsNewRelease,
                m.Variants.Where(v => v.Status == PublishStatus.Published).Min(v => (decimal?)v.BasePrice) ?? 0m,
                m.Variants.Where(v => v.Status == PublishStatus.Published).Max(v => (int?)v.Horsepower) ?? 0,
                m.Variants.Any(v => v.Status == PublishStatus.Published && v.Assets3D.Any(a => a.IsActive)),
                m.Images.OrderBy(i => i.DisplayOrder).Select(i => i.Url).FirstOrDefault(),
                m.Variants.Count(v => v.Status == PublishStatus.Published)))
            .ToListAsync(ct);

        return new PagedResult<CarCardDto>(items, page, pageSize, total);
    }

    public async Task<CarDetailDto> GetCarBySlugAsync(string slug, CancellationToken ct = default)
    {
        var model = await db.CarModels.AsNoTracking()
            .Include(m => m.Brand)
            .Include(m => m.Segment)
            .Include(m => m.BodyType)
            .Include(m => m.Images)
            .Include(m => m.Variants.Where(v => v.Status == PublishStatus.Published)).ThenInclude(v => v.FuelType)
            .Include(m => m.Variants.Where(v => v.Status == PublishStatus.Published)).ThenInclude(v => v.Assets3D)
            .AsSplitQuery()
            .FirstOrDefaultAsync(m => m.Slug == slug && m.Status == PublishStatus.Published && m.Brand.IsActive, ct)
            ?? throw new NotFoundException("CarModel", slug);

        var variants = model.Variants.OrderBy(v => v.BasePrice).Select(v => new CarVariantDetailDto(
            v.Id, v.Name, v.Slug, v.TrimCode, v.ModelYear, v.BasePrice, v.DepositAmount,
            v.FuelType.Name, v.FuelType.BadgeLabel, v.Seats, v.Doors, v.Horsepower, v.TorqueNm,
            v.AccelerationZeroToHundred, v.TopSpeedKmh, v.Drivetrain, v.Transmission,
            v.IsDefaultVariant, v.Assets3D.Any(a => a.IsActive))).ToList();

        return new CarDetailDto(
            model.Id, model.Name, model.Slug, model.Tagline, model.Description,
            model.Brand.Name, model.Brand.Slug, model.Segment.Name, model.BodyType.Name,
            model.LaunchYear, model.IsIllustrativeData, variants,
            model.Images.OrderBy(i => i.DisplayOrder).Select(i => i.Url).ToList());
    }

    public async Task<VariantPricingLookupDto> GetVariantPricingLookupAsync(Guid variantId, CancellationToken ct = default)
    {
        var variant = await db.CarVariants.AsNoTracking()
            .Where(v => v.Id == variantId
                && v.Status == PublishStatus.Published
                && v.CarModel.Status == PublishStatus.Published
                && v.CarModel.Brand.IsActive)
            .Select(v => new VariantPricingLookupDto(
                v.Id,
                v.CarModelId,
                v.CarModel.Brand.Name,
                v.CarModel.Name,
                v.CarModel.Slug,
                v.Name,
                v.Slug,
                v.BasePrice,
                v.DepositAmount,
                v.CarModel.Images.OrderBy(i => i.DisplayOrder).Select(i => i.Url).FirstOrDefault()))
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("CarVariant", variantId);

        return variant;
    }

    public async Task<CarVariantDetailDto> UpdateVariantPriceAsync(
        Guid variantId, UpdateVariantPriceRequest req, CancellationToken ct = default)
    {
        await priceValidator.ValidateAndThrowAsync(req, ct);

        CarVariantDetailDto? resultDto = null;
        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var variant = await db.CarVariants
                .Include(v => v.FuelType)
                .Include(v => v.Assets3D)
                .FirstOrDefaultAsync(v => v.Id == variantId, ct)
                ?? throw new NotFoundException("CarVariant", variantId);

            var oldPrice = variant.BasePrice;
            var newDeposit = req.NewDepositAmount
                ?? Math.Max(50_000_000m, Math.Round(req.NewBasePrice * 0.05m / 10_000_000m) * 10_000_000m);

            variant.BasePrice = req.NewBasePrice;
            variant.DepositAmount = newDeposit;
            variant.UpdatedAt = DateTime.UtcNow;

            // Transactional Outbox in the SAME SQL Server transaction
            outbox.Enqueue(new CarPriceChangedV1(
                CarVariantId: variant.Id,
                CarModelId: variant.CarModelId,
                VariantSlug: variant.Slug,
                OldBasePrice: oldPrice,
                NewBasePrice: req.NewBasePrice,
                NewDepositAmount: newDeposit,
                CorrelationId: correlation.CorrelationId));

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            resultDto = new CarVariantDetailDto(
                variant.Id, variant.Name, variant.Slug, variant.TrimCode, variant.ModelYear,
                variant.BasePrice, variant.DepositAmount, variant.FuelType.Name, variant.FuelType.BadgeLabel,
                variant.Seats, variant.Doors, variant.Horsepower, variant.TorqueNm,
                variant.AccelerationZeroToHundred, variant.TopSpeedKmh, variant.Drivetrain,
                variant.Transmission, variant.IsDefaultVariant, variant.Assets3D.Any(a => a.IsActive));
        });

        return resultDto!;
    }

    public async Task<Asset3DDetailDto> GetActiveAsset3DByVariantAsync(Guid variantId, CancellationToken ct = default)
    {
        var asset = await db.Car3DAssets.AsNoTracking()
            .Include(a => a.MaterialMappings)
            .Include(a => a.MeshMappings)
            .Include(a => a.CameraPresets)
            .AsSplitQuery()
            .FirstOrDefaultAsync(a =>
                a.CarVariantId == variantId
                && a.IsActive
                && a.CarVariant.Status == PublishStatus.Published
                && a.CarVariant.CarModel.Status == PublishStatus.Published
                && a.CarVariant.CarModel.Brand.IsActive, ct)
            ?? throw new NotFoundException("Car3DAsset", variantId);

        return new Asset3DDetailDto(
            asset.Id, asset.CarVariantId, asset.Version, asset.AssetName, asset.GlbPath,
            asset.FileSizeBytes, asset.Sha256Checksum, asset.FallbackImageUrl, asset.IsPlaceholder,
            asset.MaterialMappings.Select(m => (object)new { semanticRole = m.SemanticRole.ToString(), m.TargetMaterialPattern, m.UseRegex, m.DefaultHexColor }).ToList(),
            asset.MeshMappings.Select(m => (object)new { m.OptionCode, m.TargetMeshPattern, actionType = m.ActionType.ToString(), m.DefaultVisible }).ToList(),
            asset.CameraPresets.OrderBy(c => c.DisplayOrder).Select(c => (object)new { code = c.PresetCode, c.Label, position = new[] { c.PosX, c.PosY, c.PosZ }, target = new[] { c.TargetX, c.TargetY, c.TargetZ }, c.Fov }).ToList());
    }
}

public sealed class UserRegisteredAuditHandler(
    CatalogServiceDbContext db,
    ILogger<UserRegisteredAuditHandler> logger) : IIntegrationEventHandler
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public string EventType => EventRoutingKeys.UserRegisteredV1;
    public string ConsumerName => "Catalog.UserRegisteredAuditHandler";

    public Task HandleAsync(Guid messageId, string payloadJson, string correlationId, CancellationToken ct)
    {
        var evt = JsonSerializer.Deserialize<UserRegisteredV1>(payloadJson, JsonOpts);
        db.IntegrationAudits.Add(new CatalogIntegrationAudit
        {
            MessageId = messageId,
            EventType = EventType,
            CorrelationId = correlationId,
            Summary = $"Received UserRegisteredV1 for {evt?.Email ?? "unknown"}",
            ReceivedAtUtc = DateTime.UtcNow
        });
        logger.LogInformation("Catalog Service processed {EventType} ({MessageId}) idempotently.", EventType, messageId);
        return Task.CompletedTask;
    }
}
