using AUTO360.Domain.Common;
using AUTO360.Domain.Enums;

namespace AUTO360.Domain.Entities;

public sealed class Quotation : AuditableEntity, IHasRowVersion
{
    public required string QuoteCode { get; set; }
    public Guid CustomerId { get; set; }

    public Guid ShowroomId { get; set; }
    public Showroom Showroom { get; set; } = null!;

    public Guid CarVariantId { get; set; }
    public CarVariant CarVariant { get; set; } = null!;

    public Guid? ConfigurationId { get; set; }
    public Configuration? Configuration { get; set; }

    public Guid? AssignedSalesId { get; set; }
    public QuotationStatus Status { get; set; } = QuotationStatus.Submitted;
    public decimal BasePriceSnapshot { get; set; }
    public decimal OptionsTotalSnapshot { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal TaxAndFeesEstimate { get; set; }
    public decimal GrandTotalSnapshot { get; set; }
    public required string ConfigurationJsonSnapshot { get; set; }
    public string? CustomerNote { get; set; }
    public string? StaffNote { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public byte[] RowVersion { get; set; } = [];

    public ICollection<QuotationItem> Items { get; set; } = [];
}

public sealed class QuotationItem : BaseEntity
{
    public Guid QuotationId { get; set; }
    public Quotation Quotation { get; set; } = null!;

    public Guid? OptionId { get; set; }
    public required string OptionCodeSnapshot { get; set; }
    public required string OptionNameSnapshot { get; set; }
    public required string OptionGroupNameSnapshot { get; set; }
    public decimal UnitPriceSnapshot { get; set; }
    public bool IsIncludedInPackage { get; set; }
}

public sealed class Order : AuditableEntity, IHasRowVersion
{
    public required string OrderCode { get; set; }
    public Guid? QuotationId { get; set; }
    public Quotation? Quotation { get; set; }

    public Guid CustomerId { get; set; }

    public Guid ShowroomId { get; set; }
    public Showroom Showroom { get; set; } = null!;

    public Guid CarVariantId { get; set; }
    public CarVariant CarVariant { get; set; } = null!;

    public Guid? InventoryVehicleId { get; set; }
    public InventoryVehicle? InventoryVehicle { get; set; }

    public Guid? AssignedSalesId { get; set; }
    public OrderStatus Status { get; set; } = OrderStatus.PendingDeposit;
    public decimal BasePriceSnapshot { get; set; }
    public decimal OptionsTotalSnapshot { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal GrandTotalSnapshot { get; set; }
    public decimal RequiredDepositAmount { get; set; }
    public decimal PaidDepositAmount { get; set; }
    public required string ConfigurationJsonSnapshot { get; set; }
    public required string CustomerFullNameSnapshot { get; set; }
    public required string CustomerPhoneSnapshot { get; set; }
    public required string CustomerEmailSnapshot { get; set; }
    public string? InternalNote { get; set; }
    public byte[] RowVersion { get; set; } = [];

    public ICollection<OrderItem> Items { get; set; } = [];
    public ICollection<OrderStatusHistory> StatusHistory { get; set; } = [];
    public ICollection<Payment> Payments { get; set; } = [];
}

public sealed class OrderItem : BaseEntity
{
    public Guid OrderId { get; set; }
    public Order Order { get; set; } = null!;

    public Guid? OptionId { get; set; }
    public required string OptionCodeSnapshot { get; set; }
    public required string OptionNameSnapshot { get; set; }
    public required string OptionGroupNameSnapshot { get; set; }
    public decimal UnitPriceSnapshot { get; set; }
    public bool IsIncludedInPackage { get; set; }
}

public sealed class OrderStatusHistory
{
    public long Id { get; set; }
    public Guid OrderId { get; set; }
    public Order Order { get; set; } = null!;

    public OrderStatus FromStatus { get; set; }
    public OrderStatus ToStatus { get; set; }
    public Guid ChangedBy { get; set; }
    public string? Reason { get; set; }
    public DateTime ChangedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class Payment : AuditableEntity, IHasRowVersion
{
    public required string PaymentCode { get; set; }
    public Guid OrderId { get; set; }
    public Order Order { get; set; } = null!;

    public Guid CustomerId { get; set; }
    public required string IdempotencyKey { get; set; }
    public PaymentType PaymentType { get; set; } = PaymentType.Deposit;
    public required string Provider { get; set; }
    public decimal Amount { get; set; }
    public PaymentStatus Status { get; set; } = PaymentStatus.Pending;
    public bool IsSandbox { get; set; } = true;
    public string? ExternalTransactionRef { get; set; }
    public DateTime? PaidAtUtc { get; set; }
    public Guid? ConfirmedBy { get; set; }
    public DateTime? ConfirmedAtUtc { get; set; }
    public string? MetadataJson { get; set; }
    public byte[] RowVersion { get; set; } = [];

    public ICollection<Refund> Refunds { get; set; } = [];
}

public sealed class Refund : AuditableEntity
{
    public required string RefundCode { get; set; }
    public Guid PaymentId { get; set; }
    public Payment Payment { get; set; } = null!;

    public Guid OrderId { get; set; }
    public Order Order { get; set; } = null!;

    public decimal Amount { get; set; }
    public required string Reason { get; set; }
    public RefundStatus Status { get; set; } = RefundStatus.Requested;
    public Guid RequestedBy { get; set; }
    public Guid? ApprovedBy { get; set; }
    public DateTime? ProcessedAtUtc { get; set; }
}
