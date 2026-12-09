import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter } from 'node:events';
import { z } from 'zod';
import { NotFoundException, ValidationServiceException } from '../../common/errors';
import { SQL_DB_TOKEN } from '../../common/http';
import {
  EventRoutingKeys,
  type IntegrationEventHandler,
  processMessageOnce,
} from '../../common/messaging';
import type { SqlDbService, SqlExecutor } from '../../common/sql';
import { createUuidV7, isUuid, normalizeGuid } from '../../common/uuid';

export interface NotificationDto {
  id: string;
  userId: string;
  category: string;
  title: string;
  message: string;
  actionUrl: string | null;
  relatedEntityId: string | null;
  isRead: boolean;
  readAtUtc: string | null;
  createdAtUtc: string;
}

export interface NotificationTemplateDto {
  id: string;
  code: string;
  channel: string;
  titleTemplate: string;
  bodyTemplate: string;
  isActive: boolean;
  updatedAtUtc: string;
}

const internalDispatchSchema = z.object({
  messageId: z.string().uuid(),
  userId: z.string().uuid(),
  category: z.enum(['Order', 'Payment', 'Appointment', 'Promotion', 'System']).optional().default('System'),
  eventType: z.string().trim().min(1).max(120).optional().default('internal.notification.v1'),
  title: z.string().trim().min(1).max(240),
  message: z.string().trim().min(1).max(1000),
  actionUrl: z.string().trim().max(300).optional().nullable(),
  relatedEntityId: z.string().trim().max(80).optional().nullable(),
});

const updateTemplateSchema = z.object({
  titleTemplate: z.string().trim().min(2).max(240),
  bodyTemplate: z.string().trim().min(2).max(1000),
  isActive: z.boolean().optional().default(true),
});

function parseOrThrow<T extends z.ZodTypeAny>(schema: T, body: unknown): z.output<T> {
  const res = schema.safeParse(body);
  if (!res.success) {
    const errs: Record<string, string[]> = {};
    for (const i of res.error.issues) {
      const k = i.path.join('.') || 'request';
      (errs[k] ||= []).push(i.message);
    }
    throw new ValidationServiceException(errs);
  }
  return res.data;
}

export class NotificationRealtimeBus {
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(500);
  }

  publish(notification: NotificationDto): void {
    this.emitter.emit(`user:${normalizeGuid(notification.userId)}`, notification);
  }

  subscribe(userId: string, listener: (n: NotificationDto) => void): () => void {
    const key = `user:${normalizeGuid(userId)}`;
    this.emitter.on(key, listener);
    return () => {
      this.emitter.off(key, listener);
    };
  }
}

export async function insertNotificationAndLog(
  tx: SqlExecutor,
  params: {
    userId: string;
    category: string;
    title: string;
    message: string;
    actionUrl: string | null;
    relatedEntityId: string | null;
    eventType: string;
    correlationId: string;
  },
): Promise<NotificationDto> {
  const id = createUuidV7();
  const now = new Date();
  const normalizedUserId = normalizeGuid(params.userId);

  await tx.execute(
    `INSERT INTO [Notifications]
      ([Id], [UserId], [Category], [Title], [Message], [ActionUrl], [RelatedEntityId], [IsRead], [ReadAtUtc], [CreatedAtUtc])
     VALUES
      (@Id, @UserId, @Category, @Title, @Message, @ActionUrl, @RelatedId, 0, NULL, @Now)`,
    {
      Id: id,
      UserId: normalizedUserId,
      Category: params.category,
      Title: params.title.slice(0, 240),
      Message: params.message.slice(0, 1000),
      ActionUrl: params.actionUrl?.slice(0, 300) || null,
      RelatedId: params.relatedEntityId?.slice(0, 80) || null,
      Now: now,
    },
  );

  await tx.execute(
    `INSERT INTO [DeliveryLogs]
      ([NotificationId], [UserId], [Channel], [Status], [EventType], [CorrelationId], [ErrorMessage], [CreatedAtUtc])
     VALUES
      (@NotifId, @UserId, 'InApp', 'Delivered', @EventType, @CorrId, NULL, @Now)`,
    {
      NotifId: id,
      UserId: normalizedUserId,
      EventType: params.eventType.slice(0, 120),
      CorrId: params.correlationId.slice(0, 100),
      Now: now,
    },
  );

  return {
    id,
    userId: normalizedUserId,
    category: params.category,
    title: params.title.slice(0, 240),
    message: params.message.slice(0, 1000),
    actionUrl: params.actionUrl?.slice(0, 300) || null,
    relatedEntityId: params.relatedEntityId?.slice(0, 80) || null,
    isRead: false,
    readAtUtc: null,
    createdAtUtc: now.toISOString(),
  };
}

@Injectable()
export class NotificationService {
  constructor(
    @Inject(SQL_DB_TOKEN) private readonly db: SqlDbService,
    private readonly realtimeBus: NotificationRealtimeBus,
  ) {}

  async getMyNotifications(userId: string, limit = 30): Promise<NotificationDto[]> {
    const safeLimit = Math.min(100, Math.max(1, Number.isFinite(limit) ? limit : 30));
    const rows = await this.db.query<{
      Id: string;
      UserId: string;
      Category: string;
      Title: string;
      Message: string;
      ActionUrl: string | null;
      RelatedEntityId: string | null;
      IsRead: boolean;
      ReadAtUtc: Date | null;
      CreatedAtUtc: Date;
    }>(
      `SELECT TOP (${safeLimit}) * FROM [Notifications]
       WHERE [UserId] = @UserId
       ORDER BY [CreatedAtUtc] DESC`,
      { UserId: userId },
    );

    return rows.map((n) => ({
      id: normalizeGuid(n.Id),
      userId: normalizeGuid(n.UserId),
      category: n.Category,
      title: n.Title,
      message: n.Message,
      actionUrl: n.ActionUrl ?? null,
      relatedEntityId: n.RelatedEntityId ?? null,
      isRead: Boolean(n.IsRead),
      readAtUtc: n.ReadAtUtc ? new Date(n.ReadAtUtc).toISOString() : null,
      createdAtUtc: new Date(n.CreatedAtUtc).toISOString(),
    }));
  }

  async getUnreadCount(userId: string): Promise<{ unreadCount: number }> {
    const row = await this.db.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM [Notifications] WHERE [UserId] = @UserId AND [IsRead] = 0`,
      { UserId: userId },
    );
    return { unreadCount: Number(row?.cnt ?? 0) };
  }

  async markAsRead(notificationId: string, userId: string): Promise<void> {
    if (!isUuid(notificationId)) throw new NotFoundException('Notification', notificationId);
    const affected = await this.db.execute(
      `UPDATE [Notifications]
       SET [IsRead] = 1, [ReadAtUtc] = COALESCE([ReadAtUtc], @Now)
       WHERE [Id] = @Id AND [UserId] = @UserId`,
      { Now: new Date(), Id: notificationId, UserId: userId },
    );
    if (affected === 0) {
      throw new NotFoundException('Notification', notificationId);
    }
  }

  async markAllAsRead(userId: string): Promise<{ updated: number }> {
    const updated = await this.db.execute(
      `UPDATE [Notifications]
       SET [IsRead] = 1, [ReadAtUtc] = @Now
       WHERE [UserId] = @UserId AND [IsRead] = 0`,
      { Now: new Date(), UserId: userId },
    );
    return { updated };
  }

  async dispatchInternal(
    body: unknown,
    correlationId: string,
  ): Promise<{ deduplicated: boolean; notification: NotificationDto | null }> {
    const req = parseOrThrow(internalDispatchSchema, body);
    let created: NotificationDto | null = null;

    const handler: IntegrationEventHandler = {
      eventType: req.eventType,
      consumerName: 'Notification.InternalDispatch',
      handle: async (tx, _msgId, _payloadJson, corrId) => {
        created = await insertNotificationAndLog(tx, {
          userId: req.userId,
          category: req.category,
          title: req.title,
          message: req.message,
          actionUrl: req.actionUrl ?? null,
          relatedEntityId: req.relatedEntityId ?? null,
          eventType: req.eventType,
          correlationId: corrId,
        });
      },
    };

    const processed = await processMessageOnce(
      this.db,
      handler,
      req.messageId,
      JSON.stringify(req),
      correlationId,
    );

    if (processed && created) {
      this.realtimeBus.publish(created);
    }

    return { deduplicated: !processed, notification: created };
  }

  async getTemplates(): Promise<NotificationTemplateDto[]> {
    const rows = await this.db.query<{
      Id: string;
      Code: string;
      Channel: string;
      TitleTemplate: string;
      BodyTemplate: string;
      IsActive: boolean;
      UpdatedAtUtc: Date;
    }>(`SELECT * FROM [NotificationTemplates] ORDER BY [Code] ASC`);

    return rows.map((t) => ({
      id: normalizeGuid(t.Id),
      code: t.Code,
      channel: t.Channel,
      titleTemplate: t.TitleTemplate,
      bodyTemplate: t.BodyTemplate,
      isActive: Boolean(t.IsActive),
      updatedAtUtc: new Date(t.UpdatedAtUtc).toISOString(),
    }));
  }

  async updateTemplate(id: string, body: unknown): Promise<NotificationTemplateDto> {
    if (!isUuid(id)) throw new NotFoundException('NotificationTemplate', id);
    const req = parseOrThrow(updateTemplateSchema, body);
    const existing = await this.db.queryOne<{ Id: string; Code: string; Channel: string }>(
      `SELECT [Id], [Code], [Channel] FROM [NotificationTemplates] WHERE [Id] = @Id`,
      { Id: id },
    );
    if (!existing) throw new NotFoundException('NotificationTemplate', id);

    const now = new Date();
    await this.db.execute(
      `UPDATE [NotificationTemplates]
       SET [TitleTemplate] = @Title, [BodyTemplate] = @Body, [IsActive] = @Active, [UpdatedAtUtc] = @Now
       WHERE [Id] = @Id`,
      {
        Id: id,
        Title: req.titleTemplate,
        Body: req.bodyTemplate,
        Active: req.isActive ? 1 : 0,
        Now: now,
      },
    );

    return {
      id: normalizeGuid(existing.Id),
      code: existing.Code,
      channel: existing.Channel,
      titleTemplate: req.titleTemplate,
      bodyTemplate: req.bodyTemplate,
      isActive: req.isActive,
      updatedAtUtc: now.toISOString(),
    };
  }

  subscribeUser(userId: string, listener: (n: NotificationDto) => void): () => void {
    return this.realtimeBus.subscribe(userId, listener);
  }
}

export function createNotificationEventHandlers(
  bus: NotificationRealtimeBus,
): IntegrationEventHandler[] {
  const makeHandler = (
    eventType: string,
    consumerName: string,
    build: (evt: Record<string, unknown>) => {
      userId: string | undefined;
      category: string;
      title: string;
      message: string;
      actionUrl: string;
      relatedEntityId: string | null;
    },
  ): IntegrationEventHandler => ({
    eventType,
    consumerName,
    async handle(tx, _messageId, payloadJson, correlationId) {
      const evt = JSON.parse(payloadJson) as Record<string, unknown>;
      const spec = build(evt);
      if (!spec.userId || !isUuid(spec.userId)) return;
      const created = await insertNotificationAndLog(tx, {
        userId: spec.userId,
        category: spec.category,
        title: spec.title,
        message: spec.message,
        actionUrl: spec.actionUrl,
        relatedEntityId: spec.relatedEntityId,
        eventType,
        correlationId,
      });
      bus.publish(created);
    },
  });

  return [
    makeHandler(EventRoutingKeys.UserRegisteredV1, 'Notification.UserRegisteredHandler', (e) => ({
      userId: String(e.userId || e.UserId || ''),
      category: 'System',
      title: 'Chào mừng đến với AUTO360 Virtual Car Studio',
      message: `Xin chào ${String(e.fullName || e.FullName || 'thành viên mới')}, bạn đã sẵn sàng cấu hình xe 3D và đặt lịch lái thử VIP.`,
      actionUrl: '/configurator/porsche-911-carrera',
      relatedEntityId: String(e.userId || e.UserId || '') || null,
    })),
    makeHandler(EventRoutingKeys.OrderConfirmedV1, 'Notification.OrderConfirmedHandler', (e) => ({
      userId: String(e.customerId || e.CustomerId || ''),
      category: 'Order',
      title: `Đơn hàng ${String(e.orderCode || e.OrderCode || '')} đã được xác nhận`,
      message: 'Khoản cọc đã được ghi nhận. Showroom đang chuẩn bị hồ sơ và bàn giao xe cho bạn.',
      actionUrl: '/orders',
      relatedEntityId: String(e.orderId || e.OrderId || '') || null,
    })),
    makeHandler(EventRoutingKeys.OrderCancelledV1, 'Notification.OrderCancelledHandler', (e) => ({
      userId: String(e.customerId || e.CustomerId || ''),
      category: 'Order',
      title: `Đơn hàng ${String(e.orderCode || e.OrderCode || '')} đã hủy`,
      message: `Trạng thái đơn hàng đã chuyển sang Đã hủy. Lý do: ${String(e.reason || e.Reason || 'Theo yêu cầu')}.`,
      actionUrl: '/orders',
      relatedEntityId: String(e.orderId || e.OrderId || '') || null,
    })),
    makeHandler(EventRoutingKeys.PaymentSucceededV1, 'Notification.PaymentSucceededHandler', (e) => ({
      userId: String(e.customerId || e.CustomerId || ''),
      category: 'Payment',
      title: `Thanh toán cọc thành công ${String(e.paymentCode || e.PaymentCode || '')}`,
      message: `Giao dịch đặt cọc cho đơn hàng ${String(e.orderCode || e.OrderCode || '')} đã hoàn tất.`,
      actionUrl: '/orders',
      relatedEntityId: String(e.paymentId || e.PaymentId || '') || null,
    })),
    makeHandler(EventRoutingKeys.AppointmentBookedV1, 'Notification.AppointmentBookedHandler', (e) => ({
      userId: String(e.customerId || e.CustomerId || ''),
      category: 'Appointment',
      title: `Đã tiếp nhận lịch hẹn ${String(e.appointmentCode || e.AppointmentCode || '')}`,
      message: `Lịch hẹn ngày ${String(e.scheduledDate || '')} (${String(e.timeSlot || '')}) tại ${String(e.showroomName || '')} đang chờ xác nhận.`,
      actionUrl: '/test-drive',
      relatedEntityId: String(e.appointmentId || e.AppointmentId || '') || null,
    })),
    makeHandler(EventRoutingKeys.AppointmentConfirmedV1, 'Notification.AppointmentConfirmedHandler', (e) => ({
      userId: String(e.customerId || e.CustomerId || ''),
      category: 'Appointment',
      title: `Lịch lái thử ${String(e.appointmentCode || e.AppointmentCode || '')} đã xác nhận`,
      message: `Showroom ${String(e.showroomName || '')} đã xác nhận đón tiếp bạn vào ${String(e.scheduledDate || '')} (${String(e.timeSlot || '')}).`,
      actionUrl: '/test-drive',
      relatedEntityId: String(e.appointmentId || e.AppointmentId || '') || null,
    })),
  ];
}
