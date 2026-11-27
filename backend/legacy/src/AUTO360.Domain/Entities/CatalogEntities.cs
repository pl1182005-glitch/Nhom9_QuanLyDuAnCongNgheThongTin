using AUTO360.Domain.Common;
using AUTO360.Domain.Enums;

namespace AUTO360.Domain.Entities;

public sealed class Brand : SoftDeletableEntity
{
    public required string Name { get; set; }
    public required string Slug { get; set; }
    public required string Country { get; set; }
    public string? Description { get; set; }
    public string? LogoUrl { get; set; }
    public string? BannerUrl { get; set; }
    public bool IsActive { get; set; } = true;
    public int DisplayOrder { get; set; }

    public ICollection<CarModel> CarModels { get; set; } = [];
}

public sealed class Segment : BaseEntity
{
    public required string Name { get; set; }
    public required string Slug { get; set; }
    public string? Description { get; set; }
    public int DisplayOrder { get; set; }

    public ICollection<CarModel> CarModels { get; set; } = [];
}

public sealed class BodyType : BaseEntity
{
    public required string Name { get; set; }
    public required string Slug { get; set; }
    public string? IconName { get; set; }
    public int DisplayOrder { get; set; }

    public ICollection<CarModel> CarModels { get; set; } = [];
}

public sealed class FuelType : BaseEntity
{
    public required string Name { get; set; }
    public required string Slug { get; set; }
    public required string BadgeLabel { get; set; }
    public int DisplayOrder { get; set; }

    public ICollection<CarVariant> CarVariants { get; set; } = [];
}

public sealed class CarModel : SoftDeletableEntity
{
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
    public PublishStatus Status { get; set; } = PublishStatus.Draft;
    public bool IsFeatured { get; set; }
    public bool IsNewRelease { get; set; }
    public int ViewCount { get; set; }
    public bool IsIllustrativeData { get; set; } = true;
    public string? SeoTitle { get; set; }
    public string? SeoDescription { get; set; }
    public string? SeoImageUrl { get; set; }

    public ICollection<CarVariant> Variants { get; set; } = [];
    public ICollection<CarImage> Images { get; set; } = [];
    public ICollection<CarVideo> Videos { get; set; } = [];
}

public sealed class CarVariant : SoftDeletableEntity, IHasRowVersion
{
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

    public ICollection<CarSpecification> Specifications { get; set; } = [];
    public ICollection<CarImage> Images { get; set; } = [];
    public ICollection<Car3DAsset> Assets3D { get; set; } = [];
    public ICollection<VariantOption> VariantOptions { get; set; } = [];
}

public sealed class CarSpecification : BaseEntity
{
    public Guid CarVariantId { get; set; }
    public CarVariant CarVariant { get; set; } = null!;

    public required string Category { get; set; }
    public required string SpecKey { get; set; }
    public required string SpecLabel { get; set; }
    public required string SpecValue { get; set; }
    public string? Unit { get; set; }
    public int DisplayOrder { get; set; }
}

public sealed class CarImage : BaseEntity
{
    public Guid CarModelId { get; set; }
    public CarModel CarModel { get; set; } = null!;

    public Guid? CarVariantId { get; set; }
    public CarVariant? CarVariant { get; set; }

    public required string Url { get; set; }
    public string? AltText { get; set; }
    public CarImageType ImageType { get; set; } = CarImageType.Gallery;
    public int DisplayOrder { get; set; }
    public bool IsPrimary { get; set; }
}

public sealed class CarVideo : BaseEntity
{
    public Guid CarModelId { get; set; }
    public CarModel CarModel { get; set; } = null!;

    public Guid? CarVariantId { get; set; }
    public CarVariant? CarVariant { get; set; }

    public required string Title { get; set; }
    public required string VideoUrl { get; set; }
    public string? ThumbnailUrl { get; set; }
    public int? DurationSeconds { get; set; }
    public int DisplayOrder { get; set; }
}
