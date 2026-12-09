import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { ServiceConfig } from '../../common/config';
import {
  BusinessRuleException,
  ConflictException,
  createPagedResult,
  ForbiddenException,
  NotFoundException,
  type PagedResult,
  UnauthorizedException,
  ValidationServiceException,
} from '../../common/errors';
import { CORRELATION_HEADER, SERVICE_CONFIG_TOKEN, SQL_DB_TOKEN } from '../../common/http';
import { EventRoutingKeys } from '../../common/messaging';
import {
  type CurrentUser,
  INTERNAL_SERVICE_HEADER,
  InternalServiceTokenProvider,
  PermissionCodes,
  RoleNames,
} from '../../common/security';
import { isSqlUniqueViolation, type SqlDbService, type SqlParams } from '../../common/sql';
import { createUuidV7, isUuid, normalizeGuid, normalizeNullableGuid, randomHexUpper } from '../../common/uuid';

export type AppointmentStatus = 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled' | 'NoShow';

export interface AppointmentSlotDto {
  id: string;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  timeSlot: string;
  maxCapacity: number;
  bookedCount: number;
  remainingCapacity: number;
  isActive: boolean;
  displayOrder: number;
}

export interface AppointmentDto {
  id: string;
  appointmentCode: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  appointmentSlotId: string;
  carModelId: string | null;
  modelSlug: string | null;
  modelName: string | null;
  appointmentType: string;
  scheduledDate: string;
  timeSlot: string;
  status: AppointmentStatus;
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  notes: string | null;
  staffNotes: string | null;
  cancelReason: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
}

const VALID_APPOINTMENT_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  Pending: ['Confirmed', 'Cancelled', 'NoShow'],
  Confirmed: ['Completed', 'Cancelled', 'NoShow'],
  Completed: [],
  Cancelled: [],
  NoShow: [],
};

export function canTransitionAppointment(from: AppointmentStatus, to: AppointmentStatus): boolean {
  return (VALID_APPOINTMENT_TRANSITIONS[from] || []).includes(to);
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const bookAppointmentSchema = z.object({
  showroomId: z.string().uuid('ShowroomId phải là GUID hợp lệ.'),
  appointmentSlotId: z.string().uuid('AppointmentSlotId phải là GUID hợp lệ.'),
  scheduledDate: z
    .string()
    .trim()
    .regex(DATE_REGEX, 'Ngày hẹn phải theo định dạng YYYY-MM-DD.'),
  appointmentType: z.enum(['TestDrive', 'Consultation']).optional().default('TestDrive'),
  modelSlug: z.string().trim().max(180).optional().nullable(),
  customerPhone: z.string().trim().min(8, 'Số điện thoại tối thiểu 8 ký tự.').max(30),
  notes: z.string().trim().max(800).optional().nullable(),
});

const updateAppointmentStatusSchema = z.object({
  status: z.enum(['Confirmed', 'Completed', 'Cancelled', 'NoShow']),
  staffNotes: z.string().trim().max(800).optional().nullable(),
  cancelReason: z.string().trim().max(400).optional().nullable(),
  assignedStaffName: z.string().trim().max(150).optional().nullable(),
});

const createSlotSchema = z.object({
  showroomId: z.string().uuid(),
  showroomCode: z.string().trim().min(2).max(40),
  showroomName: z.string().trim().min(2).max(150),
  timeSlot: z.string().trim().min(5).max(40),
  maxCapacity: z.number().int().min(1).max(20),
  displayOrder: z.number().int().min(0).max(100).optional().default(10),
  isActive: z.boolean().optional().default(true),
});

const updateSlotSchema = z.object({
  maxCapacity: z.number().int().min(1).max(20).optional(),
  isActive: z.boolean().optional(),
  displayOrder: z.number().int().min(0).max(100).optional(),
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

function formatYmdUtc(d: Date): string {
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
}

function toIsoDateOnly(val: Date | string): string {
  if (typeof val === 'string' && DATE_REGEX.test(val.slice(0, 10))) {
    return val.slice(0, 10);
  }
  const d = new Date(val);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

interface AppointmentRow {
  Id: string;
  AppointmentCode: string;
  CustomerId: string;
  CustomerNameSnapshot: string;
  CustomerEmailSnapshot: string;
  CustomerPhone: string;
  ShowroomId: string;
  ShowroomCodeSnapshot: string;
  ShowroomNameSnapshot: string;
  AppointmentSlotId: string;
  CarModelId: string | null;
  ModelSlugSnapshot: string | null;
  ModelNameSnapshot: string | null;
  AppointmentType: string;
  ScheduledDate: Date | string;
  TimeSlot: string;
  Status: AppointmentStatus;
  AssignedStaffId: string | null;
  AssignedStaffName: string | null;
  Notes: string | null;
  StaffNotes: string | null;
  CancelReason: string | null;
  CreatedAtUtc: Date;
  UpdatedAtUtc: Date;
}

@Injectable()
export class AppointmentService {
  constructor(
    @Inject(SQL_DB_TOKEN) private readonly db: SqlDbService,
    @Inject(SERVICE_CONFIG_TOKEN) private readonly config: ServiceConfig,
    private readonly s2sTokens: InternalServiceTokenProvider,
  ) {}

  async getAvailableSlots(showroomId?: string, dateStr?: string): Promise<AppointmentSlotDto[]> {
    const where: string[] = [`s.[IsActive] = 1`];
    const params: SqlParams = {};

    if (showroomId && showroomId.trim()) {
      if (!isUuid(showroomId)) return [];
      params.ShowroomId = showroomId.trim();
      where.push(`s.[ShowroomId] = @ShowroomId`);
    }

    const targetDate =
      dateStr && DATE_REGEX.test(dateStr.trim())
        ? dateStr.trim()
        : toIsoDateOnly(new Date(Date.now() + 24 * 60 * 60 * 1000));
    params.ScheduledDate = targetDate;

    const rows = await this.db.query<{
      Id: string;
      ShowroomId: string;
      ShowroomCodeSnapshot: string;
      ShowroomNameSnapshot: string;
      TimeSlot: string;
      MaxCapacity: number;
      IsActive: boolean;
      DisplayOrder: number;
      BookedCount: number;
    }>(
      `SELECT
        s.[Id], s.[ShowroomId], s.[ShowroomCodeSnapshot], s.[ShowroomNameSnapshot],
        s.[TimeSlot], s.[MaxCapacity], s.[IsActive], s.[DisplayOrder],
        (SELECT COUNT(*) FROM [Appointments] a
         WHERE a.[AppointmentSlotId] = s.[Id]
           AND a.[ScheduledDate] = CAST(@ScheduledDate AS date)
           AND a.[IsDeleted] = 0
           AND a.[Status] IN ('Pending', 'Confirmed')) AS BookedCount
       FROM [AppointmentSlots] s
       WHERE ${where.join(' AND ')}
       ORDER BY s.[ShowroomCodeSnapshot] ASC, s.[DisplayOrder] ASC`,
      params,
    );

    return rows.map((r) => {
      const cap = Number(r.MaxCapacity);
      const booked = Number(r.BookedCount);
      return {
        id: normalizeGuid(r.Id),
        showroomId: normalizeGuid(r.ShowroomId),
        showroomCode: r.ShowroomCodeSnapshot,
        showroomName: r.ShowroomNameSnapshot,
        timeSlot: r.TimeSlot,
        maxCapacity: cap,
        bookedCount: booked,
        remainingCapacity: Math.max(0, cap - booked),
        isActive: Boolean(r.IsActive),
        displayOrder: Number(r.DisplayOrder),
      };
    });
  }

  async bookAppointment(
    body: unknown,
    actor: CurrentUser,
    correlationId: string,
  ): Promise<AppointmentDto> {
    if (!actor.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Vui lòng đăng nhập để đặt lịch lái thử.');
    }
    const req = parseOrThrow(bookAppointmentSchema, body);

    const todayStr = toIsoDateOnly(new Date());
    if (req.scheduledDate < todayStr) {
      throw new BusinessRuleException(
        'INVALID_SCHEDULE_DATE',
        'Ngày đặt lịch hẹn không thể nằm trong quá khứ.',
      );
    }

    const maxDateStr = toIsoDateOnly(new Date(Date.now() + 60 * 24 * 60 * 60 * 1000));
    if (req.scheduledDate > maxDateStr) {
      throw new BusinessRuleException(
        'SCHEDULE_DATE_TOO_FAR',
        'Chỉ hỗ trợ đặt lịch lái thử trước tối đa 60 ngày.',
      );
    }

    // Best-effort resolve car model name from Catalog API (non-blocking if custom slug absent)
    let carModelId: string | null = null;
    let modelSlug: string | null = req.modelSlug?.trim() || null;
    let modelName: string | null = null;
    if (modelSlug) {
      try {
        const resp = await fetch(
          `${this.config.services.catalogApi}/api/v1/cars/${encodeURIComponent(modelSlug)}`,
          {
            headers: { [CORRELATION_HEADER]: correlationId },
            signal: AbortSignal.timeout(5000),
          },
        );
        if (resp.ok) {
          const car = (await resp.json()) as { id: string; brandName: string; name: string; slug: string };
          carModelId = normalizeGuid(car.id);
          modelSlug = car.slug;
          modelName = `${car.brandName} ${car.name}`;
        }
      } catch {
        modelName = modelSlug;
      }
    }

    const customerId = actor.userId;
    const customerName = actor.fullName || actor.email || 'AUTO360 Member';
    const customerEmail = actor.email || 'customer@auto360.local';

    let created: AppointmentDto;
    try {
      created = await this.db.withTransaction(async (tx) => {
        const slot = await tx.queryOne<{
          Id: string;
          ShowroomId: string;
          ShowroomCodeSnapshot: string;
          ShowroomNameSnapshot: string;
          TimeSlot: string;
          MaxCapacity: number;
          IsActive: boolean;
        }>(
          `SELECT TOP (1)
            [Id], [ShowroomId], [ShowroomCodeSnapshot], [ShowroomNameSnapshot],
            [TimeSlot], [MaxCapacity], [IsActive]
           FROM [AppointmentSlots] WITH (UPDLOCK, HOLDLOCK)
           WHERE [Id] = @SlotId`,
          { SlotId: req.appointmentSlotId },
        );

        if (!slot || !slot.IsActive) {
          throw new NotFoundException('AppointmentSlot', req.appointmentSlotId);
        }
        if (normalizeGuid(slot.ShowroomId) !== normalizeGuid(req.showroomId)) {
          throw new BusinessRuleException(
            'SLOT_SHOWROOM_MISMATCH',
            'Khung giờ đã chọn không thuộc chi nhánh showroom tương ứng.',
          );
        }

        const existingOwn = await tx.queryOne<{ found: number }>(
          `SELECT 1 AS found FROM [Appointments]
           WHERE [CustomerId] = @CustomerId
             AND [AppointmentSlotId] = @SlotId
             AND [ScheduledDate] = CAST(@ScheduledDate AS date)
             AND [IsDeleted] = 0
             AND [Status] IN ('Pending', 'Confirmed')`,
          {
            CustomerId: customerId,
            SlotId: slot.Id,
            ScheduledDate: req.scheduledDate,
          },
        );
        if (existingOwn) {
          throw new ConflictException(
            'DUPLICATE_APPOINTMENT',
            'Bạn đã có lịch hẹn đang hoạt động trong khung giờ và ngày này.',
          );
        }

        const capRow = await tx.queryOne<{ cnt: number }>(
          `SELECT COUNT(*) AS cnt FROM [Appointments]
           WHERE [AppointmentSlotId] = @SlotId
             AND [ScheduledDate] = CAST(@ScheduledDate AS date)
             AND [IsDeleted] = 0
             AND [Status] IN ('Pending', 'Confirmed')`,
          { SlotId: slot.Id, ScheduledDate: req.scheduledDate },
        );
        if (Number(capRow?.cnt ?? 0) >= Number(slot.MaxCapacity)) {
          throw new ConflictException(
            'APPOINTMENT_SLOT_FULL',
            `Khung giờ ${slot.TimeSlot} ngày ${req.scheduledDate} tại ${slot.ShowroomNameSnapshot} đã hết chỗ. Vui lòng chọn khung giờ khác.`,
          );
        }

        const now = new Date();
        const id = createUuidV7();
        const code = `APT-${formatYmdUtc(now)}-${randomHexUpper(8)}`;

        await tx.execute(
          `INSERT INTO [Appointments]
            ([Id], [AppointmentCode], [CustomerId], [CustomerNameSnapshot], [CustomerEmailSnapshot], [CustomerPhone],
             [ShowroomId], [ShowroomCodeSnapshot], [ShowroomNameSnapshot], [AppointmentSlotId],
             [CarModelId], [ModelSlugSnapshot], [ModelNameSnapshot], [AppointmentType], [ScheduledDate], [TimeSlot],
             [Status], [AssignedStaffId], [AssignedStaffName], [Notes], [StaffNotes], [CancelReason],
             [IsDeleted], [CreatedAtUtc], [UpdatedAtUtc])
           VALUES
            (@Id, @Code, @CustomerId, @CustomerName, @CustomerEmail, @CustomerPhone,
             @ShowroomId, @ShowroomCode, @ShowroomName, @SlotId,
             @CarModelId, @ModelSlug, @ModelName, @AppointmentType, CAST(@ScheduledDate AS date), @TimeSlot,
             'Pending', NULL, NULL, @Notes, NULL, NULL,
             0, @Now, @Now)`,
          {
            Id: id,
            Code: code,
            CustomerId: customerId,
            CustomerName: customerName,
            CustomerEmail: customerEmail,
            CustomerPhone: req.customerPhone,
            ShowroomId: slot.ShowroomId,
            ShowroomCode: slot.ShowroomCodeSnapshot,
            ShowroomName: slot.ShowroomNameSnapshot,
            SlotId: slot.Id,
            CarModelId: carModelId,
            ModelSlug: modelSlug,
            ModelName: modelName,
            AppointmentType: req.appointmentType,
            ScheduledDate: req.scheduledDate,
            TimeSlot: slot.TimeSlot,
            Notes: req.notes || null,
            Now: now,
          },
        );

        await tx.enqueueOutbox({
          eventType: EventRoutingKeys.AppointmentBookedV1,
          producer: 'AUTO360.Appointment.API',
          correlationId,
          appointmentId: id,
          appointmentCode: code,
          customerId: normalizeGuid(customerId),
          showroomId: normalizeGuid(slot.ShowroomId),
          showroomName: slot.ShowroomNameSnapshot,
          scheduledDate: req.scheduledDate,
          timeSlot: slot.TimeSlot,
          modelName,
        });

        return {
          id,
          appointmentCode: code,
          customerId: normalizeGuid(customerId),
          customerName,
          customerEmail,
          customerPhone: req.customerPhone,
          showroomId: normalizeGuid(slot.ShowroomId),
          showroomCode: slot.ShowroomCodeSnapshot,
          showroomName: slot.ShowroomNameSnapshot,
          appointmentSlotId: normalizeGuid(slot.Id),
          carModelId,
          modelSlug,
          modelName,
          appointmentType: req.appointmentType,
          scheduledDate: req.scheduledDate,
          timeSlot: slot.TimeSlot,
          status: 'Pending',
          assignedStaffId: null,
          assignedStaffName: null,
          notes: req.notes || null,
          staffNotes: null,
          cancelReason: null,
          createdAtUtc: now.toISOString(),
          updatedAtUtc: now.toISOString(),
        };
      });
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException(
          'DUPLICATE_APPOINTMENT',
          'Bạn đã có lịch hẹn đang hoạt động trong khung giờ và ngày này.',
        );
      }
      throw err;
    }

    // Best-effort instant in-app notification for local dev (when RabbitMQ is off)
    void this.dispatchNotification({
      messageId: createUuidV7(),
      userId: created.customerId,
      category: 'Appointment',
      eventType: EventRoutingKeys.AppointmentBookedV1,
      title: `Đã tiếp nhận lịch hẹn ${created.appointmentCode}`,
      message: `Lịch ${created.appointmentType === 'TestDrive' ? 'lái thử' : 'tư vấn'} ngày ${created.scheduledDate} (${created.timeSlot}) tại ${created.showroomName} đang chờ xác nhận.`,
      actionUrl: '/test-drive',
      relatedEntityId: created.id,
      correlationId,
    });

    return created;
  }

  async getMyAppointments(customerId: string): Promise<AppointmentDto[]> {
    const rows = await this.db.query<AppointmentRow>(
      `SELECT TOP (50) * FROM [Appointments]
       WHERE [CustomerId] = @CustomerId AND [IsDeleted] = 0
       ORDER BY [ScheduledDate] DESC, [CreatedAtUtc] DESC`,
      { CustomerId: customerId },
    );
    return rows.map((r) => this.mapAppointment(r));
  }

  async cancelMyAppointment(
    appointmentId: string,
    reason: string | undefined,
    actor: CurrentUser,
    correlationId: string,
  ): Promise<AppointmentDto> {
    if (!isUuid(appointmentId)) throw new NotFoundException('Appointment', appointmentId);
    if (!actor.userId) throw new UnauthorizedException('INVALID_TOKEN', 'Vui lòng đăng nhập.');

    const updated = await this.db.withTransaction(async (tx) => {
      const row = await tx.queryOne<AppointmentRow>(
        `SELECT * FROM [Appointments] WHERE [Id] = @Id AND [IsDeleted] = 0`,
        { Id: appointmentId },
      );
      if (!row) throw new NotFoundException('Appointment', appointmentId);
      if (normalizeGuid(row.CustomerId) !== normalizeGuid(actor.userId!)) {
        throw new ForbiddenException('Bạn chỉ có thể hủy lịch hẹn của chính mình.');
      }
      if (!canTransitionAppointment(row.Status, 'Cancelled')) {
        throw new BusinessRuleException(
          'APPOINTMENT_CANNOT_CANCEL',
          `Không thể hủy lịch hẹn ở trạng thái '${row.Status}'.`,
        );
      }

      const now = new Date();
      const cancelReason = reason?.trim() || 'Khách hàng chủ động hủy lịch hẹn';
      await tx.execute(
        `UPDATE [Appointments]
         SET [Status] = 'Cancelled', [CancelReason] = @Reason, [UpdatedAtUtc] = @Now
         WHERE [Id] = @Id`,
        { Reason: cancelReason.slice(0, 400), Now: now, Id: appointmentId },
      );

      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.AppointmentCancelledV1,
        producer: 'AUTO360.Appointment.API',
        correlationId,
        appointmentId: normalizeGuid(row.Id),
        appointmentCode: row.AppointmentCode,
        customerId: normalizeGuid(row.CustomerId),
        reason: cancelReason,
      });

      return this.mapAppointment({
        ...row,
        Status: 'Cancelled',
        CancelReason: cancelReason,
        UpdatedAtUtc: now,
      });
    });

    return updated;
  }

  async getAllScoped(
    actor: CurrentUser,
    showroomId?: string,
    status?: string,
    page = 1,
    pageSize = 20,
  ): Promise<PagedResult<AppointmentDto>> {
    const p = Math.max(1, Number.isFinite(page) ? page : 1);
    const ps = Math.min(100, Math.max(1, Number.isFinite(pageSize) ? pageSize : 20));
    const offset = (p - 1) * ps;

    const where: string[] = [`[IsDeleted] = 0`];
    const params: SqlParams = {};

    const canSeeAll =
      actor.hasPermission(PermissionCodes.SystemAllShowrooms) || actor.hasRole(RoleNames.SuperAdmin);
    if (!canSeeAll) {
      if (actor.assignedShowroomIds.length === 0) {
        return createPagedResult([], p, ps, 0);
      }
      const ph = actor.assignedShowroomIds.map((id, i) => {
        params[`Sr${i}`] = id;
        return `@Sr${i}`;
      });
      where.push(`[ShowroomId] IN (${ph.join(', ')})`);
    }

    if (showroomId && showroomId.trim()) {
      if (!isUuid(showroomId)) return createPagedResult([], p, ps, 0);
      params.ShowroomId = showroomId.trim();
      where.push(`[ShowroomId] = @ShowroomId`);
    }

    if (status && status.trim()) {
      params.Status = status.trim();
      where.push(`[Status] = @Status`);
    }

    const whereSql = where.join(' AND ');
    const countRow = await this.db.queryOne<{ total: number }>(
      `SELECT COUNT(*) AS total FROM [Appointments] WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRow?.total ?? 0);

    const rows = await this.db.query<AppointmentRow>(
      `SELECT * FROM [Appointments]
       WHERE ${whereSql}
       ORDER BY [ScheduledDate] DESC, [CreatedAtUtc] DESC
       OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY`,
      { ...params, Offset: offset, PageSize: ps },
    );

    return createPagedResult(
      rows.map((r) => this.mapAppointment(r)),
      p,
      ps,
      total,
    );
  }

  async updateAppointmentStatus(
    appointmentId: string,
    body: unknown,
    actor: CurrentUser,
    correlationId: string,
  ): Promise<AppointmentDto> {
    if (!isUuid(appointmentId)) throw new NotFoundException('Appointment', appointmentId);
    const req = parseOrThrow(updateAppointmentStatusSchema, body);

    const updated = await this.db.withTransaction(async (tx) => {
      const row = await tx.queryOne<AppointmentRow>(
        `SELECT * FROM [Appointments] WHERE [Id] = @Id AND [IsDeleted] = 0`,
        { Id: appointmentId },
      );
      if (!row) throw new NotFoundException('Appointment', appointmentId);

      const canSeeAll =
        actor.hasPermission(PermissionCodes.SystemAllShowrooms) || actor.hasRole(RoleNames.SuperAdmin);
      if (!canSeeAll && !actor.assignedShowroomIds.includes(normalizeGuid(row.ShowroomId))) {
        throw new ForbiddenException('Bạn không thuộc phạm vi chi nhánh của lịch hẹn này.');
      }

      if (!canTransitionAppointment(row.Status, req.status)) {
        throw new BusinessRuleException(
          'INVALID_APPOINTMENT_TRANSITION',
          `Không thể chuyển trạng thái lịch hẹn từ '${row.Status}' sang '${req.status}'.`,
        );
      }

      const now = new Date();
      const staffName = req.assignedStaffName?.trim() || actor.fullName || actor.email || row.AssignedStaffName;
      const staffNotes = req.staffNotes !== undefined ? req.staffNotes : row.StaffNotes;
      const cancelReason = req.status === 'Cancelled' ? (req.cancelReason?.trim() || 'Showroom hủy lịch hẹn') : row.CancelReason;

      await tx.execute(
        `UPDATE [Appointments]
         SET [Status] = @Status,
             [AssignedStaffId] = COALESCE(@StaffId, [AssignedStaffId]),
             [AssignedStaffName] = @StaffName,
             [StaffNotes] = @StaffNotes,
             [CancelReason] = @CancelReason,
             [UpdatedAtUtc] = @Now
         WHERE [Id] = @Id`,
        {
          Status: req.status,
          StaffId: actor.userId,
          StaffName: staffName || null,
          StaffNotes: staffNotes || null,
          CancelReason: cancelReason || null,
          Now: now,
          Id: appointmentId,
        },
      );

      if (req.status === 'Confirmed') {
        await tx.enqueueOutbox({
          eventType: EventRoutingKeys.AppointmentConfirmedV1,
          producer: 'AUTO360.Appointment.API',
          correlationId,
          appointmentId: normalizeGuid(row.Id),
          appointmentCode: row.AppointmentCode,
          customerId: normalizeGuid(row.CustomerId),
          showroomName: row.ShowroomNameSnapshot,
          scheduledDate: toIsoDateOnly(row.ScheduledDate),
          timeSlot: row.TimeSlot,
        });
      } else if (req.status === 'Cancelled') {
        await tx.enqueueOutbox({
          eventType: EventRoutingKeys.AppointmentCancelledV1,
          producer: 'AUTO360.Appointment.API',
          correlationId,
          appointmentId: normalizeGuid(row.Id),
          appointmentCode: row.AppointmentCode,
          customerId: normalizeGuid(row.CustomerId),
          reason: cancelReason || 'Cancelled',
        });
      }

      return this.mapAppointment({
        ...row,
        Status: req.status,
        AssignedStaffId: actor.userId || row.AssignedStaffId,
        AssignedStaffName: staffName || null,
        StaffNotes: staffNotes || null,
        CancelReason: cancelReason || null,
        UpdatedAtUtc: now,
      });
    });

    if (req.status === 'Confirmed' || req.status === 'Cancelled') {
      void this.dispatchNotification({
        messageId: createUuidV7(),
        userId: updated.customerId,
        category: 'Appointment',
        eventType:
          req.status === 'Confirmed'
            ? EventRoutingKeys.AppointmentConfirmedV1
            : EventRoutingKeys.AppointmentCancelledV1,
        title:
          req.status === 'Confirmed'
            ? `Lịch hẹn ${updated.appointmentCode} đã được xác nhận`
            : `Lịch hẹn ${updated.appointmentCode} đã bị hủy`,
        message:
          req.status === 'Confirmed'
            ? `Showroom ${updated.showroomName} đã xác nhận lịch hẹn ngày ${updated.scheduledDate} (${updated.timeSlot}). Chuyên viên phụ trách: ${updated.assignedStaffName || 'AUTO360'}.`
            : `Lịch hẹn ngày ${updated.scheduledDate} (${updated.timeSlot}) đã hủy. Lý do: ${updated.cancelReason || 'Theo yêu cầu'}.`,
        actionUrl: '/test-drive',
        relatedEntityId: updated.id,
        correlationId,
      });
    }

    return updated;
  }

  async getAllSlotsAdmin(): Promise<AppointmentSlotDto[]> {
    const rows = await this.db.query<{
      Id: string;
      ShowroomId: string;
      ShowroomCodeSnapshot: string;
      ShowroomNameSnapshot: string;
      TimeSlot: string;
      MaxCapacity: number;
      IsActive: boolean;
      DisplayOrder: number;
    }>(
      `SELECT [Id], [ShowroomId], [ShowroomCodeSnapshot], [ShowroomNameSnapshot],
              [TimeSlot], [MaxCapacity], [IsActive], [DisplayOrder]
       FROM [AppointmentSlots]
       ORDER BY [ShowroomCodeSnapshot] ASC, [DisplayOrder] ASC`,
    );
    return rows.map((r) => ({
      id: normalizeGuid(r.Id),
      showroomId: normalizeGuid(r.ShowroomId),
      showroomCode: r.ShowroomCodeSnapshot,
      showroomName: r.ShowroomNameSnapshot,
      timeSlot: r.TimeSlot,
      maxCapacity: Number(r.MaxCapacity),
      bookedCount: 0,
      remainingCapacity: Number(r.MaxCapacity),
      isActive: Boolean(r.IsActive),
      displayOrder: Number(r.DisplayOrder),
    }));
  }

  async createSlot(body: unknown): Promise<AppointmentSlotDto> {
    const req = parseOrThrow(createSlotSchema, body);
    const id = createUuidV7();
    const now = new Date();
    try {
      await this.db.execute(
        `INSERT INTO [AppointmentSlots]
          ([Id], [ShowroomId], [ShowroomCodeSnapshot], [ShowroomNameSnapshot], [TimeSlot], [MaxCapacity], [DisplayOrder], [IsActive], [CreatedAtUtc], [UpdatedAtUtc])
         VALUES
          (@Id, @ShowroomId, @Code, @Name, @TimeSlot, @MaxCapacity, @DisplayOrder, @IsActive, @Now, NULL)`,
        {
          Id: id,
          ShowroomId: req.showroomId,
          Code: req.showroomCode,
          Name: req.showroomName,
          TimeSlot: req.timeSlot,
          MaxCapacity: req.maxCapacity,
          DisplayOrder: req.displayOrder,
          IsActive: req.isActive ? 1 : 0,
          Now: now,
        },
      );
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('SLOT_EXISTS', 'Khung giờ này đã tồn tại tại chi nhánh đã chọn.');
      }
      throw err;
    }

    return {
      id,
      showroomId: normalizeGuid(req.showroomId),
      showroomCode: req.showroomCode,
      showroomName: req.showroomName,
      timeSlot: req.timeSlot,
      maxCapacity: req.maxCapacity,
      bookedCount: 0,
      remainingCapacity: req.maxCapacity,
      isActive: req.isActive,
      displayOrder: req.displayOrder,
    };
  }

  async updateSlot(slotId: string, body: unknown): Promise<AppointmentSlotDto> {
    if (!isUuid(slotId)) throw new NotFoundException('AppointmentSlot', slotId);
    const req = parseOrThrow(updateSlotSchema, body);

    const existing = await this.db.queryOne<{
      Id: string;
      ShowroomId: string;
      ShowroomCodeSnapshot: string;
      ShowroomNameSnapshot: string;
      TimeSlot: string;
      MaxCapacity: number;
      IsActive: boolean;
      DisplayOrder: number;
    }>(`SELECT * FROM [AppointmentSlots] WHERE [Id] = @Id`, { Id: slotId });
    if (!existing) throw new NotFoundException('AppointmentSlot', slotId);

    const maxCap = req.maxCapacity ?? Number(existing.MaxCapacity);
    const active = req.isActive ?? Boolean(existing.IsActive);
    const order = req.displayOrder ?? Number(existing.DisplayOrder);

    await this.db.execute(
      `UPDATE [AppointmentSlots]
       SET [MaxCapacity] = @Cap, [IsActive] = @Active, [DisplayOrder] = @Order, [UpdatedAtUtc] = @Now
       WHERE [Id] = @Id`,
      { Cap: maxCap, Active: active ? 1 : 0, Order: order, Now: new Date(), Id: slotId },
    );

    return {
      id: normalizeGuid(existing.Id),
      showroomId: normalizeGuid(existing.ShowroomId),
      showroomCode: existing.ShowroomCodeSnapshot,
      showroomName: existing.ShowroomNameSnapshot,
      timeSlot: existing.TimeSlot,
      maxCapacity: maxCap,
      bookedCount: 0,
      remainingCapacity: maxCap,
      isActive: active,
      displayOrder: order,
    };
  }

  private async dispatchNotification(payload: {
    messageId: string;
    userId: string;
    category: string;
    eventType: string;
    title: string;
    message: string;
    actionUrl: string;
    relatedEntityId: string;
    correlationId: string;
  }): Promise<void> {
    try {
      await fetch(`${this.config.services.notificationApi}/api/v1/notifications/internal/dispatch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [CORRELATION_HEADER]: payload.correlationId,
          [INTERNAL_SERVICE_HEADER]: this.s2sTokens.createHeaderValue('AUTO360.Appointment.API'),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      // Non-fatal: Outbox still guarantees RabbitMQ delivery when broker is online
    }
  }

  private mapAppointment(r: AppointmentRow): AppointmentDto {
    return {
      id: normalizeGuid(r.Id),
      appointmentCode: r.AppointmentCode,
      customerId: normalizeGuid(r.CustomerId),
      customerName: r.CustomerNameSnapshot,
      customerEmail: r.CustomerEmailSnapshot,
      customerPhone: r.CustomerPhone,
      showroomId: normalizeGuid(r.ShowroomId),
      showroomCode: r.ShowroomCodeSnapshot,
      showroomName: r.ShowroomNameSnapshot,
      appointmentSlotId: normalizeGuid(r.AppointmentSlotId),
      carModelId: normalizeNullableGuid(r.CarModelId),
      modelSlug: r.ModelSlugSnapshot ?? null,
      modelName: r.ModelNameSnapshot ?? null,
      appointmentType: r.AppointmentType,
      scheduledDate: toIsoDateOnly(r.ScheduledDate),
      timeSlot: r.TimeSlot,
      status: r.Status,
      assignedStaffId: normalizeNullableGuid(r.AssignedStaffId),
      assignedStaffName: r.AssignedStaffName ?? null,
      notes: r.Notes ?? null,
      staffNotes: r.StaffNotes ?? null,
      cancelReason: r.CancelReason ?? null,
      createdAtUtc: new Date(r.CreatedAtUtc).toISOString(),
      updatedAtUtc: new Date(r.UpdatedAtUtc).toISOString(),
    };
  }
}
