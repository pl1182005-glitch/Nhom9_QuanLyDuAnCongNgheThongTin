using AUTO360.Domain.Common;
using AUTO360.Domain.Enums;

namespace AUTO360.Domain.Entities;

public sealed class Car3DAsset : SoftDeletableEntity
{
    public Guid CarVariantId { get; set; }
    public CarVariant CarVariant { get; set; } = null!;

    public int Version { get; set; } = 1;
    public required string AssetName { get; set; }
    public required string GlbPath { get; set; }
    public long FileSizeBytes { get; set; }
    public required string Sha256Checksum { get; set; }
    public CompressionType CompressionType { get; set; } = CompressionType.None;
    public required string FallbackImageUrl { get; set; }
    public decimal ScaleFactor { get; set; } = 1.0m;
    public decimal OffsetX { get; set; }
    public decimal OffsetY { get; set; }
    public decimal OffsetZ { get; set; }
    public decimal RotationY { get; set; }
    public bool SupportsDoorAnimation { get; set; }
    public bool SupportsHoodAnimation { get; set; }
    public bool SupportsTrunkAnimation { get; set; }
    public string? AnimationConfigJson { get; set; }
    public bool IsPlaceholder { get; set; }
    public bool IsActive { get; set; } = true;

    public ICollection<MaterialMapping> MaterialMappings { get; set; } = [];
    public ICollection<MeshMapping> MeshMappings { get; set; } = [];
    public ICollection<CameraPreset> CameraPresets { get; set; } = [];
}

public sealed class MaterialMapping : BaseEntity
{
    public Guid Car3DAssetId { get; set; }
    public Car3DAsset Car3DAsset { get; set; } = null!;

    public SemanticMaterialRole SemanticRole { get; set; }
    public required string TargetMaterialPattern { get; set; }
    public bool UseRegex { get; set; }
    public string? DefaultHexColor { get; set; }
    public PaintFinishType? DefaultFinishType { get; set; }
    public decimal? DefaultRoughness { get; set; }
    public decimal? DefaultMetalness { get; set; }
    public decimal? DefaultClearcoat { get; set; }
}

public sealed class MeshMapping : BaseEntity
{
    public Guid Car3DAssetId { get; set; }
    public Car3DAsset Car3DAsset { get; set; } = null!;

    public Guid? OptionId { get; set; }
    public Option? Option { get; set; }

    public required string OptionCode { get; set; }
    public required string TargetMeshPattern { get; set; }
    public MeshActionType ActionType { get; set; } = MeshActionType.ToggleVisibility;
    public string? GroupKey { get; set; }
    public bool DefaultVisible { get; set; } = true;
}

public sealed class CameraPreset : BaseEntity
{
    public Guid Car3DAssetId { get; set; }
    public Car3DAsset Car3DAsset { get; set; } = null!;

    public required string PresetCode { get; set; }
    public required string Label { get; set; }
    public decimal PosX { get; set; }
    public decimal PosY { get; set; }
    public decimal PosZ { get; set; }
    public decimal TargetX { get; set; }
    public decimal TargetY { get; set; }
    public decimal TargetZ { get; set; }
    public decimal Fov { get; set; } = 38.0m;
    public string? LinkedOptionGroupCode { get; set; }
    public int DisplayOrder { get; set; }
}

public sealed class EnvironmentPreset : BaseEntity
{
    public required string Code { get; set; }
    public required string Name { get; set; }
    public string? HdriPath { get; set; }
    public required string BackgroundColorHex { get; set; }
    public required string FloorColorHex { get; set; }
    public decimal FloorRoughness { get; set; } = 0.35m;
    public decimal AmbientIntensity { get; set; } = 0.45m;
    public decimal KeyLightIntensity { get; set; } = 1.8m;
    public bool IsNightMode { get; set; }
    public bool IsDefault { get; set; }
    public bool IsActive { get; set; } = true;
}
