using System.Text.Json;
using AUTO360.BuildingBlocks.Contracts.Events;
using AUTO360.BuildingBlocks.Messaging;
using AUTO360.BuildingBlocks.Messaging.Entities;
using AUTO360.Catalog.API.Persistence;
using AUTO360.Catalog.API.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace AUTO360.Microservices.Tests;

[Collection(MicroservicesCollection.Name)]
public sealed class OutboxAndIdempotencyTests(MicroservicesTestFixture fixture)
{
    private readonly CatalogApiFactory _catalogFactory = fixture.Catalog;

    [Fact]
    public async Task OutboxDispatch_Handles_BrokerOffline_With_RetryBackoff_And_Publishes_On_Recovery()
    {
        using var _ = _catalogFactory.CreateClient();
        using var scope = _catalogFactory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CatalogServiceDbContext>();

        var fakePublisher = new FakeEventBusPublisher { ShouldFail = true };
        var opts = Options.Create(new RabbitMqOptions
        {
            Enabled = true,
            OutboxBatchSize = 50,
            MaxOutboxRetries = 5
        });

        var outboxWriter = new OutboxWriter<CatalogServiceDbContext>(db);
        var dispatcher = new OutboxDispatchService<CatalogServiceDbContext>(
            db, fakePublisher, opts, NullLogger<OutboxDispatchService<CatalogServiceDbContext>>.Instance);

        var evt = new CarPriceChangedV1(
            CarVariantId: Guid.CreateVersion7(),
            CarModelId: Guid.CreateVersion7(),
            VariantSlug: "test-outbox-recovery-variant",
            OldBasePrice: 5_000_000_000m,
            NewBasePrice: 5_200_000_000m,
            NewDepositAmount: 260_000_000m,
            CorrelationId: "test-outbox-corr-001");

        outboxWriter.Enqueue(evt);
        await db.SaveChangesAsync();

        try
        {
            // Phase 1: RabbitMQ broker unreachable -> retry count increments, message preserved
            var publishedWhileOffline = await dispatcher.DispatchPendingBatchAsync();
            Assert.Equal(0, publishedWhileOffline);

            var failedRow = await db.OutboxMessages.AsNoTracking()
                .SingleAsync(m => m.MessageId == evt.MessageId);
            Assert.Null(failedRow.ProcessedAtUtc);
            Assert.Equal(1, failedRow.RetryCount);
            Assert.Contains("Simulated RabbitMQ broker outage", failedRow.LastError);
            Assert.True(failedRow.NextAttemptAtUtc > DateTime.UtcNow.AddSeconds(-1));

            // Phase 2: Backoff expires and broker comes back online
            var tracked = await db.OutboxMessages.SingleAsync(m => m.MessageId == evt.MessageId);
            tracked.NextAttemptAtUtc = DateTime.UtcNow.AddSeconds(-2);
            await db.SaveChangesAsync();

            fakePublisher.ShouldFail = false;
            var publishedOnRecovery = await dispatcher.DispatchPendingBatchAsync();
            Assert.True(publishedOnRecovery >= 1);
            Assert.Contains(evt.MessageId, fakePublisher.PublishedMessageIds);

            var processedRow = await db.OutboxMessages.AsNoTracking()
                .SingleAsync(m => m.MessageId == evt.MessageId);
            Assert.NotNull(processedRow.ProcessedAtUtc);
            Assert.Null(processedRow.LastError);
        }
        finally
        {
            await db.OutboxMessages.Where(m => m.MessageId == evt.MessageId).ExecuteDeleteAsync();
        }
    }

    [Fact]
    public async Task IdempotentConsumer_Processes_Duplicate_MessageId_Exactly_Once()
    {
        using var _ = _catalogFactory.CreateClient();
        using var scope = _catalogFactory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CatalogServiceDbContext>();

        var handler = new UserRegisteredAuditHandler(db, NullLogger<UserRegisteredAuditHandler>.Instance);
        var processor = new IdempotentMessageProcessor<CatalogServiceDbContext>(
            db, NullLogger<IdempotentMessageProcessor<CatalogServiceDbContext>>.Instance);

        var evt = new UserRegisteredV1(
            UserId: Guid.CreateVersion7(),
            Email: "idempotency.check@auto360.test",
            FullName: "Kiểm thử Idempotent Consumer",
            CorrelationId: "test-idem-corr-001");
        var payload = JsonSerializer.Serialize(evt, new JsonSerializerOptions(JsonSerializerDefaults.Web));

        try
        {
            var firstResult = await processor.ProcessOnceAsync(handler, evt.MessageId, payload, evt.CorrelationId);
            var secondResult = await processor.ProcessOnceAsync(handler, evt.MessageId, payload, evt.CorrelationId);

            Assert.True(firstResult);
            Assert.False(secondResult);

            var processedCount = await db.ProcessedMessages.AsNoTracking()
                .CountAsync(p => p.MessageId == evt.MessageId && p.ConsumerName == handler.ConsumerName);
            var auditCount = await db.IntegrationAudits.AsNoTracking()
                .CountAsync(a => a.MessageId == evt.MessageId);

            Assert.Equal(1, processedCount);
            Assert.Equal(1, auditCount);
        }
        finally
        {
            await db.IntegrationAudits.Where(a => a.MessageId == evt.MessageId).ExecuteDeleteAsync();
            await db.ProcessedMessages.Where(p => p.MessageId == evt.MessageId).ExecuteDeleteAsync();
        }
    }

    [Fact]
    public async Task IdempotentConsumer_Handles_Concurrent_Duplicate_Delivery_Without_Throwing()
    {
        using var _ = _catalogFactory.CreateClient();

        var evt = new UserRegisteredV1(
            UserId: Guid.CreateVersion7(),
            Email: "concurrent.idem@auto360.test",
            FullName: "Kiểm thử Concurrent Redelivery",
            CorrelationId: "test-concurrent-idem-001");
        var payload = JsonSerializer.Serialize(evt, new JsonSerializerOptions(JsonSerializerDefaults.Web));

        async Task<bool> RunConsumerOnceAsync()
        {
            using var s = _catalogFactory.Services.CreateScope();
            var scopedDb = s.ServiceProvider.GetRequiredService<CatalogServiceDbContext>();
            var handler = new UserRegisteredAuditHandler(scopedDb, NullLogger<UserRegisteredAuditHandler>.Instance);
            var processor = new IdempotentMessageProcessor<CatalogServiceDbContext>(
                scopedDb, NullLogger<IdempotentMessageProcessor<CatalogServiceDbContext>>.Instance);
            return await processor.ProcessOnceAsync(handler, evt.MessageId, payload, evt.CorrelationId);
        }

        try
        {
            var results = await Task.WhenAll(RunConsumerOnceAsync(), RunConsumerOnceAsync(), RunConsumerOnceAsync());
            // Exactly ONE wins and commits; concurrent duplicates return false (ACK, not DLQ!)
            Assert.Equal(1, results.Count(r => r));
            Assert.Equal(2, results.Count(r => !r));

            using var verifyScope = _catalogFactory.Services.CreateScope();
            var verifyDb = verifyScope.ServiceProvider.GetRequiredService<CatalogServiceDbContext>();
            Assert.Equal(1, await verifyDb.ProcessedMessages.AsNoTracking().CountAsync(p => p.MessageId == evt.MessageId));
            Assert.Equal(1, await verifyDb.IntegrationAudits.AsNoTracking().CountAsync(a => a.MessageId == evt.MessageId));
        }
        finally
        {
            using var cleanScope = _catalogFactory.Services.CreateScope();
            var cleanDb = cleanScope.ServiceProvider.GetRequiredService<CatalogServiceDbContext>();
            await cleanDb.IntegrationAudits.Where(a => a.MessageId == evt.MessageId).ExecuteDeleteAsync();
            await cleanDb.ProcessedMessages.Where(p => p.MessageId == evt.MessageId).ExecuteDeleteAsync();
        }
    }

    private sealed class FakeEventBusPublisher : IEventBusPublisher
    {
        public bool ShouldFail { get; set; }
        public List<Guid> PublishedMessageIds { get; } = [];

        public Task PublishAsync(OutboxMessage message, CancellationToken ct = default)
        {
            if (ShouldFail)
            {
                throw new InvalidOperationException("Simulated RabbitMQ broker outage");
            }

            PublishedMessageIds.Add(message.MessageId);
            return Task.CompletedTask;
        }
    }
}
