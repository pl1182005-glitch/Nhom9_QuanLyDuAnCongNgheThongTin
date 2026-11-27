using System.Diagnostics;
using System.Text;
using AUTO360.BuildingBlocks.Contracts.Events;
using AUTO360.BuildingBlocks.Messaging.Entities;
using AUTO360.BuildingBlocks.Observability;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using RabbitMQ.Client;
using RabbitMQ.Client.Events;
using Serilog.Context;
using System.Text.Json;

namespace AUTO360.BuildingBlocks.Messaging;

public sealed class RabbitMqOptions
{
    public const string SectionName = "RabbitMq";
    public bool Enabled { get; set; } = true;
    public string HostName { get; set; } = "localhost";
    public int Port { get; set; } = 5672;
    public string UserName { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string VirtualHost { get; set; } = "/";
    public string ExchangeName { get; set; } = "auto360.events";
    public string DeadLetterExchange { get; set; } = "auto360.dlx";
    public int OutboxPollIntervalSeconds { get; set; } = 5;
    public int OutboxBatchSize { get; set; } = 50;
    public int MaxOutboxRetries { get; set; } = 10;
}

public interface IOutboxWriter
{
    void Enqueue<TEvent>(TEvent integrationEvent) where TEvent : IIntegrationEvent;
}

public sealed class OutboxWriter<TDbContext>(TDbContext db) : IOutboxWriter
    where TDbContext : IOutboxDbContext
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public void Enqueue<TEvent>(TEvent integrationEvent) where TEvent : IIntegrationEvent
    {
        var payload = JsonSerializer.Serialize(integrationEvent, integrationEvent.GetType(), JsonOpts);
        db.OutboxMessages.Add(new OutboxMessage
        {
            MessageId = integrationEvent.MessageId,
            EventType = integrationEvent.EventType,
            EventVersion = integrationEvent.Version,
            CorrelationId = integrationEvent.CorrelationId,
            Producer = integrationEvent.Producer,
            PayloadJson = payload,
            OccurredAtUtc = integrationEvent.OccurredAtUtc,
            NextAttemptAtUtc = DateTime.UtcNow
        });
    }
}

public interface IEventBusPublisher
{
    Task PublishAsync(OutboxMessage message, CancellationToken ct = default);
}

public sealed class RabbitMqEventBusPublisher(
    IOptions<RabbitMqOptions> options,
    ILogger<RabbitMqEventBusPublisher> logger) : IEventBusPublisher, IAsyncDisposable
{
    private readonly RabbitMqOptions _opts = options.Value;
    private readonly SemaphoreSlim _connLock = new(1, 1);
    private IConnection? _connection;
    private bool _exchangesDeclared;

    private async Task<IConnection> GetConnectionAsync(CancellationToken ct)
    {
        if (_connection is { IsOpen: true }) return _connection;

        await _connLock.WaitAsync(ct);
        try
        {
            if (_connection is { IsOpen: true }) return _connection;

            if (_connection is not null)
            {
                await _connection.DisposeAsync();
                _connection = null;
                _exchangesDeclared = false;
            }

            var factory = new ConnectionFactory
            {
                HostName = _opts.HostName,
                Port = _opts.Port,
                UserName = _opts.UserName,
                Password = _opts.Password,
                VirtualHost = _opts.VirtualHost,
                RequestedConnectionTimeout = TimeSpan.FromSeconds(5)
            };
            _connection = await factory.CreateConnectionAsync(ct);
            return _connection;
        }
        finally
        {
            _connLock.Release();
        }
    }

    public async Task PublishAsync(OutboxMessage message, CancellationToken ct = default)
    {
        using var activity = ObservabilityExtensions.ActivitySource.StartActivity(
            $"rabbitmq.publish {message.EventType}", ActivityKind.Producer);
        activity?.SetTag("messaging.system", "rabbitmq");
        activity?.SetTag("messaging.destination.name", _opts.ExchangeName);
        activity?.SetTag("messaging.message.id", message.MessageId.ToString());
        activity?.SetTag("auto360.correlation_id", message.CorrelationId);

        var connection = await GetConnectionAsync(ct);
        var channelOpts = new CreateChannelOptions(
            publisherConfirmationsEnabled: true,
            publisherConfirmationTrackingEnabled: true);
        await using var channel = await connection.CreateChannelAsync(channelOpts, ct);

        if (!_exchangesDeclared)
        {
            await channel.ExchangeDeclareAsync(_opts.ExchangeName, ExchangeType.Topic, durable: true, autoDelete: false, cancellationToken: ct);
            await channel.ExchangeDeclareAsync(_opts.DeadLetterExchange, ExchangeType.Topic, durable: true, autoDelete: false, cancellationToken: ct);
            _exchangesDeclared = true;
        }

        var headers = new Dictionary<string, object?>
        {
            ["x-event-version"] = message.EventVersion,
            ["x-producer"] = message.Producer,
            ["x-correlation-id"] = message.CorrelationId
        };
        if (activity?.Id is not null)
        {
            headers["traceparent"] = activity.Id;
        }

        var props = new BasicProperties
        {
            MessageId = message.MessageId.ToString(),
            CorrelationId = message.CorrelationId,
            Type = message.EventType,
            ContentType = "application/json",
            DeliveryMode = DeliveryModes.Persistent,
            Timestamp = new AmqpTimestamp(new DateTimeOffset(message.OccurredAtUtc).ToUnixTimeSeconds()),
            Headers = headers
        };

        var body = Encoding.UTF8.GetBytes(message.PayloadJson);
        await channel.BasicPublishAsync(
            exchange: _opts.ExchangeName,
            routingKey: message.EventType,
            mandatory: false,
            basicProperties: props,
            body: body,
            cancellationToken: ct);

        logger.LogInformation("Published Integration Event {EventType} ({MessageId}) to RabbitMQ exchange {Exchange} with Publisher Confirms",
            message.EventType, message.MessageId, _opts.ExchangeName);
    }

    public async ValueTask DisposeAsync()
    {
        if (_connection is not null)
        {
            await _connection.DisposeAsync();
        }
        _connLock.Dispose();
    }
}

public sealed class OutboxDispatchService<TDbContext>(
    TDbContext db,
    IEventBusPublisher publisher,
    IOptions<RabbitMqOptions> options,
    ILogger<OutboxDispatchService<TDbContext>> logger)
    where TDbContext : DbContext, IOutboxDbContext
{
    public async Task<int> DispatchPendingBatchAsync(CancellationToken ct = default)
    {
        var opts = options.Value;
        var batchSize = Math.Clamp(opts.OutboxBatchSize, 1, 200);
        var now = DateTime.UtcNow;

        // Multi-replica safe locking with SQL Server UPDLOCK, READPAST inside a transaction
        var strategy = db.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var pending = await db.OutboxMessages
                .FromSqlRaw(
                    @"SELECT TOP ({0}) *
                      FROM [OutboxMessages] WITH (UPDLOCK, READPAST)
                      WHERE [ProcessedAtUtc] IS NULL
                        AND [RetryCount] < {1}
                        AND [NextAttemptAtUtc] <= {2}
                      ORDER BY [OccurredAtUtc] ASC",
                    batchSize, opts.MaxOutboxRetries, now)
                .ToListAsync(ct);

            if (pending.Count == 0)
            {
                await tx.CommitAsync(ct);
                return 0;
            }

            int publishedCount = 0;
            foreach (var msg in pending)
            {
                try
                {
                    await publisher.PublishAsync(msg, ct);
                    msg.ProcessedAtUtc = DateTime.UtcNow;
                    msg.LastError = null;
                    publishedCount++;
                }
                catch (Exception ex)
                {
                    msg.RetryCount++;
                    var backoffSeconds = Math.Min(300, (int)Math.Pow(2, Math.Min(msg.RetryCount, 8)));
                    msg.NextAttemptAtUtc = DateTime.UtcNow.AddSeconds(backoffSeconds);
                    msg.LastError = ex.Message.Length > 980 ? ex.Message[..980] : ex.Message;

                    if (msg.RetryCount >= opts.MaxOutboxRetries)
                    {
                        logger.LogError(
                            "Outbox message {EventType} ({MessageId}) EXHAUSTED max retries ({Max}) and requires manual operator intervention: {Error}",
                            msg.EventType, msg.MessageId, opts.MaxOutboxRetries, ex.Message);
                    }
                    else
                    {
                        logger.LogWarning(
                            "Outbox publish failed for {EventType} ({MessageId}), retry {Retry}/{Max} in {Backoff}s: {Error}",
                            msg.EventType, msg.MessageId, msg.RetryCount, opts.MaxOutboxRetries, backoffSeconds, ex.Message);
                    }
                }

                // Persist each message outcome immediately inside the lock so mid-batch failures never lose progress
                await db.SaveChangesAsync(ct);
            }

            await tx.CommitAsync(ct);
            return publishedCount;
        });
    }
}

public sealed class OutboxProcessorBackgroundService<TDbContext>(
    IServiceScopeFactory scopeFactory,
    IOptions<RabbitMqOptions> options,
    ILogger<OutboxProcessorBackgroundService<TDbContext>> logger) : BackgroundService
    where TDbContext : DbContext, IOutboxDbContext
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var opts = options.Value;
        if (!opts.Enabled)
        {
            logger.LogInformation("RabbitMQ Outbox background worker is disabled via configuration.");
            return;
        }

        var interval = TimeSpan.FromSeconds(Math.Max(1, opts.OutboxPollIntervalSeconds));
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = scopeFactory.CreateScope();
                var dispatcher = scope.ServiceProvider.GetRequiredService<OutboxDispatchService<TDbContext>>();
                await dispatcher.DispatchPendingBatchAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogWarning("Outbox poll cycle encountered error: {Error}", ex.Message);
            }

            try
            {
                await Task.Delay(interval, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
        }
    }
}

public interface IIntegrationEventHandler
{
    string EventType { get; }
    string ConsumerName { get; }
    Task HandleAsync(Guid messageId, string payloadJson, string correlationId, CancellationToken ct);
}

public sealed class IdempotentMessageProcessor<TDbContext>(
    TDbContext db,
    ILogger<IdempotentMessageProcessor<TDbContext>> logger)
    where TDbContext : DbContext, IOutboxDbContext
{
    public async Task<bool> ProcessOnceAsync(
        IIntegrationEventHandler handler,
        Guid messageId,
        string payloadJson,
        string correlationId,
        CancellationToken ct = default)
    {
        var alreadyProcessed = await db.ProcessedMessages
            .AsNoTracking()
            .AnyAsync(p => p.MessageId == messageId && p.ConsumerName == handler.ConsumerName, ct);

        if (alreadyProcessed)
        {
            logger.LogInformation("Duplicate message {MessageId} skipped idempotently by {Consumer}",
                messageId, handler.ConsumerName);
            return false;
        }

        var strategy = db.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            // Prevent dirty ChangeTracker rows across transient SQL retry executions
            db.ChangeTracker.Clear();
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            var duplicateCheck = await db.ProcessedMessages
                .AnyAsync(p => p.MessageId == messageId && p.ConsumerName == handler.ConsumerName, ct);
            if (duplicateCheck)
            {
                await tx.RollbackAsync(ct);
                return false;
            }

            await handler.HandleAsync(messageId, payloadJson, correlationId, ct);

            db.ProcessedMessages.Add(new ProcessedMessage
            {
                MessageId = messageId,
                ConsumerName = handler.ConsumerName,
                EventType = handler.EventType,
                ProcessedAtUtc = DateTime.UtcNow
            });

            try
            {
                await db.SaveChangesAsync(ct);
                await tx.CommitAsync(ct);
                return true;
            }
            catch (DbUpdateException ex) when (IsUniqueConstraintViolation(ex))
            {
                // Concurrent delivery raced past READ COMMITTED AnyAsync -> treat as idempotent duplicate (ACK, not DLQ!)
                await tx.RollbackAsync(ct);
                db.ChangeTracker.Clear();
                logger.LogInformation(
                    "Concurrent duplicate delivery for {MessageId} caught by PK_ProcessedMessages for {Consumer}; skipping idempotently.",
                    messageId, handler.ConsumerName);
                return false;
            }
        });
    }

    private static bool IsUniqueConstraintViolation(DbUpdateException ex)
    {
        var inner = ex.InnerException;
        if (inner is null) return false;

        var numberProp = inner.GetType().GetProperty("Number");
        if (numberProp?.GetValue(inner) is int sqlErr && (sqlErr == 2627 || sqlErr == 2601))
        {
            return true;
        }

        return inner.Message.Contains("PRIMARY KEY constraint", StringComparison.OrdinalIgnoreCase)
            || inner.Message.Contains("duplicate key", StringComparison.OrdinalIgnoreCase);
    }
}

public sealed class RabbitMqConsumerBackgroundService<TDbContext>(
    string queueName,
    IServiceScopeFactory scopeFactory,
    IOptions<RabbitMqOptions> options,
    ILogger<RabbitMqConsumerBackgroundService<TDbContext>> logger) : BackgroundService
    where TDbContext : DbContext, IOutboxDbContext
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var opts = options.Value;
        if (!opts.Enabled) return;

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                var factory = new ConnectionFactory
                {
                    HostName = opts.HostName,
                    Port = opts.Port,
                    UserName = opts.UserName,
                    Password = opts.Password,
                    VirtualHost = opts.VirtualHost,
                    RequestedConnectionTimeout = TimeSpan.FromSeconds(5)
                };

                await using var connection = await factory.CreateConnectionAsync(stoppingToken);
                await using var channel = await connection.CreateChannelAsync(cancellationToken: stoppingToken);

                var disconnectTcs = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
                connection.ConnectionShutdownAsync += (_, _) =>
                {
                    disconnectTcs.TrySetResult();
                    return Task.CompletedTask;
                };
                channel.ChannelShutdownAsync += (_, _) =>
                {
                    disconnectTcs.TrySetResult();
                    return Task.CompletedTask;
                };

                await channel.ExchangeDeclareAsync(opts.ExchangeName, ExchangeType.Topic, durable: true, autoDelete: false, cancellationToken: stoppingToken);
                await channel.ExchangeDeclareAsync(opts.DeadLetterExchange, ExchangeType.Topic, durable: true, autoDelete: false, cancellationToken: stoppingToken);

                var dlqName = $"{queueName}.dlq";
                await channel.QueueDeclareAsync(dlqName, durable: true, exclusive: false, autoDelete: false, cancellationToken: stoppingToken);
                await channel.QueueBindAsync(dlqName, opts.DeadLetterExchange, queueName, cancellationToken: stoppingToken);

                var queueArgs = new Dictionary<string, object?>
                {
                    ["x-dead-letter-exchange"] = opts.DeadLetterExchange,
                    ["x-dead-letter-routing-key"] = queueName
                };
                await channel.QueueDeclareAsync(queueName, durable: true, exclusive: false, autoDelete: false, arguments: queueArgs, cancellationToken: stoppingToken);

                using (var initScope = scopeFactory.CreateScope())
                {
                    var handlers = initScope.ServiceProvider.GetServices<IIntegrationEventHandler>();
                    foreach (var h in handlers)
                    {
                        await channel.QueueBindAsync(queueName, opts.ExchangeName, h.EventType, cancellationToken: stoppingToken);
                    }
                }

                await channel.BasicQosAsync(0, 10, false, stoppingToken);

                var consumer = new AsyncEventingBasicConsumer(channel);
                consumer.ShutdownAsync += (_, _) =>
                {
                    disconnectTcs.TrySetResult();
                    return Task.CompletedTask;
                };

                consumer.ReceivedAsync += async (_, ea) =>
                {
                    var eventType = ea.BasicProperties.Type ?? ea.RoutingKey;
                    var correlationId = ea.BasicProperties.CorrelationId ?? Guid.NewGuid().ToString("N");

                    using var corrScope = LogContext.PushProperty("CorrelationId", correlationId);

                    if (!Guid.TryParse(ea.BasicProperties.MessageId, out var messageId))
                    {
                        logger.LogError("Rejected malformed message without valid GUID MessageId on {Queue}; routing to DLQ {Dlq}",
                            queueName, dlqName);
                        await SafeNackAsync(channel, ea.DeliveryTag, stoppingToken);
                        return;
                    }

                    ActivityContext parentContext = default;
                    if (ea.BasicProperties.Headers is not null
                        && ea.BasicProperties.Headers.TryGetValue("traceparent", out var tpObj)
                        && tpObj is byte[] tpBytes)
                    {
                        ActivityContext.TryParse(Encoding.UTF8.GetString(tpBytes), null, out parentContext);
                    }

                    using var activity = ObservabilityExtensions.ActivitySource.StartActivity(
                        $"rabbitmq.consume {eventType}", ActivityKind.Consumer, parentContext);
                    activity?.SetTag("messaging.message.id", messageId.ToString());
                    activity?.SetTag("auto360.correlation_id", correlationId);

                    try
                    {
                        var payload = Encoding.UTF8.GetString(ea.Body.ToArray());
                        using var scope = scopeFactory.CreateScope();
                        var handlers = scope.ServiceProvider.GetServices<IIntegrationEventHandler>()
                            .Where(h => string.Equals(h.EventType, eventType, StringComparison.Ordinal))
                            .ToList();

                        if (handlers.Count == 0)
                        {
                            logger.LogWarning("No handler registered for {EventType} ({MessageId}) on {Queue}; routing to DLQ {Dlq}",
                                eventType, messageId, queueName, dlqName);
                            await SafeNackAsync(channel, ea.DeliveryTag, stoppingToken);
                            return;
                        }

                        var processor = scope.ServiceProvider.GetRequiredService<IdempotentMessageProcessor<TDbContext>>();
                        foreach (var handler in handlers)
                        {
                            await processor.ProcessOnceAsync(handler, messageId, payload, correlationId, stoppingToken);
                        }

                        await channel.BasicAckAsync(ea.DeliveryTag, multiple: false, stoppingToken);
                    }
                    catch (Exception ex)
                    {
                        logger.LogError(ex, "Consumer failed processing {EventType} ({MessageId}); sending to DLQ {Dlq}",
                            eventType, messageId, dlqName);
                        await SafeNackAsync(channel, ea.DeliveryTag, stoppingToken);
                    }
                };

                await channel.BasicConsumeAsync(queue: queueName, autoAck: false, consumer: consumer, cancellationToken: stoppingToken);
                logger.LogInformation("RabbitMQ consumer bound to durable queue {Queue} with DLQ {Dlq}", queueName, dlqName);

                using var cancelReg = stoppingToken.Register(() => disconnectTcs.TrySetCanceled(stoppingToken));
                await disconnectTcs.Task;

                if (!stoppingToken.IsCancellationRequested)
                {
                    logger.LogWarning("RabbitMQ consumer connection/channel closed on {Queue}; reconnecting in 5s...", queueName);
                    await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogWarning("RabbitMQ broker unreachable at {Host}:{Port} ({Error}). Retrying in 15s...",
                    opts.HostName, opts.Port, ex.Message);
                try
                {
                    await Task.Delay(TimeSpan.FromSeconds(15), stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
            }
        }
    }

    private async Task SafeNackAsync(IChannel channel, ulong deliveryTag, CancellationToken ct)
    {
        try
        {
            if (channel.IsOpen)
            {
                await channel.BasicNackAsync(deliveryTag, multiple: false, requeue: false, ct);
            }
        }
        catch (Exception ex)
        {
            logger.LogWarning("Failed to NACK delivery {Tag}: {Error}", deliveryTag, ex.Message);
        }
    }
}

public static class MessagingRegistrationExtensions
{
    public static IServiceCollection AddAuto360Messaging<TDbContext>(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment,
        string? consumerQueueName = null)
        where TDbContext : DbContext, IOutboxDbContext
    {
        var section = configuration.GetSection(RabbitMqOptions.SectionName);
        services.Configure<RabbitMqOptions>(section);

        var opts = section.Get<RabbitMqOptions>() ?? new RabbitMqOptions();
        if (opts.Enabled)
        {
            if (string.IsNullOrWhiteSpace(opts.UserName) || string.IsNullOrWhiteSpace(opts.Password)
                || opts.Password.Contains("CHANGE_ME", StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException(
                    "RabbitMq:Enabled=true nhưng RabbitMq:UserName hoặc RabbitMq:Password chưa được cấu hình qua User Secrets / biến môi trường.");
            }
            if (!environment.IsDevelopment()
                && (string.Equals(opts.UserName, "guest", StringComparison.OrdinalIgnoreCase)
                    || string.Equals(opts.Password, "guest", StringComparison.OrdinalIgnoreCase)))
            {
                throw new InvalidOperationException("Không được phép sử dụng tài khoản RabbitMQ mặc định 'guest' ngoài môi trường Development.");
            }
        }

        services.AddSingleton<IEventBusPublisher, RabbitMqEventBusPublisher>();
        services.AddScoped<IOutboxWriter, OutboxWriter<TDbContext>>();
        services.AddScoped<OutboxDispatchService<TDbContext>>();
        services.AddScoped<IdempotentMessageProcessor<TDbContext>>();
        services.AddHostedService<OutboxProcessorBackgroundService<TDbContext>>();

        if (!string.IsNullOrWhiteSpace(consumerQueueName))
        {
            services.AddHostedService(sp => new RabbitMqConsumerBackgroundService<TDbContext>(
                consumerQueueName,
                sp.GetRequiredService<IServiceScopeFactory>(),
                sp.GetRequiredService<IOptions<RabbitMqOptions>>(),
                sp.GetRequiredService<ILogger<RabbitMqConsumerBackgroundService<TDbContext>>>()));
        }

        return services;
    }
}
