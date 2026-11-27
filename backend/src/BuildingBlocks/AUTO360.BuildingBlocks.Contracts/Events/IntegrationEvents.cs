namespace AUTO360.BuildingBlocks.Contracts.Events;

public interface IIntegrationEvent
{
    Guid MessageId { get; }
    string EventType { get; }
    string Version { get; }
    string CorrelationId { get; }
    DateTime OccurredAtUtc { get; }
    string Producer { get; }
}

public abstract record IntegrationEventBase(
    string EventType,
    string Producer,
    string CorrelationId,
    string Version = "v1") : IIntegrationEvent
{
    public Guid MessageId { get; init; } = Guid.CreateVersion7();
    public DateTime OccurredAtUtc { get; init; } = DateTime.UtcNow;
}

public static class EventRoutingKeys
{
    public const string UserRegisteredV1 = "identity.user-registered.v1";
    public const string UserPermissionsChangedV1 = "identity.user-permissions-changed.v1";

    public const string CarModelCreatedV1 = "catalog.car-model-created.v1";
    public const string CarModelUpdatedV1 = "catalog.car-model-updated.v1";
    public const string CarPriceChangedV1 = "catalog.car-price-changed.v1";

    public const string ConfigurationSavedV1 = "configurator.configuration-saved.v1";

    public const string QuotationCreatedV1 = "sales.quotation-created.v1";
    public const string OrderCreatedV1 = "sales.order-created.v1";
    public const string VehicleReservationRequestedV1 = "sales.vehicle-reservation-requested.v1";
    public const string PaymentRequestedV1 = "sales.payment-requested.v1";
    public const string OrderConfirmedV1 = "sales.order-confirmed.v1";
    public const string OrderCancelledV1 = "sales.order-cancelled.v1";

    public const string VehicleReservedV1 = "inventory.vehicle-reserved.v1";
    public const string VehicleReservationFailedV1 = "inventory.vehicle-reservation-failed.v1";
    public const string VehicleReservationExpiredV1 = "inventory.vehicle-reservation-expired.v1";
    public const string VehicleReleasedV1 = "inventory.vehicle-released.v1";

    public const string PaymentSucceededV1 = "payment.payment-succeeded.v1";
    public const string PaymentFailedV1 = "payment.payment-failed.v1";
    public const string PaymentRefundedV1 = "payment.payment-refunded.v1";

    public const string AppointmentBookedV1 = "appointment.booked.v1";
    public const string AppointmentConfirmedV1 = "appointment.confirmed.v1";
    public const string AppointmentCancelledV1 = "appointment.cancelled.v1";
}

// =========================================================================
// Identity Integration Events (v1)
// =========================================================================
public sealed record UserRegisteredV1(
    Guid UserId,
    string Email,
    string FullName,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.UserRegisteredV1, "AUTO360.Identity.API", CorrelationId);

public sealed record UserPermissionsChangedV1(
    Guid? UserId,
    Guid? RoleId,
    string RoleName,
    string[] EffectivePermissions,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.UserPermissionsChangedV1, "AUTO360.Identity.API", CorrelationId);

// =========================================================================
// Catalog Integration Events (v1)
// =========================================================================
public sealed record CarModelCreatedV1(
    Guid CarModelId,
    Guid BrandId,
    string BrandName,
    string ModelName,
    string Slug,
    Guid DefaultVariantId,
    string DefaultVariantName,
    decimal BasePrice,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.CarModelCreatedV1, "AUTO360.Catalog.API", CorrelationId);

public sealed record CarModelUpdatedV1(
    Guid CarModelId,
    string ModelName,
    string Slug,
    string Status,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.CarModelUpdatedV1, "AUTO360.Catalog.API", CorrelationId);

public sealed record CarPriceChangedV1(
    Guid CarVariantId,
    Guid CarModelId,
    string VariantSlug,
    decimal OldBasePrice,
    decimal NewBasePrice,
    decimal NewDepositAmount,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.CarPriceChangedV1, "AUTO360.Catalog.API", CorrelationId);

// =========================================================================
// Configurator, Inventory, Sales, Payment & Appointment Contracts (v1)
// =========================================================================
public sealed record ConfigurationSavedV1(
    Guid ConfigurationId,
    string ShareCode,
    Guid? UserId,
    Guid CarVariantId,
    decimal GrandTotal,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.ConfigurationSavedV1, "AUTO360.Configurator.API", CorrelationId);

public sealed record OrderCreatedV1(
    Guid OrderId,
    string OrderCode,
    Guid CustomerId,
    Guid ShowroomId,
    Guid CarVariantId,
    decimal GrandTotal,
    decimal RequiredDeposit,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.OrderCreatedV1, "AUTO360.Sales.API", CorrelationId);

public sealed record VehicleReservationRequestedV1(
    Guid OrderId,
    Guid CustomerId,
    Guid ShowroomId,
    Guid CarVariantId,
    Guid? PreferredInventoryVehicleId,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.VehicleReservationRequestedV1, "AUTO360.Sales.API", CorrelationId);

public sealed record VehicleReservedV1(
    Guid OrderId,
    Guid ReservationId,
    Guid InventoryVehicleId,
    string Vin,
    DateTime ExpiresAtUtc,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.VehicleReservedV1, "AUTO360.Inventory.API", CorrelationId);

public sealed record VehicleReservationFailedV1(
    Guid OrderId,
    string ReasonCode,
    string Message,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.VehicleReservationFailedV1, "AUTO360.Inventory.API", CorrelationId);

public sealed record VehicleReleasedV1(
    Guid OrderId,
    Guid InventoryVehicleId,
    string Reason,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.VehicleReleasedV1, "AUTO360.Inventory.API", CorrelationId);

public sealed record PaymentRequestedV1(
    Guid OrderId,
    string OrderCode,
    Guid CustomerId,
    decimal Amount,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.PaymentRequestedV1, "AUTO360.Sales.API", CorrelationId);

public sealed record PaymentSucceededV1(
    Guid PaymentId,
    Guid OrderId,
    decimal Amount,
    bool IsSandbox,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.PaymentSucceededV1, "AUTO360.Payment.API", CorrelationId);

public sealed record PaymentFailedV1(
    Guid PaymentId,
    Guid OrderId,
    string Reason,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.PaymentFailedV1, "AUTO360.Payment.API", CorrelationId);

public sealed record OrderConfirmedV1(
    Guid OrderId,
    string OrderCode,
    Guid CustomerId,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.OrderConfirmedV1, "AUTO360.Sales.API", CorrelationId);

public sealed record OrderCancelledV1(
    Guid OrderId,
    string OrderCode,
    Guid CustomerId,
    string Reason,
    string CorrelationId)
    : IntegrationEventBase(EventRoutingKeys.OrderCancelledV1, "AUTO360.Sales.API", CorrelationId);
