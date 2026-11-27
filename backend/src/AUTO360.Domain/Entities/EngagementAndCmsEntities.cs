using AUTO360.Domain.Common;
using AUTO360.Domain.Enums;

namespace AUTO360.Domain.Entities;

public sealed class Favorite
{
    public Guid UserId { get; set; }
    public Guid CarModelId { get; set; }
    public CarModel CarModel { get; set; } = null!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public sealed class CustomerNote : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid AuthorId { get; set; }
    public Guid? ShowroomId { get; set; }
    public Showroom? Showroom { get; set; }
    public required string NoteType { get; set; }
    public required string Content { get; set; }
    public DateTime? NextFollowUpUtc { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public sealed class Review : AuditableEntity
{
    public Guid UserId { get; set; }
    public Guid CarModelId { get; set; }
    public CarModel CarModel { get; set; } = null!;
    public byte Rating { get; set; }
    public required string Title { get; set; }
    public required string Comment { get; set; }
    public bool IsApproved { get; set; }
}

public sealed class Notification : BaseEntity
{
    public Guid UserId { get; set; }
    public required string Type { get; set; }
    public required string Title { get; set; }
    public required string Message { get; set; }
    public string? ActionUrl { get; set; }
    public bool IsRead { get; set; }
    public DateTime? ReadAtUtc { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public sealed class Banner : SoftDeletableEntity
{
    public required string Placement { get; set; }
    public required string Title { get; set; }
    public string? Subtitle { get; set; }
    public string? CtaText { get; set; }
    public string? CtaUrl { get; set; }
    public required string MediaUrl { get; set; }
    public string? MobileMediaUrl { get; set; }
    public PublishStatus Status { get; set; } = PublishStatus.Draft;
    public DateTime? PublishAtUtc { get; set; }
    public DateTime? UnpublishAtUtc { get; set; }
    public int DisplayOrder { get; set; }
}

public sealed class Article : SoftDeletableEntity
{
    public required string Title { get; set; }
    public required string Slug { get; set; }
    public required string Category { get; set; }
    public required string Summary { get; set; }
    public required string SanitizedHtmlContent { get; set; }
    public string? CoverImageUrl { get; set; }
    public Guid? AuthorId { get; set; }
    public PublishStatus Status { get; set; } = PublishStatus.Draft;
    public DateTime? PublishAtUtc { get; set; }
    public int ViewCount { get; set; }
    public string? SeoTitle { get; set; }
    public string? SeoDescription { get; set; }
}

public sealed class Page : SoftDeletableEntity
{
    public required string Title { get; set; }
    public required string Slug { get; set; }
    public required string PageType { get; set; }
    public required string SanitizedHtmlContent { get; set; }
    public string? StructuredDataJson { get; set; }
    public PublishStatus Status { get; set; } = PublishStatus.Draft;
    public DateTime? PublishAtUtc { get; set; }
    public string? SeoTitle { get; set; }
    public string? SeoDescription { get; set; }
}

public sealed class Promotion : SoftDeletableEntity
{
    public required string Code { get; set; }
    public required string Title { get; set; }
    public required string Description { get; set; }
    public DiscountType DiscountType { get; set; } = DiscountType.FixedAmount;
    public decimal DiscountValue { get; set; }
    public decimal? MinOrderAmount { get; set; }
    public Guid? ApplicableBrandId { get; set; }
    public Guid? ApplicableModelId { get; set; }
    public DateTime StartAtUtc { get; set; }
    public DateTime EndAtUtc { get; set; }
    public string? BannerImageUrl { get; set; }
    public PublishStatus Status { get; set; } = PublishStatus.Draft;
}

public sealed class MediaAsset : BaseEntity, ISoftDeletable
{
    public required string FileName { get; set; }
    public required string StoragePath { get; set; }
    public required string PublicUrl { get; set; }
    public required string MimeType { get; set; }
    public long FileSizeBytes { get; set; }
    public int? Width { get; set; }
    public int? Height { get; set; }
    public required string Sha256Checksum { get; set; }
    public string? AltText { get; set; }
    public string Folder { get; set; } = "general";
    public Guid? UploadedBy { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool IsDeleted { get; set; }
    public DateTime? DeletedAt { get; set; }
    public Guid? DeletedBy { get; set; }
}

public sealed class NavigationItem : BaseEntity
{
    public required string MenuLocation { get; set; }
    public Guid? ParentId { get; set; }
    public NavigationItem? Parent { get; set; }
    public ICollection<NavigationItem> Children { get; set; } = [];
    public required string Label { get; set; }
    public required string Url { get; set; }
    public bool OpenInNewTab { get; set; }
    public int DisplayOrder { get; set; }
    public bool IsActive { get; set; } = true;
}
