using AUTO360.Domain.Enums;
using AUTO360.Domain.Rules;

namespace AUTO360.UnitTests;

public sealed class OrderStateMachineTests
{
    [Theory]
    [InlineData(OrderStatus.PendingDeposit, OrderStatus.DepositPaid, true)]
    [InlineData(OrderStatus.PendingDeposit, OrderStatus.Cancelled, true)]
    [InlineData(OrderStatus.PendingDeposit, OrderStatus.Delivered, false)]
    [InlineData(OrderStatus.DepositPaid, OrderStatus.Processing, true)]
    [InlineData(OrderStatus.Processing, OrderStatus.Preparing, true)]
    [InlineData(OrderStatus.Preparing, OrderStatus.ReadyForDelivery, true)]
    [InlineData(OrderStatus.ReadyForDelivery, OrderStatus.Delivered, true)]
    [InlineData(OrderStatus.Delivered, OrderStatus.Cancelled, false)]
    [InlineData(OrderStatus.Refunded, OrderStatus.Processing, false)]
    public void CanTransition_EnforcesStrictSalesLifecycle(OrderStatus from, OrderStatus to, bool expected)
    {
        var actual = OrderStateMachine.CanTransition(from, to);
        Assert.Equal(expected, actual);
    }
}
