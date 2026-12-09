import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import amqplib from 'amqplib';
import type { RabbitMqConfig } from './config';
import { isSqlUniqueViolation, type SqlDbService, type SqlExecutor } from './sql';

export const EventRoutingKeys = {
  UserRegisteredV1: 'identity.user-registered.v1',
  UserPermissionsChangedV1: 'identity.user-permissions-changed.v1',
  CarModelCreatedV1: 'catalog.car-model-created.v1',
  CarModelUpdatedV1: 'catalog.car-model-updated.v1',
  CarPriceChangedV1: 'catalog.car-price-changed.v1',
  ConfigurationSavedV1: 'configurator.configuration-saved.v1',
  QuotationCreatedV1: 'sales.quotation-created.v1',
  OrderCreatedV1: 'sales.order-created.v1',
  VehicleReservationRequestedV1: 'sales.vehicle-reservation-requested.v1',
  PaymentRequestedV1: 'sales.payment-requested.v1',
  OrderConfirmedV1: 'sales.order-confirmed.v1',
  OrderCancelledV1: 'sales.order-cancelled.v1',
  VehicleReservedV1: 'inventory.vehicle-reserved.v1',
  VehicleReservationFailedV1: 'inventory.vehicle-reservation-failed.v1',
  VehicleReservationExpiredV1: 'inventory.vehicle-reservation-expired.v1',
  VehicleReleasedV1: 'inventory.vehicle-released.v1',
  PaymentSucceededV1: 'payment.payment-succeeded.v1',
  PaymentFailedV1: 'payment.payment-failed.v1',
  PaymentRefundedV1: 'payment.payment-refunded.v1',
  AppointmentBookedV1: 'appointment.appointment-booked.v1',
  AppointmentConfirmedV1: 'appointment.appointment-confirmed.v1',
  AppointmentCancelledV1: 'appointment.appointment-cancelled.v1',
  PromotionPublishedV1: 'cms.promotion-published.v1',
} as const;

export interface IntegrationEventHandler {
  readonly eventType: string;
  readonly consumerName: string;
  handle(
    tx: SqlExecutor,
    messageId: string,
    payloadJson: string,
    correlationId: string,
  ): Promise<void>;
}

/**
 * Idempotent Inbox processor backed by SQL Server [ProcessedMessages] PK (MessageId, ConsumerName).
 * Safe under duplicate / concurrent RabbitMQ delivery: returns false when already processed.
 */
export async function processMessageOnce(
  db: SqlDbService,
  handler: IntegrationEventHandler,
  messageId: string,
  payloadJson: string,
  correlationId: string,
): Promise<boolean> {
  const preCheck = await db.queryOne<{ found: number }>(
    `SELECT 1 AS found FROM [ProcessedMessages]
     WHERE [MessageId] = @MessageId AND [ConsumerName] = @ConsumerName`,
    { MessageId: messageId, ConsumerName: handler.consumerName },
  );
  if (preCheck) return false;

  try {
    return await db.withTransaction(async (tx) => {
      const dup = await tx.queryOne<{ found: number }>(
        `SELECT 1 AS found FROM [ProcessedMessages]
         WHERE [MessageId] = @MessageId AND [ConsumerName] = @ConsumerName`,
        { MessageId: messageId, ConsumerName: handler.consumerName },
      );
      if (dup) return false;

      await handler.handle(tx, messageId, payloadJson, correlationId);

      await tx.execute(
        `INSERT INTO [ProcessedMessages] ([MessageId], [ConsumerName], [EventType], [ProcessedAtUtc])
         VALUES (@MessageId, @ConsumerName, @EventType, @ProcessedAtUtc)`,
        {
          MessageId: messageId,
          ConsumerName: handler.consumerName,
          EventType: handler.eventType,
          ProcessedAtUtc: new Date(),
        },
      );
      return true;
    });
  } catch (err) {
    if (isSqlUniqueViolation(err)) {
      return false;
    }
    throw err;
  }
}

interface OutboxRow {
  Id: string;
  MessageId: string;
  EventType: string;
  EventVersion: string;
  CorrelationId: string;
  Producer: string;
  PayloadJson: string;
  OccurredAtUtc: Date;
  RetryCount: number;
}

export class OutboxAndConsumerRunner implements OnModuleInit, OnModuleDestroy {
  private stopped = false;
  private outboxTimer: NodeJS.Timeout | null = null;
  private consumerTimer: NodeJS.Timeout | null = null;
  private publishConn: amqplib.ChannelModel | null = null;
  private consumeConn: amqplib.ChannelModel | null = null;

  constructor(
    private readonly db: SqlDbService,
    private readonly config: RabbitMqConfig,
    private readonly consumerQueueName?: string,
    private readonly handlers: IntegrationEventHandler[] = [],
  ) {}

  onModuleInit(): void {
    if (!this.config.enabled) return;
    if (!this.config.userName || !this.config.password) return;

    this.scheduleOutboxPoll(1500);
    if (this.consumerQueueName && this.handlers.length > 0) {
      void this.startConsumerLoop();
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.outboxTimer) clearTimeout(this.outboxTimer);
    if (this.consumerTimer) clearTimeout(this.consumerTimer);
    try {
      await this.publishConn?.close();
    } catch {
      // ignore
    }
    try {
      await this.consumeConn?.close();
    } catch {
      // ignore
    }
  }

  private buildAmqpUrl(): string {
    const user = encodeURIComponent(this.config.userName);
    const pass = encodeURIComponent(this.config.password);
    const vhost = this.config.virtualHost === '/' ? '' : `/${encodeURIComponent(this.config.virtualHost.replace(/^\//, ''))}`;
    return `amqp://${user}:${pass}@${this.config.hostName}:${this.config.port}${vhost}`;
  }

  private scheduleOutboxPoll(delayMs: number): void {
    if (this.stopped) return;
    this.outboxTimer = setTimeout(async () => {
      try {
        await this.dispatchPendingBatch();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!/ECONNREFUSED|ECONNRESET/i.test(msg)) {
          console.warn(`[Outbox] Poll cycle error: ${msg}`);
        }
      }
      this.scheduleOutboxPoll(Math.max(1, this.config.outboxPollIntervalSeconds) * 1000);
    }, delayMs);
    this.outboxTimer.unref();
  }

  async dispatchPendingBatch(): Promise<number> {
    const batchSize = Math.min(200, Math.max(1, this.config.outboxBatchSize));
    const maxRetries = this.config.maxOutboxRetries;

    return await this.db.withTransaction(async (tx) => {
      const pending = await tx.query<OutboxRow>(
        `SELECT TOP (${batchSize})
           [Id], [MessageId], [EventType], [EventVersion], [CorrelationId],
           [Producer], [PayloadJson], [OccurredAtUtc], [RetryCount]
         FROM [OutboxMessages] WITH (UPDLOCK, READPAST)
         WHERE [ProcessedAtUtc] IS NULL
           AND [RetryCount] < @MaxRetries
           AND [NextAttemptAtUtc] <= @Now
         ORDER BY [OccurredAtUtc] ASC`,
        { MaxRetries: maxRetries, Now: new Date() },
      );

      if (pending.length === 0) return 0;

      let published = 0;
      for (const msg of pending) {
        try {
          await this.publishMessage(msg);
          await tx.execute(
            `UPDATE [OutboxMessages]
             SET [ProcessedAtUtc] = @Now, [LastError] = NULL
             WHERE [Id] = @Id`,
            { Now: new Date(), Id: msg.Id },
          );
          published++;
        } catch (err) {
          const nextRetry = (msg.RetryCount || 0) + 1;
          const backoffSec = Math.min(300, 2 ** Math.min(nextRetry, 8));
          const nextAttempt = new Date(Date.now() + backoffSec * 1000);
          const errMsg = String(err instanceof Error ? err.message : err).slice(0, 980);
          await tx.execute(
            `UPDATE [OutboxMessages]
             SET [RetryCount] = @RetryCount, [NextAttemptAtUtc] = @NextAttempt, [LastError] = @LastError
             WHERE [Id] = @Id`,
            {
              RetryCount: nextRetry,
              NextAttempt: nextAttempt,
              LastError: errMsg,
              Id: msg.Id,
            },
          );
        }
      }
      return published;
    });
  }

  private async publishMessage(msg: OutboxRow): Promise<void> {
    if (!this.publishConn) {
      this.publishConn = await amqplib.connect(this.buildAmqpUrl(), { timeout: 5000 });
      this.publishConn.on('close', () => {
        this.publishConn = null;
      });
      this.publishConn.on('error', () => {
        this.publishConn = null;
      });
    }
    const ch = await this.publishConn.createConfirmChannel();
    try {
      await ch.assertExchange(this.config.exchangeName, 'topic', { durable: true });
      await ch.assertExchange(this.config.deadLetterExchange, 'topic', { durable: true });
      ch.publish(this.config.exchangeName, msg.EventType, Buffer.from(msg.PayloadJson, 'utf8'), {
        messageId: String(msg.MessageId),
        correlationId: msg.CorrelationId,
        type: msg.EventType,
        contentType: 'application/json',
        persistent: true,
        timestamp: Math.floor(new Date(msg.OccurredAtUtc).getTime() / 1000),
        headers: {
          'x-event-version': msg.EventVersion,
          'x-producer': msg.Producer,
          'x-correlation-id': msg.CorrelationId,
        },
      });
      await ch.waitForConfirms();
    } finally {
      await ch.close();
    }
  }

  private async startConsumerLoop(): Promise<void> {
    if (this.stopped || !this.consumerQueueName) return;
    try {
      const conn = await amqplib.connect(this.buildAmqpUrl(), { timeout: 5000 });
      this.consumeConn = conn;
      const ch = await conn.createChannel();
      const queueName = this.consumerQueueName;
      const dlqName = `${queueName}.dlq`;

      await ch.assertExchange(this.config.exchangeName, 'topic', { durable: true });
      await ch.assertExchange(this.config.deadLetterExchange, 'topic', { durable: true });
      await ch.assertQueue(dlqName, { durable: true });
      await ch.bindQueue(dlqName, this.config.deadLetterExchange, queueName);
      await ch.assertQueue(queueName, {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': this.config.deadLetterExchange,
          'x-dead-letter-routing-key': queueName,
        },
      });
      for (const h of this.handlers) {
        await ch.bindQueue(queueName, this.config.exchangeName, h.eventType);
      }
      await ch.prefetch(10);

      await ch.consume(
        queueName,
        async (raw) => {
          if (!raw) return;
          const eventType = raw.properties.type || raw.fields.routingKey;
          const messageId = raw.properties.messageId;
          const correlationId = raw.properties.correlationId || 'rabbitmq';
          if (!messageId) {
            ch.nack(raw, false, false);
            return;
          }
          const matching = this.handlers.filter((h) => h.eventType === eventType);
          if (matching.length === 0) {
            ch.nack(raw, false, false);
            return;
          }
          try {
            const payloadJson = raw.content.toString('utf8');
            for (const handler of matching) {
              await processMessageOnce(this.db, handler, messageId, payloadJson, correlationId);
            }
            ch.ack(raw);
          } catch (err) {
            console.error(`[RabbitMQ] Consumer failed ${eventType} (${messageId}):`, err);
            ch.nack(raw, false, false);
          }
        },
        { noAck: false },
      );

      conn.on('close', () => {
        if (!this.stopped) {
          this.consumerTimer = setTimeout(() => void this.startConsumerLoop(), 10000);
          this.consumerTimer.unref();
        }
      });
      conn.on('error', () => {
        // handled by close
      });
    } catch {
      if (!this.stopped) {
        this.consumerTimer = setTimeout(() => void this.startConsumerLoop(), 15000);
        this.consumerTimer.unref();
      }
    }
  }
}
