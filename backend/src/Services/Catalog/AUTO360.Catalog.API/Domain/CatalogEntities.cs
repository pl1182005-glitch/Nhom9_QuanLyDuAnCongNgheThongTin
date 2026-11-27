namespace AUTO360.Catalog.API.Domain;

public enum PublishStatus { Draft = 0, Published = 1, Scheduled = 2, Archived = 3 }
public enum CarImageType { Hero = 0, Exterior = 1, Interior = 2, Gallery = 3, Thumbnail = 4, Fallback2D = 5 }
public enum CompressionType { None = 0, Draco = 1, Meshopt = 2 }
public enum SemanticMaterialRole { BodyPaint = 0, BrakeCaliper = 1, WheelRim = 2, SeatLeather = 3, InteriorTrim = 4, Headlight = 5, Taillight = 6, Glass = 7 }
public enum MeshActionType { ToggleVisibility = 0, SwapGroup = 1 }
public enum PaintFinishType { Solid = 0, Glossy = 1, Metallic = 2, Matte = 3, Pearl = 4 }

public sealed class Brand
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public required string Name { get; set; }
    public required string Slug { get; set; }
    public required string Country { get; set; }
    public string? Description { get; set; }
    public string? LogoUrl { get; set; }
    public string? BannerUrl { get; set; }
    public bool IsActive { get; set; } = true;
    public int DisplayOrder { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
    public bool IsDeleted { get; set; }
    public DateTime? DeletedAt { get; set; }
    public ICollection<CarModel> CarModels { get; set; } = [];
}

public sealed class Segment
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public required string Name { get; set; }
    public required string Slug { get; set; }
    public string? Description { get; set; }
    public int DisplayOrder { get; set; }
}

public sealed class BodyType
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public required string Name { get; set; }
    public required string Slug { get; set; }
    public string? IconName { get; set; }
    public int DisplayOrder { get; set; }
}

public sealed class FuelType
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public required string Name { get; set; }
    public required string Slug { get; set; }
    public required string BadgeLabel { get; set; }
    public int DisplayOrder { get; set; }
}

public sealed class CarModel
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid BrandId { get; set; }
    public Brand Brand { get; set; } = null!;
    public Guid SegmentId { get; set; }
    public Segment Segment { get; set; } = null!;
    public Guid BodyTypeId { get; set; }
    public BodyType BodyType { get; set; } = null!;
    public required string Name { get; set; }
    public required string Slug { get; set; }
    public string? Tagline { get; set; }
    public string? Description { get; set; }
    public int LaunchYear { get; set; }
    public PublishStatus Status { get; set; } = PublishStatus.Published;
    public bool IsFeatured { get; set; }
    public bool IsNewRelease { get; set; }
    public int ViewCount { get; set; }
    public bool IsIllustrativeData { get; set; } = true;
    public string? SeoTitle { get; set; }
    public string? SeoDescription { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
    public bool IsDeleted { get; set; }
    public DateTime? DeletedAt { get; set; }
    public ICollection<CarVariant> Variants { get; set; } = [];
    public ICollection<CarImage> Images { get; set; } = [];
    public ICollection<CarVideo> Videos { get; set; } = [];
}

public sealed class CarVariant
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid CarModelId { get; set; }
    public CarModel CarModel { get; set; } = null!;
    public Guid FuelTypeId { get; set; }
    public FuelType FuelType { get; set; } = null!;
    public required string Name { get; set; }
    public required string Slug { get; set; }
    public required string TrimCode { get; set; }
    public int ModelYear { get; set; }
    public decimal BasePrice { get; set; }
    public decimal DepositAmount { get; set; }
    public byte Seats { get; set; } = 5;
    public byte Doors { get; set; } = 4;
    public int Horsepower { get; set; }
    public int TorqueNm { get; set; }
    public decimal? AccelerationZeroToHundred { get; set; }
    public int? TopSpeedKmh { get; set; }
    public required string Drivetrain { get; set; }
    public required string Transmission { get; set; }
    public PublishStatus Status { get; set; } = PublishStatus.Published;
    public bool IsDefaultVariant { get; set; }
    public byte[] RowVersion { get; set; } = [];
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }
    public bool IsDeleted { get; set; }
    public DateTime? DeletedAt { get; set; }
    public ICollection<CarSpecification> Specifications { get; set; } = [];
    public ICollection<Car3DAsset> Assets3D { get; set; } = [];
}

public sealed class CarSpecification
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid CarVariantId { get; set; }
    public CarVariant CarVariant { get; set; } = null!;
    public required string Category { get; set; }
    public required string SpecKey { get; set; }
    public required string SpecLabel { get; set; }
    public required string SpecValue { get; set; }
    public string? Unit { get; set; }
    public int DisplayOrder { get; set; }
}

public sealed class CarImage
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid CarModelId { get; set; }
    public CarModel CarModel { get; set; } = null!;
    public Guid? CarVariantId { get; set; }
    public required string Url { get; set; }
    public string? AltText { get; set; }
    public CarImageType ImageType { get; set; } = CarImageType.Hero;
    public int DisplayOrder { get; set; }
    public bool IsPrimary { get; set; }
}

public sealed class CarVideo
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid CarModelId { get; set; }
    public CarModel CarModel { get; set; } = null!;
    public Guid? CarVariantId { get; set; }
    public required string Title { get; set; }
    public required string VideoUrl { get; set; }
    public string? ThumbnailUrl { get; set; }
    public int? DurationSeconds { get; set; }
    public int DisplayOrder { get; set; }
}

public sealed class Car3DAsset
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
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
    public bool IsPlaceholder { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool IsDeleted { get; set; }
    public ICollection<MaterialMapping> MaterialMappings { get; set; } = [];
    public ICollection<MeshMapping> MeshMappings { get; set; } = [];
    public ICollection<CameraPreset> CameraPresets { get; set; } = [];
}

public sealed class MaterialMapping
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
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

public sealed class MeshMapping
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
    public Guid Car3DAssetId { get; set; }
    public Car3DAsset Car3DAsset { get; set; } = null!;
    public required string OptionCode { get; set; }
    public required string TargetMeshPattern { get; set; }
    public MeshActionType ActionType { get; set; } = MeshActionType.ToggleVisibility;
    public string? GroupKey { get; set; }
    public bool DefaultVisible { get; set; } = true;
}

public sealed class CameraPreset
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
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

public sealed class EnvironmentPreset
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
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

public sealed class CatalogIntegrationAudit
{
    public long Id { get; set; }
    public Guid MessageId { get; set; }
    public required string EventType { get; set; }
    public required string CorrelationId { get; set; }
    public required string Summary { get; set; }
    public DateTime ReceivedAtUtc { get; set; } = DateTime.UtcNow;
}
