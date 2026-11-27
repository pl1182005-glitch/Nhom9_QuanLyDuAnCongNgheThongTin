using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using AUTO360.BuildingBlocks.Contracts.Events;
using AUTO360.BuildingBlocks.Messaging;
using AUTO360.BuildingBlocks.Observability;
using AUTO360.BuildingBlocks.Security;
using AUTO360.BuildingBlocks.Web;
using AUTO360.Configurator.API.Domain;
using AUTO360.Configurator.API.Persistence;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace AUTO360.Configurator.API.Services;

public sealed record OptionItemDto(
    Guid Id,
    string Code,
    string GroupCode,
    string SubCategory,
    string Name,
    string? Description,
    string? HexColor,
    string? PaintFinish,
    decimal? Roughness,
    decimal? Metalness,
    decimal? Clearcoat,
    decimal? ClearcoatRoughness,
    decimal PriceDelta,
    bool IsDefault,
    int DisplayOrder);

public sealed record OptionGroupDto(
    Guid Id,
    string Code,
    string Name,
    string? Description,
    string? LinkedCameraPresetCode,
    string SelectionMode,
    int DisplayOrder,
    IReadOnlyList<OptionItemDto> Options);

public sealed record OptionRuleDto(
    Guid Id,
    string SourceOptionCode,
    string TargetOptionCode,
    string RuleType,
    string Message);

public sealed record ConfiguratorCatalogResponse(
    IReadOnlyList<OptionGroupDto> Groups,
    IReadOnlyList<OptionRuleDto> Rules);

public sealed record EvaluateConfigurationRequest(
    Guid CarVariantId,
    string[] SelectedOptionCodes,
    bool AutoResolve = false);

public sealed record SaveConfigurationRequest(
    Guid CarVariantId,
    Guid? Car3DAssetId,
    string Name,
    string[] SelectedOptionCodes,
    bool AutoResolve = true,
    bool IsPublic = true);

public sealed record SavedConfigurationDto(
    Guid Id,
    string ShareCode,
    Guid? UserId,
    Guid CarVariantId,
    Guid? Car3DAssetId,
    string BrandName,
    string ModelName,
    string ModelSlug,
    string VariantName,
    string Name,
    decimal BasePrice,
    decimal OptionsTotal,
    decimal PackageSavings,
    decimal GrandTotal,
    decimal DepositAmount,
    string? ThumbnailUrl,
    bool IsPublic,
    DateTime CreatedAtUtc,
    IReadOnlyList<EvaluatedOptionLineDto> Items);

public sealed record CatalogVariantLookupDto(
    Guid Id,
    Guid CarModelId,
    string BrandName,
    string ModelName,
    string ModelSlug,
    string VariantName,
    string VariantSlug,
    decimal BasePrice,
    decimal DepositAmount,
    string? ThumbnailUrl);

public sealed class EvaluateConfigurationValidator : AbstractValidator<EvaluateConfigurationRequest>
{
    public EvaluateConfigurationValidator()
    {
        RuleFor(x => x.CarVariantId).NotEmpty();
        RuleFor(x => x.SelectedOptionCodes)
            .NotNull()
            .Must(codes => codes.Length <= 64)
            .WithMessage("Số lượng mã tùy chọn không được vượt quá 64 mục.");
        RuleForEach(x => x.SelectedOptionCodes).MaximumLength(80);
    }
}

public sealed class SaveConfigurationValidator : AbstractValidator<SaveConfigurationRequest>
{
    public SaveConfigurationValidator()
    {
        RuleFor(x => x.CarVariantId).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MinimumLength(2).MaximumLength(160);
        RuleFor(x => x.SelectedOptionCodes)
            .NotNull()
            .Must(codes => codes.Length <= 64)
            .WithMessage("Số lượng mã tùy chọn không được vượt quá 64 mục.");
        RuleForEach(x => x.SelectedOptionCodes).MaximumLength(80);
    }
}

public interface ICatalogPricingClient
{
    Task<CatalogVariantLookupDto?> GetVariantPricingAsync(Guid variantId, CancellationToken ct = default);
}

public sealed class ResilientCatalogPricingClient(HttpClient httpClient) : ICatalogPricingClient
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public async Task<CatalogVariantLookupDto?> GetVariantPricingAsync(Guid variantId, CancellationToken ct = default)
    {
        var resp = await httpClient.GetAsync($"/api/v1/variants/{variantId}", ct);
        if (resp.StatusCode == HttpStatusCode.NotFound) return null;
        resp.EnsureSuccessStatusCode();
        return await resp.Content.ReadFromJsonAsync<CatalogVariantLookupDto>(JsonOpts, ct);
    }
}

public interface IConfiguratorService
{
    Task<ConfiguratorCatalogResponse> GetOptionCatalogAsync(Guid? variantId, CancellationToken ct = default);
    Task<CompatibilityEvaluationResult> EvaluateAsync(EvaluateConfigurationRequest req, CancellationToken ct = default);
    Task<SavedConfigurationDto> SaveAsync(SaveConfigurationRequest req, Guid? userId, CancellationToken ct = default);
    Task<SavedConfigurationDto> GetByShareCodeAsync(string shareCode, Guid? actorUserId, CancellationToken ct = default);
    Task<IReadOnlyList<SavedConfigurationDto>> GetMyConfigurationsAsync(Guid userId, CancellationToken ct = default);
    Task DeleteAsync(Guid configurationId, ICurrentUserContext actor, CancellationToken ct = default);
}

public sealed class ConfiguratorService(
    ConfiguratorServiceDbContext db,
    ICatalogPricingClient catalogClient,
    IOutboxWriter outbox,
    ICorrelationIdAccessor correlation,
    IValidator<EvaluateConfigurationRequest> evalValidator,
    IValidator<SaveConfigurationRequest> saveValidator) : IConfiguratorService
{
    private const string ShareAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    public async Task<ConfiguratorCatalogResponse> GetOptionCatalogAsync(Guid? variantId, CancellationToken ct = default)
    {
        var groups = await db.OptionGroups.AsNoTracking()
            .Where(g => g.IsActive)
            .OrderBy(g => g.DisplayOrder)
            .Include(g => g.Options.Where(o => o.IsActive))
            .ToListAsync(ct);

        var overrides = variantId.HasValue
            ? await db.VariantOptionOverrides.AsNoTracking()
                .Where(v => v.CarVariantId == variantId.Value)
                .ToDictionaryAsync(v => v.OptionId, ct)
            : new Dictionary<Guid, VariantOptionOverride>();

        var groupDtos = groups.Select(g =>
        {
            var opts = g.Options
                .Where(o => !overrides.TryGetValue(o.Id, out var ov) || ov.IsAvailable)
                .OrderBy(o => overrides.TryGetValue(o.Id, out var ov) ? ov.DisplayOrder : o.DisplayOrder)
                .Select(o =>
                {
                    overrides.TryGetValue(o.Id, out var ov);
                    return new OptionItemDto(
                        o.Id, o.Code, g.Code, o.SubCategory, o.Name, o.Description,
                        o.HexColor, o.PaintFinish?.ToString(),
                        o.Roughness, o.Metalness, o.Clearcoat, o.ClearcoatRoughness,
                        ov?.PriceDeltaOverride ?? o.DefaultPriceDelta,
                        ov?.IsDefaultOverride ?? o.IsDefault,
                        ov?.DisplayOrder ?? o.DisplayOrder);
                })
                .ToList();

            return new OptionGroupDto(
                g.Id, g.Code, g.Name, g.Description, g.LinkedCameraPresetCode,
                g.SelectionMode.ToString(), g.DisplayOrder, opts);
        }).ToList();

        var rules = await db.OptionRules.AsNoTracking()
            .Include(r => r.SourceOption)
            .Include(r => r.TargetOption)
            .Where(r => r.IsActive && (r.CarVariantId == null || (variantId.HasValue && r.CarVariantId == variantId.Value)))
            .Select(r => new OptionRuleDto(r.Id, r.SourceOption.Code, r.TargetOption.Code, r.RuleType.ToString(), r.Message))
            .ToListAsync(ct);

        return new ConfiguratorCatalogResponse(groupDtos, rules);
    }

    public async Task<CompatibilityEvaluationResult> EvaluateAsync(EvaluateConfigurationRequest req, CancellationToken ct = default)
    {
        await evalValidator.ValidateAndThrowAsync(req, ct);

        var variantSnapshot = await EnsureVariantSnapshotAsync(req.CarVariantId, ct);
        var (catalogByCode, activeRules) = await LoadEngineInputsAsync(req.CarVariantId, ct);

        return OptionCompatibilityEngine.Evaluate(
            variantSnapshot.BasePrice,
            variantSnapshot.DepositAmount,
            req.SelectedOptionCodes,
            catalogByCode,
            activeRules,
            req.AutoResolve);
    }

    public async Task<SavedConfigurationDto> SaveAsync(SaveConfigurationRequest req, Guid? userId, CancellationToken ct = default)
    {
        await saveValidator.ValidateAndThrowAsync(req, ct);

        var variantSnapshot = await EnsureVariantSnapshotAsync(req.CarVariantId, ct);
        var (catalogByCode, activeRules) = await LoadEngineInputsAsync(req.CarVariantId, ct);

        // ALWAYS recalculate authoritatively on the server — NEVER trust client totals!
        var eval = OptionCompatibilityEngine.Evaluate(
            variantSnapshot.BasePrice,
            variantSnapshot.DepositAmount,
            req.SelectedOptionCodes,
            catalogByCode,
            activeRules,
            req.AutoResolve);

        if (!eval.IsValid)
        {
            var reason = string.Join(" ", eval.Conflicts.Select(c => c.Message));
            throw new BusinessRuleException("CONFIGURATION_CONFLICT", $"Cấu hình xe không hợp lệ: {reason}");
        }

        SavedConfigurationDto? savedDto = null;
        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var shareCode = await GenerateUniqueShareCodeAsync(ct);
            var entity = new SavedConfiguration
            {
                ShareCode = shareCode,
                UserId = userId,
                CarVariantId = variantSnapshot.CarVariantId,
                Car3DAssetId = req.Car3DAssetId,
                BrandNameSnapshot = variantSnapshot.BrandName,
                ModelNameSnapshot = variantSnapshot.ModelName,
                ModelSlugSnapshot = variantSnapshot.ModelSlug,
                VariantNameSnapshot = variantSnapshot.VariantName,
                Name = req.Name.Trim(),
                BasePriceSnapshot = eval.BasePrice,
                OptionsTotalSnapshot = eval.OptionsTotal,
                PackageSavingsSnapshot = eval.PackageSavings,
                GrandTotalSnapshot = eval.GrandTotal,
                DepositAmountSnapshot = eval.DepositAmount,
                ThumbnailUrl = variantSnapshot.ThumbnailUrl ?? "/storage/images/poc-coupe-fallback.svg",
                IsPublic = req.IsPublic
            };

            foreach (var item in eval.Items)
            {
                entity.Items.Add(new SavedConfigurationItem
                {
                    OptionId = item.OptionId,
                    OptionCodeSnapshot = item.Code,
                    OptionNameSnapshot = item.Name,
                    OptionGroupCodeSnapshot = item.GroupCode,
                    SubCategorySnapshot = item.SubCategory,
                    RetailPriceDeltaAtSave = item.RetailPriceDelta,
                    PriceDeltaAtSave = item.EffectivePriceDelta,
                    IsIncludedFree = item.IsIncludedFree,
                    IncludedByPackageOptionId = item.IncludedByPackageOptionId
                });
            }

            db.SavedConfigurations.Add(entity);

            outbox.Enqueue(new ConfigurationSavedV1(
                ConfigurationId: entity.Id,
                ShareCode: entity.ShareCode,
                UserId: entity.UserId,
                CarVariantId: entity.CarVariantId,
                GrandTotal: entity.GrandTotalSnapshot,
                CorrelationId: correlation.CorrelationId));

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            savedDto = new SavedConfigurationDto(
                entity.Id, entity.ShareCode, entity.UserId, entity.CarVariantId, entity.Car3DAssetId,
                entity.BrandNameSnapshot, entity.ModelNameSnapshot, entity.ModelSlugSnapshot, entity.VariantNameSnapshot,
                entity.Name, entity.BasePriceSnapshot, entity.OptionsTotalSnapshot, entity.PackageSavingsSnapshot,
                entity.GrandTotalSnapshot, entity.DepositAmountSnapshot, entity.ThumbnailUrl, entity.IsPublic,
                entity.CreatedAt, eval.Items);
        });

        return savedDto!;
    }

    public async Task<SavedConfigurationDto> GetByShareCodeAsync(string shareCode, Guid? actorUserId, CancellationToken ct = default)
    {
        var normalized = shareCode.Trim().ToUpperInvariant();
        var config = await db.SavedConfigurations.AsNoTracking()
            .Include(c => c.Items)
            .FirstOrDefaultAsync(c =>
                c.ShareCode == normalized
                && (c.IsPublic || (actorUserId.HasValue && c.UserId == actorUserId.Value)), ct)
            ?? throw new NotFoundException("Configuration", shareCode);

        // Privacy hardening: do NOT expose internal UserId on anonymous/third-party share lookups
        var includeOwnerId = actorUserId.HasValue && config.UserId == actorUserId.Value;
        return MapToDto(config, includeOwnerId);
    }

    public async Task<IReadOnlyList<SavedConfigurationDto>> GetMyConfigurationsAsync(Guid userId, CancellationToken ct = default)
    {
        var configs = await db.SavedConfigurations.AsNoTracking()
            .Include(c => c.Items)
            .Where(c => c.UserId == userId)
            .OrderByDescending(c => c.CreatedAt)
            .Take(50)
            .ToListAsync(ct);

        return configs.Select(c => MapToDto(c, includeOwnerId: true)).ToList();
    }

    public async Task DeleteAsync(Guid configurationId, ICurrentUserContext actor, CancellationToken ct = default)
    {
        var config = await db.SavedConfigurations.FirstOrDefaultAsync(c => c.Id == configurationId, ct)
            ?? throw new NotFoundException("Configuration", configurationId);

        var isOwner = actor.UserId.HasValue && config.UserId == actor.UserId.Value;
        var isAdmin = actor.Roles.Contains(RoleNames.SuperAdmin);
        if (!isOwner && !isAdmin)
        {
            throw new ForbiddenException("Bạn chỉ có thể xóa các cấu hình xe thuộc Garage của mình.");
        }

        config.IsDeleted = true;
        config.DeletedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    private async Task<VariantPriceSnapshot> EnsureVariantSnapshotAsync(Guid variantId, CancellationToken ct)
    {
        var snapshot = await db.VariantPriceSnapshots.AsNoTracking()
            .FirstOrDefaultAsync(s => s.CarVariantId == variantId, ct);

        if (snapshot is not null && snapshot.SyncedAtUtc > DateTime.UtcNow.AddMinutes(-15))
        {
            return snapshot;
        }

        CatalogVariantLookupDto? remote;
        try
        {
            remote = await catalogClient.GetVariantPricingAsync(variantId, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException && snapshot is not null)
        {
            // Graceful degradation ONLY on transient transport/5xx failure — NEVER swallow cancellation!
            return snapshot;
        }

        if (remote is null)
        {
            // Catalog confirmed 404 (deleted or unpublished) -> evict stale cache & reject!
            if (snapshot is not null)
            {
                await db.VariantPriceSnapshots.Where(s => s.CarVariantId == variantId).ExecuteDeleteAsync(ct);
            }
            throw new NotFoundException("CarVariant", variantId);
        }

        return await UpsertVariantSnapshotAsync(remote, ct);
    }

    private async Task<VariantPriceSnapshot> UpsertVariantSnapshotAsync(CatalogVariantLookupDto remote, CancellationToken ct)
    {
        var strategy = db.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            var existing = await db.VariantPriceSnapshots.FirstOrDefaultAsync(s => s.CarVariantId == remote.Id, ct);
            if (existing is null)
            {
                var created = new VariantPriceSnapshot
                {
                    CarVariantId = remote.Id,
                    CarModelId = remote.CarModelId,
                    BrandName = remote.BrandName,
                    ModelName = remote.ModelName,
                    ModelSlug = remote.ModelSlug,
                    VariantName = remote.VariantName,
                    VariantSlug = remote.VariantSlug,
                    BasePrice = remote.BasePrice,
                    DepositAmount = remote.DepositAmount,
                    ThumbnailUrl = remote.ThumbnailUrl,
                    SyncedAtUtc = DateTime.UtcNow
                };
                db.VariantPriceSnapshots.Add(created);
                try
                {
                    await db.SaveChangesAsync(ct);
                    return created;
                }
                catch (DbUpdateException ex) when (IsUniqueKeyViolation(ex))
                {
                    // Concurrent cache-miss inserted the same CarVariantId PK -> re-query & update cleanly!
                    db.ChangeTracker.Clear();
                    existing = await db.VariantPriceSnapshots.SingleAsync(s => s.CarVariantId == remote.Id, ct);
                }
            }

            existing.BrandName = remote.BrandName;
            existing.ModelName = remote.ModelName;
            existing.ModelSlug = remote.ModelSlug;
            existing.VariantName = remote.VariantName;
            existing.VariantSlug = remote.VariantSlug;
            existing.BasePrice = remote.BasePrice;
            existing.DepositAmount = remote.DepositAmount;
            existing.ThumbnailUrl = remote.ThumbnailUrl;
            existing.SyncedAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            return existing;
        });
    }

    private static bool IsUniqueKeyViolation(DbUpdateException ex)
    {
        var inner = ex.InnerException;
        if (inner is null) return false;
        var numProp = inner.GetType().GetProperty("Number");
        if (numProp?.GetValue(inner) is int code && (code == 2627 || code == 2601)) return true;
        return inner.Message.Contains("PRIMARY KEY constraint", StringComparison.OrdinalIgnoreCase)
            || inner.Message.Contains("duplicate key", StringComparison.OrdinalIgnoreCase);
    }

    private async Task<(Dictionary<string, OptionDefinition> Catalog, List<OptionRuleDefinition> Rules)> LoadEngineInputsAsync(
        Guid variantId, CancellationToken ct)
    {
        var options = await db.Options.AsNoTracking()
            .Include(o => o.OptionGroup)
            .Where(o => o.IsActive && o.OptionGroup.IsActive)
            .ToListAsync(ct);

        var overrides = await db.VariantOptionOverrides.AsNoTracking()
            .Where(v => v.CarVariantId == variantId)
            .ToDictionaryAsync(v => v.OptionId, ct);

        var catalog = new Dictionary<string, OptionDefinition>(StringComparer.OrdinalIgnoreCase);
        foreach (var o in options)
        {
            if (overrides.TryGetValue(o.Id, out var ov) && !ov.IsAvailable) continue;
            catalog[o.Code] = new OptionDefinition(
                o.Id, o.Code, o.OptionGroup.Code, o.OptionGroup.SelectionMode, o.SubCategory,
                o.Name, ov?.PriceDeltaOverride ?? o.DefaultPriceDelta, ov?.IsDefaultOverride ?? o.IsDefault);
        }

        var rules = await db.OptionRules.AsNoTracking()
            .Include(r => r.SourceOption)
            .Include(r => r.TargetOption)
            .Where(r => r.IsActive && (r.CarVariantId == null || r.CarVariantId == variantId))
            .Select(r => new OptionRuleDefinition(
                r.SourceOptionId, r.SourceOption.Code, r.TargetOptionId, r.TargetOption.Code, r.RuleType, r.Message))
            .ToListAsync(ct);

        return (catalog, rules);
    }

    private async Task<string> GenerateUniqueShareCodeAsync(CancellationToken ct)
    {
        for (int attempt = 0; attempt < 12; attempt++)
        {
            var chars = new char[8];
            var bytes = RandomNumberGenerator.GetBytes(8);
            for (int i = 0; i < 8; i++) chars[i] = ShareAlphabet[bytes[i] % ShareAlphabet.Length];
            var code = $"A360-{new string(chars)}";
            if (!await db.SavedConfigurations.IgnoreQueryFilters().AnyAsync(c => c.ShareCode == code, ct))
            {
                return code;
            }
        }
        throw new ConflictException("SHARECODE_GENERATION_FAILED", "Không thể sinh mã chia sẻ cấu hình duy nhất. Vui lòng thử lại.");
    }

    private static SavedConfigurationDto MapToDto(SavedConfiguration c, bool includeOwnerId)
    {
        var pkgCodeById = c.Items.ToDictionary(i => i.OptionId, i => i.OptionCodeSnapshot);
        var items = c.Items.OrderBy(i => i.OptionGroupCodeSnapshot).ThenBy(i => i.OptionCodeSnapshot)
            .Select(i => new EvaluatedOptionLineDto(
                i.OptionId,
                i.OptionCodeSnapshot,
                i.OptionGroupCodeSnapshot,
                i.SubCategorySnapshot,
                i.OptionNameSnapshot,
                i.RetailPriceDeltaAtSave,
                i.PriceDeltaAtSave,
                i.IsIncludedFree,
                i.IncludedByPackageOptionId.HasValue && pkgCodeById.TryGetValue(i.IncludedByPackageOptionId.Value, out var pc) ? pc : null,
                i.IncludedByPackageOptionId))
            .ToList();

        return new SavedConfigurationDto(
            c.Id, c.ShareCode, includeOwnerId ? c.UserId : null, c.CarVariantId, c.Car3DAssetId,
            c.BrandNameSnapshot, c.ModelNameSnapshot, c.ModelSlugSnapshot, c.VariantNameSnapshot,
            c.Name, c.BasePriceSnapshot, c.OptionsTotalSnapshot, c.PackageSavingsSnapshot,
            c.GrandTotalSnapshot, c.DepositAmountSnapshot, c.ThumbnailUrl, c.IsPublic,
            c.CreatedAt, items);
    }
}

/// <summary>
/// Idempotent RabbitMQ consumer updating Configurator's local VariantPriceSnapshot
/// whenever Catalog Service emits CarPriceChangedV1, with out-of-order timestamp guard.
/// </summary>
public sealed class CarPriceChangedConsumerHandler(
    ConfiguratorServiceDbContext db,
    ILogger<CarPriceChangedConsumerHandler> logger) : IIntegrationEventHandler
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public string EventType => EventRoutingKeys.CarPriceChangedV1;
    public string ConsumerName => "Configurator.CarPriceChangedConsumerHandler";

    public async Task HandleAsync(Guid messageId, string payloadJson, string correlationId, CancellationToken ct)
    {
        var evt = JsonSerializer.Deserialize<CarPriceChangedV1>(payloadJson, JsonOpts)
            ?? throw new InvalidDataException($"Invalid CarPriceChangedV1 payload for message {messageId}.");

        var existing = await db.VariantPriceSnapshots.FirstOrDefaultAsync(s => s.CarVariantId == evt.CarVariantId, ct);
        if (existing is not null)
        {
            if (existing.LastPriceChangedAtUtc.HasValue && evt.OccurredAtUtc < existing.LastPriceChangedAtUtc.Value)
            {
                logger.LogWarning(
                    "Ignored out-of-order CarPriceChangedV1 ({MessageId}, occurred {Occurred}) older than latest snapshot change ({Latest}).",
                    messageId, evt.OccurredAtUtc, existing.LastPriceChangedAtUtc.Value);
                return;
            }

            existing.BasePrice = evt.NewBasePrice;
            existing.DepositAmount = evt.NewDepositAmount;
            existing.SyncedAtUtc = DateTime.UtcNow;
            existing.LastPriceChangedAtUtc = evt.OccurredAtUtc;

            logger.LogInformation(
                "Updated VariantPriceSnapshot for {VariantSlug} ({VariantId}) to {NewPrice} VND via CarPriceChangedV1 ({MessageId}).",
                evt.VariantSlug, evt.CarVariantId, evt.NewBasePrice, messageId);
        }
        else
        {
            logger.LogInformation(
                "Received CarPriceChangedV1 ({MessageId}) for uncached variant {VariantId}; next lookup will pull latest price from Catalog.",
                messageId, evt.CarVariantId);
        }
    }
}
