using AUTO360.Domain.Enums;

namespace AUTO360.Domain.Rules;

public static class OrderStateMachine
{
    private static readonly IReadOnlyDictionary<OrderStatus, OrderStatus[]> AllowedTransitions =
        new Dictionary<OrderStatus, OrderStatus[]>
        {
            [OrderStatus.PendingDeposit] = [OrderStatus.DepositPaid, OrderStatus.Cancelled],
            [OrderStatus.DepositPaid] = [OrderStatus.Processing, OrderStatus.Cancelled, OrderStatus.Refunded],
            [OrderStatus.Processing] = [OrderStatus.Preparing, OrderStatus.Cancelled, OrderStatus.Refunded],
            [OrderStatus.Preparing] = [OrderStatus.ReadyForDelivery, OrderStatus.Refunded],
            [OrderStatus.ReadyForDelivery] = [OrderStatus.Delivered, OrderStatus.Refunded],
            [OrderStatus.Delivered] = [],
            [OrderStatus.Cancelled] = [OrderStatus.Refunded],
            [OrderStatus.Refunded] = []
        };

    public static bool CanTransition(OrderStatus from, OrderStatus to) =>
        AllowedTransitions.TryGetValue(from, out var allowed) && allowed.Contains(to);
}
