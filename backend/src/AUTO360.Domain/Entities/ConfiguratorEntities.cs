using AUTO360.Domain.Common;
using AUTO360.Domain.Enums;

namespace AUTO360.Domain.Entities;

public sealed class OptionGroup : BaseEntity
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

public sealed class Option : SoftDeletableEntity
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
    public bool IsActive { get; set; } = true;

    public ICollection<VariantOption> VariantOptions { get; set; } = [];
}

public sealed class VariantOption : BaseEntity
{
    public Guid CarVariantId { get; set; }
    public CarVariant CarVariant { get; set; } = null!;

    public Guid OptionId { get; set; }
    public Option Option { get; set; } = null!;

    public decimal? PriceDeltaOverride { get; set; }
    public bool IsDefault { get; set; }
    public bool IsRequired { get; set; }
    public bool IsAvailable { get; set; } = true;
    public int DisplayOrder { get; set; }
}

public sealed class OptionRule : BaseEntity
{
    public Guid? CarVariantId { get; set; }
    public CarVariant? CarVariant { get; set; }

    public Guid SourceOptionId { get; set; }
    public Option SourceOption { get; set; } = null!;

    public Guid TargetOptionId { get; set; }
    public Option TargetOption { get; set; } = null!;

    public OptionRuleType RuleType { get; set; }
    public required string Message { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class Configuration : SoftDeletableEntity, IHasRowVersion
{
    public required string ShareCode { get; set; }
    public Guid? UserId { get; set; }

    public Guid CarVariantId { get; set; }
    public CarVariant CarVariant { get; set; } = null!;

    public Guid? Car3DAssetId { get; set; }
    public Car3DAsset? Car3DAsset { get; set; }

    public required string Name { get; set; }
    public decimal BasePriceSnapshot { get; set; }
    public decimal OptionsTotalSnapshot { get; set; }
    public decimal GrandTotalSnapshot { get; set; }
    public string? ThumbnailUrl { get; set; }
    public bool IsPublic { get; set; } = true;
    public byte[] RowVersion { get; set; } = [];

    public ICollection<ConfigurationItem> Items { get; set; } = [];
}

public sealed class ConfigurationItem : BaseEntity
{
    public Guid ConfigurationId { get; set; }
    public Configuration Configuration { get; set; } = null!;

    public Guid OptionId { get; set; }
    public Option Option { get; set; } = null!;

    public decimal PriceDeltaAtSave { get; set; }
    public Guid? IncludedByPackageOptionId { get; set; }
}
