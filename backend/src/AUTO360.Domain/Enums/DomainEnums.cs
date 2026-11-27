namespace AUTO360.Domain.Enums;

public enum PublishStatus
{
    Draft = 0,
    Published = 1,
    Scheduled = 2,
    Archived = 3
}

public enum CarImageType
{
    Hero = 0,
    Exterior = 1,
    Interior = 2,
    Gallery = 3,
    Thumbnail = 4,
    Fallback2D = 5
}

public enum CompressionType
{
    None = 0,
    Draco = 1,
    Meshopt = 2
}

public enum SemanticMaterialRole
{
    BodyPaint = 0,
    BrakeCaliper = 1,
    WheelRim = 2,
    SeatLeather = 3,
    InteriorTrim = 4,
    Headlight = 5,
    Taillight = 6,
    Glass = 7
}

public enum MeshActionType
{
    ToggleVisibility = 0,
    SwapGroup = 1
}

public enum OptionSelectionMode
{
    Single = 0,
    Multiple = 1
}

public enum PaintFinishType
{
    Solid = 0,
    Glossy = 1,
    Metallic = 2,
    Matte = 3,
    Pearl = 4
}

public enum OptionRuleType
{
    Requires = 0,
    Conflicts = 1,
    Includes = 2
}

public enum InventoryStatus
{
    Available = 0,
    Reserved = 1,
    Sold = 2,
    InTransit = 3,
    Maintenance = 4
}

public enum InventoryTransactionType
{
    StockIn = 0,
    TransferOut = 1,
    TransferIn = 2,
    Reserve = 3,
    Release = 4,
    Sell = 5,
    MaintenanceStart = 6,
    MaintenanceEnd = 7
}

public enum ReservationStatus
{
    Active = 0,
    Converted = 1,
    Expired = 2,
    Released = 3
}

public enum QuotationStatus
{
    Draft = 0,
    Submitted = 1,
    Confirmed = 2,
    ConvertedToOrder = 3,
    Expired = 4,
    Cancelled = 5
}

public enum OrderStatus
{
    PendingDeposit = 0,
    DepositPaid = 1,
    Processing = 2,
    Preparing = 3,
    ReadyForDelivery = 4,
    Delivered = 5,
    Cancelled = 6,
    Refunded = 7
}

public enum PaymentType
{
    Deposit = 0,
    Installment = 1,
    FinalPayment = 2
}

public enum PaymentStatus
{
    Pending = 0,
    Succeeded = 1,
    Failed = 2,
    Cancelled = 3,
    Refunded = 4
}

public enum RefundStatus
{
    Requested = 0,
    Approved = 1,
    Processed = 2,
    Rejected = 3
}

public enum AppointmentType
{
    TestDrive = 0,
    Consultation = 1
}

public enum AppointmentStatus
{
    Pending = 0,
    Confirmed = 1,
    Completed = 2,
    Cancelled = 3,
    NoShow = 4
}

public enum LeadTemperature
{
    Cold = 0,
    Warm = 1,
    Hot = 2
}

public enum DiscountType
{
    FixedAmount = 0,
    Percentage = 1,
    GiftPackage = 2
}
