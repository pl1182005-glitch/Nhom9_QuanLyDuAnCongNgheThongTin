using AUTO360.Domain.Common;
using AUTO360.Domain.Enums;

namespace AUTO360.Domain.Entities;

public sealed class Showroom : SoftDeletableEntity
{
    public required string Code { get; set; }
    public required string Name { get; set; }
    public required string Address { get; set; }
    public required string City { get; set; }
    public required string Phone { get; set; }
    public required string Email { get; set; }
    public required string OpeningHours { get; set; }
    public decimal? Latitude { get; set; }
    public decimal? Longitude { get; set; }
    public string? ImageUrl { get; set; }
    public bool IsActive { get; set; } = true;

    public ICollection<StaffShowroom> StaffShowrooms { get; set; } = [];
    public ICollection<InventoryVehicle> InventoryVehicles { get; set; } = [];
    public ICollection<AppointmentSlot> AppointmentSlots { get; set; } = [];
}

public sealed class StaffShowroom
{
    public Guid UserId { get; set; }
    public Guid ShowroomId { get; set; }
    public Showroom Showroom { get; set; } = null!;
    public bool IsPrimary { get; set; }
    public DateTime AssignedAt { get; set; } = DateTime.UtcNow;
}

public sealed class InventoryVehicle : SoftDeletableEntity, IHasRowVersion
{
    public required string Vin { get; set; }
    public string? LicensePlate { get; set; }

    public Guid CarVariantId { get; set; }
    public CarVariant CarVariant { get; set; } = null!;

    public Guid ShowroomId { get; set; }
    public Showroom Showroom { get; set; } = null!;

    public Guid? ExteriorColorOptionId { get; set; }
    public Guid? InteriorColorOptionId { get; set; }
    public required string ExteriorColorName { get; set; }
    public decimal SellingPrice { get; set; }
    public DateTime StockInDate { get; set; } = DateTime.UtcNow;
    public InventoryStatus Status { get; set; } = InventoryStatus.Available;
    public string? Notes { get; set; }
    public byte[] RowVersion { get; set; } = [];

    public ICollection<InventoryTransaction> Transactions { get; set; } = [];
    public ICollection<VehicleReservation> Reservations { get; set; } = [];
}

public sealed class InventoryTransaction
{
    public long Id { get; set; }
    public Guid InventoryVehicleId { get; set; }
    public InventoryVehicle InventoryVehicle { get; set; } = null!;

    public InventoryTransactionType TransactionType { get; set; }
    public Guid? FromShowroomId { get; set; }
    public Guid? ToShowroomId { get; set; }
    public Guid? ReferenceOrderId { get; set; }
    public string? Note { get; set; }
    public Guid PerformedBy { get; set; }
    public DateTime PerformedAt { get; set; } = DateTime.UtcNow;
}

public sealed class VehicleReservation : BaseEntity, IHasRowVersion
{
    public Guid InventoryVehicleId { get; set; }
    public InventoryVehicle InventoryVehicle { get; set; } = null!;

    public Guid? OrderId { get; set; }
    public Guid CustomerId { get; set; }
    public Guid ReservedBy { get; set; }
    public DateTime ReservedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAtUtc { get; set; }
    public ReservationStatus Status { get; set; } = ReservationStatus.Active;
    public byte[] RowVersion { get; set; } = [];
}

public sealed class AppointmentSlot : BaseEntity, IHasRowVersion
{
    public Guid ShowroomId { get; set; }
    public Showroom Showroom { get; set; } = null!;

    public DateOnly SlotDate { get; set; }
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
    public int MaxCapacity { get; set; } = 3;
    public int CurrentBookedCount { get; set; }
    public bool IsBlocked { get; set; }
    public byte[] RowVersion { get; set; } = [];

    public ICollection<Appointment> Appointments { get; set; } = [];
}

public sealed class Appointment : AuditableEntity, IHasRowVersion
{
    public required string AppointmentCode { get; set; }
    public Guid? CustomerId { get; set; }

    public Guid ShowroomId { get; set; }
    public Showroom Showroom { get; set; } = null!;

    public Guid AppointmentSlotId { get; set; }
    public AppointmentSlot AppointmentSlot { get; set; } = null!;

    public Guid CarModelId { get; set; }
    public CarModel CarModel { get; set; } = null!;

    public Guid? CarVariantId { get; set; }
    public CarVariant? CarVariant { get; set; }

    public Guid? AssignedSalesId { get; set; }
    public AppointmentType AppointmentType { get; set; } = AppointmentType.TestDrive;
    public required string CustomerName { get; set; }
    public required string CustomerPhone { get; set; }
    public required string CustomerEmail { get; set; }
    public string? Notes { get; set; }
    public AppointmentStatus Status { get; set; } = AppointmentStatus.Pending;
    public string? CancelReason { get; set; }
    public byte[] RowVersion { get; set; } = [];
}
