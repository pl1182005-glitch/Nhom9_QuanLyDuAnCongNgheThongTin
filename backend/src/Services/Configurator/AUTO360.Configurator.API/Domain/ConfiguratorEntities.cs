namespace AUTO360.Configurator.API.Domain;

public enum OptionSelectionMode
{
    Single = 1,
    Multiple = 2
}

public enum OptionRuleType
{
    Requires = 1,
    Conflicts = 2,
    Includes = 3
}

public enum PaintFinishType
{
    Glossy = 1,
    Metallic = 2,
    Matte = 3,
    Pearl = 4
}

public abstract class ConfiguratorEntity
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
}

public abstract class SoftDeletableConfiguratorEntity : ConfiguratorEntity
{
    public bool IsDeleted { get; set; }
    public DateTime? DeletedAt { get; set; }
}

public sealed class OptionGroup : ConfiguratorEntity
{
    public required string Code { get; set; }
    public required string Name { get; set; }
    public string? Description { get; set; }
    public string? LinkedCameraPresetCode { get; set; }
    public OptionSelectionMode SelectionMode { get; set; } = OptionSelectionMode.Multiple;
    public int DisplayOrder { get; set; }
    public bool IsActive { get; set; } = true;

    public ICollection<Option> Options { get; set; } = [];
}

public sealed class Option : SoftDeletableConfiguratorEntity
{
    public Guid OptionGroupId { get; set; }
    public OptionGroup OptionGroup { get; set; } = null!;

    public required string Code { get; set; }
    public required string SubCategory { get; set; }
    public required string Name { get; set; }
    public string? Description { get; set; }
    public string? HexColor { get; set; }
    public PaintFinishType? PaintFinish { get; set; }
    public decimal? Roughness { get; set; }
    public decimal? Metalness { get; set; }
    public decimal? Clearcoat { get; set; }
    public decimal? ClearcoatRoughness { get; set; }
    public string? ThumbnailUrl { get; set; }
    public decimal DefaultPriceDelta { get; set; }
    public bool IsDefault { get; set; }
    public int DisplayOrder { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class VariantOptionOverride : ConfiguratorEntity
{
    public Guid CarVariantId { get; set; }
    public Guid OptionId { get; set; }
    public Option Option { get; set; } = null!;

    public decimal? PriceDeltaOverride { get; set; }
    public bool? IsDefaultOverride { get; set; }
    public bool IsAvailable { get; set; } = true;
    public int DisplayOrder { get; set; }
}

public sealed class OptionRule : ConfiguratorEntity
{
    public Guid? CarVariantId { get; set; }

    public Guid SourceOptionId { get; set; }
    public Option SourceOption { get; set; } = null!;

    public Guid TargetOptionId { get; set; }
    public Option TargetOption { get; set; } = null!;

    public OptionRuleType RuleType { get; set; }
    public required string Message { get; set; }
    public bool IsActive { get; set; } = true;
}

/// <summary>
/// Local read-model cache of Catalog variant pricing owned exclusively by Configurator Service.
/// Synchronized via HTTP lookup on cache miss AND asynchronously via CarPriceChangedV1 events.
/// </summary>
public sealed class VariantPriceSnapshot
{
    public Guid CarVariantId { get; set; }
    public Guid CarModelId { get; set; }
    public required string BrandName { get; set; }
    public required string ModelName { get; set; }
    public required string ModelSlug { get; set; }
    public required string VariantName { get; set; }
    public required string VariantSlug { get; set; }
    public decimal BasePrice { get; set; }
    public decimal DepositAmount { get; set; }
    public string? ThumbnailUrl { get; set; }
    public DateTime SyncedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? LastPriceChangedAtUtc { get; set; }
}

public sealed class SavedConfiguration : SoftDeletableConfiguratorEntity
{
    public required string ShareCode { get; set; }
    public Guid? UserId { get; set; }
    public Guid CarVariantId { get; set; }
    public Guid? Car3DAssetId { get; set; }

    public required string BrandNameSnapshot { get; set; }
    public required string ModelNameSnapshot { get; set; }
    public required string ModelSlugSnapshot { get; set; }
    public required string VariantNameSnapshot { get; set; }
    public required string Name { get; set; }

    public decimal BasePriceSnapshot { get; set; }
    public decimal OptionsTotalSnapshot { get; set; }
    public decimal PackageSavingsSnapshot { get; set; }
    public decimal GrandTotalSnapshot { get; set; }
    public decimal DepositAmountSnapshot { get; set; }

    public string? ThumbnailUrl { get; set; }
    public bool IsPublic { get; set; } = true;
    public byte[] RowVersion { get; set; } = [];

    public ICollection<SavedConfigurationItem> Items { get; set; } = [];
}

public sealed class SavedConfigurationItem : ConfiguratorEntity
{
    public Guid ConfigurationId { get; set; }
    public SavedConfiguration Configuration { get; set; } = null!;

    public Guid OptionId { get; set; }
    public Option Option { get; set; } = null!;

    public required string OptionCodeSnapshot { get; set; }
    public required string OptionNameSnapshot { get; set; }
    public required string OptionGroupCodeSnapshot { get; set; }
    public string SubCategorySnapshot { get; set; } = "Option";
    public decimal RetailPriceDeltaAtSave { get; set; }
    public decimal PriceDeltaAtSave { get; set; }
    public bool IsIncludedFree { get; set; }
    public Guid? IncludedByPackageOptionId { get; set; }
}
