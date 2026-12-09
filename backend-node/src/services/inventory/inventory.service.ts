import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import {
  BusinessRuleException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ValidationServiceException,
} from '../../common/errors';
import { SQL_DB_TOKEN } from '../../common/http';
import { EventRoutingKeys, type IntegrationEventHandler } from '../../common/messaging';
import { type CurrentUser, PermissionCodes, RoleNames } from '../../common/security';
import { isSqlUniqueViolation, type SqlDbService, type SqlExecutor, type SqlParams } from '../../common/sql';
import { createUuidV7, isUuid, normalizeGuid, normalizeNullableGuid } from '../../common/uuid';

export interface ShowroomDto {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  openingHours: string;
  availableVehicles: number;
}

export interface ShowroomAvailabilityDto {
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  city: string;
  modelSlug: string;
  availableCount: number;
}

export interface InventoryVehicleDto {
  id: string;
  vin: string;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  exteriorColor: string;
  modelYear: number;
  sellingPrice: number;
  status: string;
}

export interface ReservationDto {
  reservationId: string;
  inventoryVehicleId: string;
  vin: string;
  showroomId: string;
  orderId: string;
  customerId: string;
  status: string;
  reservedAtUtc: string;
  expiresAtUtc: string;
}

const VALID_INVENTORY_STATUSES = new Map<string, string>([
  ['available', 'Available'],
  ['reserved', 'Reserved'],
  ['sold', 'Sold'],
  ['intransit', 'InTransit'],
  ['maintenance', 'Maintenance'],
]);

const reserveSchema = z.object({
  orderId: z.string().uuid(),
  showroomId: z.string().uuid(),
  modelSlug: z.string().trim().min(1).max(180),
  carVariantId: z.string().uuid().optional().nullable(),
  preferredInventoryVehicleId: z.string().uuid().optional().nullable(),
  ttlMinutes: z.number().int().min(5).max(60).optional().default(30),
});

const showroomSchema = z.object({
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(3).max(150),
  city: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5).max(300),
  phone: z.string().trim().min(8).max(30),
  openingHours: z.string().trim().min(3).max(120).optional().default('08:30 - 20:00 (Thứ 2 - CN)'),
  isActive: z.boolean().optional().default(true),
});

const stockInVehicleSchema = z.object({
  vin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-HJ-NPR-Z0-9]{11,17}$/, 'Số VIN phải gồm 11-17 ký tự chữ/số hợp lệ (không chứa I, O, Q).'),
  showroomId: z.string().uuid(),
  carVariantId: z.string().uuid().optional().nullable(),
  brandName: z.string().trim().min(1).max(100),
  modelName: z.string().trim().min(1).max(150),
  modelSlug: z.string().trim().min(1).max(180),
  variantName: z.string().trim().min(1).max(150),
  exteriorColor: z.string().trim().min(1).max(100),
  modelYear: z.number().int().min(2000).max(2100).optional().default(2026),
  sellingPrice: z.number().min(0),
});

const updateVehicleStatusSchema = z.object({
  status: z.enum(['Available', 'Maintenance', 'InTransit']),
  note: z.string().trim().max(300).optional().nullable(),
});

interface VehicleRow {
  Id: string;
  Vin: string;
  ShowroomId: string;
  CarVariantId: string | null;
  ModelSlug: string;
  Status: string;
}

interface ReservationWithVehicleRow {
  Id: string;
  InventoryVehicleId: string;
  OrderId: string;
  CustomerId: string;
  Status: string;
  ReservedAtUtc: Date;
  ExpiresAtUtc: Date;
  Vin: string;
  ShowroomId: string;
  VehicleStatus: string;
}

@Injectable()
export class InventoryService implements OnModuleInit, OnModuleDestroy {
  private reaperTimer: NodeJS.Timeout | null = null;

  constructor(@Inject(SQL_DB_TOKEN) private readonly db: SqlDbService) {}

  onModuleInit(): void {
    this.reaperTimer = setInterval(() => {
      void this.releaseExpiredReservations().catch((err) => {
        console.warn('[InventoryReaper] Error releasing expired holds:', err instanceof Error ? err.message : err);
      });
    }, 30_000);
    this.reaperTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.reaperTimer) {
      clearInterval(this.reaperTimer);
      this.reaperTimer = null;
    }
  }

  async getShowrooms(): Promise<ShowroomDto[]> {
    const rows = await this.db.query<{
      Id: string;
      Code: string;
      Name: string;
      City: string;
      Address: string;
      Phone: string;
      OpeningHours: string;
      AvailableVehicles: number;
    }>(`
      SELECT
        s.[Id], s.[Code], s.[Name], s.[City], s.[Address], s.[Phone], s.[OpeningHours],
        (SELECT COUNT(*) FROM [InventoryVehicles] v
         WHERE v.[ShowroomId] = s.[Id] AND v.[IsDeleted] = 0 AND v.[Status] = 'Available') AS AvailableVehicles
      FROM [Showrooms] s
      WHERE s.[IsActive] = 1
      ORDER BY s.[Code] ASC
    `);

    return rows.map((s) => ({
      id: normalizeGuid(s.Id),
      code: s.Code,
      name: s.Name,
      city: s.City,
      address: s.Address,
      phone: s.Phone,
      openingHours: s.OpeningHours,
      availableVehicles: Number(s.AvailableVehicles),
    }));
  }

  async getAvailability(modelSlug?: string, showroomId?: string): Promise<ShowroomAvailabilityDto[]> {
    const where = [`v.[IsDeleted] = 0`, `v.[Status] = 'Available'`, `s.[IsActive] = 1`];
    const params: SqlParams = {};

    if (modelSlug && modelSlug.trim()) {
      params.ModelSlug = modelSlug.trim();
      where.push(`v.[ModelSlug] = @ModelSlug`);
    }
    if (showroomId && showroomId.trim()) {
      if (!isUuid(showroomId)) return [];
      params.ShowroomId = showroomId.trim();
      where.push(`v.[ShowroomId] = @ShowroomId`);
    }

    const rows = await this.db.query<{
      ShowroomId: string;
      Code: string;
      Name: string;
      City: string;
      ModelSlug: string;
      AvailableCount: number;
    }>(
      `SELECT
        v.[ShowroomId], s.[Code], s.[Name], s.[City], v.[ModelSlug], COUNT(*) AS AvailableCount
       FROM [InventoryVehicles] v
       INNER JOIN [Showrooms] s ON s.[Id] = v.[ShowroomId]
       WHERE ${where.join(' AND ')}
       GROUP BY v.[ShowroomId], s.[Code], s.[Name], s.[City], v.[ModelSlug]
       ORDER BY s.[Code] ASC, v.[ModelSlug] ASC`,
      params,
    );

    return rows.map((r) => ({
      showroomId: normalizeGuid(r.ShowroomId),
      showroomCode: r.Code,
      showroomName: r.Name,
      city: r.City,
      modelSlug: r.ModelSlug,
      availableCount: Number(r.AvailableCount),
    }));
  }

  async getVehiclesScoped(
    actor: CurrentUser,
    showroomId?: string,
    status?: string,
  ): Promise<InventoryVehicleDto[]> {
    const where: string[] = [`v.[IsDeleted] = 0`];
    const params: SqlParams = {};

    const canSeeAll =
      actor.hasPermission(PermissionCodes.SystemAllShowrooms) || actor.hasRole(RoleNames.SuperAdmin);
    if (!canSeeAll) {
      if (actor.assignedShowroomIds.length === 0) return [];
      const placeholders = actor.assignedShowroomIds.map((id, i) => {
        params[`AllowedSr${i}`] = id;
        return `@AllowedSr${i}`;
      });
      where.push(`v.[ShowroomId] IN (${placeholders.join(', ')})`);
    }

    if (showroomId && showroomId.trim()) {
      if (!isUuid(showroomId)) return [];
      params.FilterShowroomId = showroomId.trim();
      where.push(`v.[ShowroomId] = @FilterShowroomId`);
    }

    if (status && status.trim()) {
      const trimmed = status.trim();
      const canonical = !/^\d+$/.test(trimmed) ? VALID_INVENTORY_STATUSES.get(trimmed.toLowerCase()) : undefined;
      if (!canonical) {
        throw new BusinessRuleException(
          'INVALID_STATUS_FILTER',
          `Trạng thái lọc kho '${status}' không hợp lệ.`,
        );
      }
      params.Status = canonical;
      where.push(`v.[Status] = @Status`);
    }

    const rows = await this.db.query<{
      Id: string;
      Vin: string;
      ShowroomId: string;
      ShowroomCode: string;
      ShowroomName: string;
      BrandName: string;
      ModelName: string;
      ModelSlug: string;
      VariantName: string;
      ExteriorColor: string;
      ModelYear: number;
      SellingPrice: number;
      Status: string;
    }>(
      `SELECT
        v.[Id], v.[Vin], v.[ShowroomId], s.[Code] AS ShowroomCode, s.[Name] AS ShowroomName,
        v.[BrandName], v.[ModelName], v.[ModelSlug], v.[VariantName],
        v.[ExteriorColor], v.[ModelYear], v.[SellingPrice], v.[Status]
       FROM [InventoryVehicles] v
       INNER JOIN [Showrooms] s ON s.[Id] = v.[ShowroomId]
       WHERE ${where.join(' AND ')}
       ORDER BY s.[Code] ASC, v.[ModelSlug] ASC, v.[Vin] ASC`,
      params,
    );

    return rows.map((v) => ({
      id: normalizeGuid(v.Id),
      vin: v.Vin,
      showroomId: normalizeGuid(v.ShowroomId),
      showroomCode: v.ShowroomCode,
      showroomName: v.ShowroomName,
      brandName: v.BrandName,
      modelName: v.ModelName,
      modelSlug: v.ModelSlug,
      variantName: v.VariantName,
      exteriorColor: v.ExteriorColor,
      modelYear: Number(v.ModelYear),
      sellingPrice: Number(v.SellingPrice),
      status: v.Status,
    }));
  }

  async reserveVehicle(
    body: unknown,
    customerId: string,
    correlationId: string,
  ): Promise<ReservationDto> {
    const parsed = reserveSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const i of parsed.error.issues) {
        const k = i.path.join('.') || 'request';
        (errs[k] ||= []).push(i.message);
      }
      throw new ValidationServiceException(errs);
    }

    const req = parsed.data;
    const normalizedSlug = req.modelSlug.trim();

    try {
      return await this.db.withTransaction(async (tx) => {
        const showroom = await tx.queryOne<{ Id: string }>(
          `SELECT TOP (1) [Id] FROM [Showrooms] WHERE [Id] = @Id AND [IsActive] = 1`,
          { Id: req.showroomId },
        );
        if (!showroom) throw new NotFoundException('Showroom', req.showroomId);

        // Idempotent re-check if this OrderId already holds an Active reservation
        const existing = await this.findActiveReservationByOrder(tx, req.orderId);
        if (existing) {
          if (normalizeGuid(existing.CustomerId) !== normalizeGuid(customerId)) {
            throw new ForbiddenException('Phiếu giữ xe của đơn hàng này thuộc về khách hàng khác.');
          }
          return this.mapReservation(existing);
        }

        const now = new Date();
        let candidate: VehicleRow | null = null;

        if (req.preferredInventoryVehicleId) {
          candidate = await tx.queryOne<VehicleRow>(
            `SELECT TOP (1) [Id], [Vin], [ShowroomId], [CarVariantId], [ModelSlug], [Status]
             FROM [InventoryVehicles] WITH (UPDLOCK, ROWLOCK)
             WHERE [Id] = @Id AND [IsDeleted] = 0`,
            { Id: req.preferredInventoryVehicleId },
          );
          if (!candidate) {
            throw new NotFoundException('InventoryVehicle', req.preferredInventoryVehicleId);
          }
          if (normalizeGuid(candidate.ShowroomId) !== normalizeGuid(req.showroomId)) {
            throw new BusinessRuleException(
              'SHOWROOM_MISMATCH',
              `Xe VIN '${candidate.Vin}' không thuộc showroom đã chọn.`,
            );
          }
          if (candidate.ModelSlug.toLowerCase() !== normalizedSlug.toLowerCase()) {
            throw new BusinessRuleException(
              'MODEL_MISMATCH',
              `Xe VIN '${candidate.Vin}' (${candidate.ModelSlug}) không khớp dòng xe '${normalizedSlug}' của đơn hàng.`,
            );
          }
          if (
            candidate.CarVariantId &&
            req.carVariantId &&
            normalizeGuid(candidate.CarVariantId) !== normalizeGuid(req.carVariantId)
          ) {
            throw new BusinessRuleException(
              'VARIANT_MISMATCH',
              `Xe VIN '${candidate.Vin}' không khớp phiên bản xe của đơn hàng.`,
            );
          }
          if (candidate.Status !== 'Available') {
            throw new ConflictException(
              'VIN_ALREADY_RESERVED',
              `Xe VIN '${candidate.Vin}' hiện không ở trạng thái sẵn kho (trạng thái: ${candidate.Status}).`,
            );
          }
        } else {
          // Concurrent-safe row locking with SQL Server UPDLOCK, READPAST
          candidate = await tx.queryOne<VehicleRow>(
            `SELECT TOP (1) [Id], [Vin], [ShowroomId], [CarVariantId], [ModelSlug], [Status]
             FROM [InventoryVehicles] WITH (UPDLOCK, READPAST)
             WHERE [ShowroomId] = @ShowroomId AND [ModelSlug] = @ModelSlug
               AND [Status] = 'Available' AND [IsDeleted] = 0
             ORDER BY [CreatedAt] ASC`,
            { ShowroomId: req.showroomId, ModelSlug: normalizedSlug },
          );
          if (!candidate) {
            throw new ConflictException(
              'OUT_OF_STOCK',
              `Showroom đã chọn hiện không còn xe sẵn kho cho mẫu '${normalizedSlug}'.`,
            );
          }
        }

        const reservationId = createUuidV7();
        const expiresAt = new Date(now.getTime() + req.ttlMinutes * 60 * 1000);

        await tx.execute(
          `UPDATE [InventoryVehicles] SET [Status] = 'Reserved', [UpdatedAt] = @Now WHERE [Id] = @Id`,
          { Now: now, Id: candidate.Id },
        );

        await tx.execute(
          `INSERT INTO [VehicleReservations]
            ([Id], [InventoryVehicleId], [OrderId], [CustomerId], [Status], [ReservedAtUtc], [ExpiresAtUtc], [ReleasedAtUtc], [ReleaseReason])
           VALUES
            (@Id, @VehicleId, @OrderId, @CustomerId, 'Active', @ReservedAt, @ExpiresAt, NULL, NULL)`,
          {
            Id: reservationId,
            VehicleId: candidate.Id,
            OrderId: req.orderId,
            CustomerId: customerId,
            ReservedAt: now,
            ExpiresAt: expiresAt,
          },
        );

        await tx.execute(
          `INSERT INTO [InventoryTransactions]
            ([InventoryVehicleId], [ShowroomId], [OrderId], [ActorUserId], [TransactionType], [Note], [CorrelationId], [CreatedAtUtc])
           VALUES
            (@VehicleId, @ShowroomId, @OrderId, @ActorId, 'Reserve', @Note, @CorrId, @Now)`,
          {
            VehicleId: candidate.Id,
            ShowroomId: candidate.ShowroomId,
            OrderId: req.orderId,
            ActorId: customerId,
            Note: `Giữ xe VIN ${candidate.Vin} cho đơn hàng ${req.orderId} (TTL ${req.ttlMinutes}p)`,
            CorrId: correlationId,
            Now: now,
          },
        );

        await tx.enqueueOutbox({
          eventType: EventRoutingKeys.VehicleReservedV1,
          producer: 'AUTO360.Inventory.API',
          correlationId,
          orderId: normalizeGuid(req.orderId),
          reservationId,
          inventoryVehicleId: normalizeGuid(candidate.Id),
          vin: candidate.Vin,
          expiresAtUtc: expiresAt.toISOString(),
        });

        return {
          reservationId,
          inventoryVehicleId: normalizeGuid(candidate.Id),
          vin: candidate.Vin,
          showroomId: normalizeGuid(candidate.ShowroomId),
          orderId: normalizeGuid(req.orderId),
          customerId: normalizeGuid(customerId),
          status: 'Active',
          reservedAtUtc: now.toISOString(),
          expiresAtUtc: expiresAt.toISOString(),
        };
      });
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        const winner = await this.findActiveReservationByOrder(this.db, req.orderId);
        if (winner) {
          if (normalizeGuid(winner.CustomerId) !== normalizeGuid(customerId)) {
            throw new ForbiddenException('Phiếu giữ xe của đơn hàng này thuộc về khách hàng khác.');
          }
          return this.mapReservation(winner);
        }
        throw new ConflictException(
          'VIN_ALREADY_RESERVED',
          'Xe VIN vừa được khách hàng khác giữ thành công. Vui lòng chọn xe hoặc chi nhánh khác.',
        );
      }
      throw err;
    }
  }

  async releaseReservation(
    reservationId: string,
    reason: string,
    actor: CurrentUser,
    isInternalServiceCall: boolean,
    allowConvertedRelease: boolean,
    correlationId: string,
  ): Promise<void> {
    if (!isUuid(reservationId)) throw new NotFoundException('VehicleReservation', reservationId);

    await this.db.withTransaction(async (tx) => {
      const r = await this.findReservationById(tx, reservationId);
      if (!r) throw new NotFoundException('VehicleReservation', reservationId);

      this.ensureReservationAccess(r, actor, isInternalServiceCall);

      if (r.Status === 'Released' || r.Status === 'Expired') return;
      if (r.Status === 'Converted' && !allowConvertedRelease) {
        throw new BusinessRuleException(
          'RESERVATION_ALREADY_CONVERTED',
          'Xe đã được xác nhận bán, không thể giải phóng giữ chỗ thông thường.',
        );
      }

      const now = new Date();
      const releaseReason = reason && reason.trim() ? reason.trim().slice(0, 250) : 'SAGA_RELEASE';

      await tx.execute(
        `UPDATE [VehicleReservations]
         SET [Status] = 'Released', [ReleasedAtUtc] = @Now, [ReleaseReason] = @Reason
         WHERE [Id] = @Id`,
        { Now: now, Reason: releaseReason, Id: r.Id },
      );

      if (r.VehicleStatus === 'Reserved' || r.VehicleStatus === 'Sold') {
        await tx.execute(
          `UPDATE [InventoryVehicles] SET [Status] = 'Available', [UpdatedAt] = @Now WHERE [Id] = @VehicleId`,
          { Now: now, VehicleId: r.InventoryVehicleId },
        );
      }

      await tx.execute(
        `INSERT INTO [InventoryTransactions]
          ([InventoryVehicleId], [ShowroomId], [OrderId], [ActorUserId], [TransactionType], [Note], [CorrelationId], [CreatedAtUtc])
         VALUES
          (@VehicleId, @ShowroomId, @OrderId, @ActorId, 'Release', @Note, @CorrId, @Now)`,
        {
          VehicleId: r.InventoryVehicleId,
          ShowroomId: r.ShowroomId,
          OrderId: r.OrderId,
          ActorId: actor.userId,
          Note: `Giải phóng xe VIN ${r.Vin}: ${releaseReason}`.slice(0, 400),
          CorrId: correlationId,
          Now: now,
        },
      );

      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.VehicleReleasedV1,
        producer: 'AUTO360.Inventory.API',
        correlationId,
        orderId: normalizeGuid(r.OrderId),
        inventoryVehicleId: normalizeGuid(r.InventoryVehicleId),
        reason: releaseReason,
      });
    });
  }

  async confirmReservationSold(
    reservationId: string,
    actor: CurrentUser,
    isInternalServiceCall: boolean,
    correlationId: string,
  ): Promise<void> {
    if (!isUuid(reservationId)) throw new NotFoundException('VehicleReservation', reservationId);

    await this.db.withTransaction(async (tx) => {
      const r = await this.findReservationById(tx, reservationId);
      if (!r) throw new NotFoundException('VehicleReservation', reservationId);

      this.ensureReservationAccess(r, actor, isInternalServiceCall);

      if (r.Status === 'Converted') return;
      if (r.Status !== 'Active') {
        throw new BusinessRuleException(
          'RESERVATION_NOT_ACTIVE',
          `Không thể xác nhận bán cho phiếu giữ xe ở trạng thái '${r.Status}'.`,
        );
      }

      const now = new Date();
      if (new Date(r.ExpiresAtUtc).getTime() <= now.getTime()) {
        throw new BusinessRuleException(
          'RESERVATION_EXPIRED',
          `Phiếu giữ xe VIN '${r.Vin}' đã hết hạn lúc ${new Date(r.ExpiresAtUtc).toISOString()}.`,
        );
      }

      await tx.execute(
        `UPDATE [VehicleReservations] SET [Status] = 'Converted' WHERE [Id] = @Id`,
        { Id: r.Id },
      );
      await tx.execute(
        `UPDATE [InventoryVehicles] SET [Status] = 'Sold', [UpdatedAt] = @Now WHERE [Id] = @VehicleId`,
        { Now: now, VehicleId: r.InventoryVehicleId },
      );

      await tx.execute(
        `INSERT INTO [InventoryTransactions]
          ([InventoryVehicleId], [ShowroomId], [OrderId], [ActorUserId], [TransactionType], [Note], [CorrelationId], [CreatedAtUtc])
         VALUES
          (@VehicleId, @ShowroomId, @OrderId, @ActorId, 'ConfirmSold', @Note, @CorrId, @Now)`,
        {
          VehicleId: r.InventoryVehicleId,
          ShowroomId: r.ShowroomId,
          OrderId: r.OrderId,
          ActorId: actor.userId,
          Note: `Xác nhận phân bổ bán VIN ${r.Vin} sau khi nhận đặt cọc.`,
          CorrId: correlationId,
          Now: now,
        },
      );
    });
  }

  async releaseExpiredReservations(): Promise<number> {
    return this.db.withTransaction(async (tx) => {
      const now = new Date();
      const expired = await tx.query<{
        Id: string;
        InventoryVehicleId: string;
        OrderId: string;
      }>(
        `SELECT TOP (50) [Id], [InventoryVehicleId], [OrderId]
         FROM [VehicleReservations] WITH (UPDLOCK, READPAST)
         WHERE [Status] = 'Active' AND [ExpiresAtUtc] <= @Now
         ORDER BY [ExpiresAtUtc] ASC`,
        { Now: now },
      );

      if (expired.length === 0) return 0;

      for (const r of expired) {
        await tx.execute(
          `UPDATE [VehicleReservations]
           SET [Status] = 'Expired', [ReleasedAtUtc] = @Now, [ReleaseReason] = 'TTL_EXPIRED'
           WHERE [Id] = @Id`,
          { Now: now, Id: r.Id },
        );

        const vehicle = await tx.queryOne<{
          Id: string;
          Vin: string;
          ShowroomId: string;
          Status: string;
        }>(
          `SELECT [Id], [Vin], [ShowroomId], [Status] FROM [InventoryVehicles] WHERE [Id] = @Id`,
          { Id: r.InventoryVehicleId },
        );

        if (vehicle) {
          if (vehicle.Status === 'Reserved') {
            await tx.execute(
              `UPDATE [InventoryVehicles] SET [Status] = 'Available', [UpdatedAt] = @Now WHERE [Id] = @Id`,
              { Now: now, Id: vehicle.Id },
            );
          }
          await tx.execute(
            `INSERT INTO [InventoryTransactions]
              ([InventoryVehicleId], [ShowroomId], [OrderId], [ActorUserId], [TransactionType], [Note], [CorrelationId], [CreatedAtUtc])
             VALUES
              (@VehicleId, @ShowroomId, @OrderId, NULL, 'Expire', @Note, 'inventory-reaper', @Now)`,
            {
              VehicleId: vehicle.Id,
              ShowroomId: vehicle.ShowroomId,
              OrderId: r.OrderId,
              Note: `Hết thời hạn giữ xe (TTL), tự động giải phóng VIN ${vehicle.Vin} về kho.`,
              Now: now,
            },
          );
        }

        await tx.enqueueOutbox({
          eventType: EventRoutingKeys.VehicleReservationExpiredV1,
          producer: 'AUTO360.Inventory.API',
          correlationId: 'inventory-reaper',
          orderId: normalizeGuid(r.OrderId),
          reservationId: normalizeGuid(r.Id),
          inventoryVehicleId: normalizeGuid(r.InventoryVehicleId),
        });
      }

      return expired.length;
    });
  }

  private async findActiveReservationByOrder(
    executor: SqlExecutor,
    orderId: string,
  ): Promise<ReservationWithVehicleRow | null> {
    return executor.queryOne<ReservationWithVehicleRow>(
      `SELECT TOP (1)
         r.[Id], r.[InventoryVehicleId], r.[OrderId], r.[CustomerId], r.[Status],
         r.[ReservedAtUtc], r.[ExpiresAtUtc], v.[Vin], v.[ShowroomId], v.[Status] AS VehicleStatus
       FROM [VehicleReservations] r
       INNER JOIN [InventoryVehicles] v ON v.[Id] = r.[InventoryVehicleId] AND v.[IsDeleted] = 0
       WHERE r.[OrderId] = @OrderId AND r.[Status] = 'Active'`,
      { OrderId: orderId },
    );
  }

  private async findReservationById(
    executor: SqlExecutor,
    id: string,
  ): Promise<ReservationWithVehicleRow | null> {
    return executor.queryOne<ReservationWithVehicleRow>(
      `SELECT TOP (1)
         r.[Id], r.[InventoryVehicleId], r.[OrderId], r.[CustomerId], r.[Status],
         r.[ReservedAtUtc], r.[ExpiresAtUtc], v.[Vin], v.[ShowroomId], v.[Status] AS VehicleStatus
       FROM [VehicleReservations] r
       INNER JOIN [InventoryVehicles] v ON v.[Id] = r.[InventoryVehicleId] AND v.[IsDeleted] = 0
       WHERE r.[Id] = @Id`,
      { Id: id },
    );
  }

  private ensureReservationAccess(
    r: ReservationWithVehicleRow,
    actor: CurrentUser,
    allowCustomerOwner: boolean,
  ): void {
    const isOwner =
      allowCustomerOwner &&
      Boolean(actor.userId) &&
      normalizeNullableGuid(r.CustomerId) === normalizeNullableGuid(actor.userId);
    if (isOwner) return;

    const isStaff =
      actor.hasPermission(PermissionCodes.InventoryManage) ||
      actor.hasPermission(PermissionCodes.OrderApprove) ||
      actor.hasPermission(PermissionCodes.OrderCancel) ||
      actor.hasRole(RoleNames.SuperAdmin);
    if (!isStaff) {
      throw new ForbiddenException('Bạn không có quyền thao tác trên phiếu giữ xe này.');
    }

    const canSeeAll =
      actor.hasPermission(PermissionCodes.SystemAllShowrooms) || actor.hasRole(RoleNames.SuperAdmin);
    if (!canSeeAll && !actor.assignedShowroomIds.includes(normalizeGuid(r.ShowroomId))) {
      throw new ForbiddenException('Bạn không thuộc phạm vi chi nhánh showroom của xe VIN này.');
    }
  }

  private mapReservation(r: ReservationWithVehicleRow): ReservationDto {
    return {
      reservationId: normalizeGuid(r.Id),
      inventoryVehicleId: normalizeGuid(r.InventoryVehicleId),
      vin: r.Vin,
      showroomId: normalizeGuid(r.ShowroomId),
      orderId: normalizeGuid(r.OrderId),
      customerId: normalizeGuid(r.CustomerId),
      status: r.Status,
      reservedAtUtc: new Date(r.ReservedAtUtc).toISOString(),
      expiresAtUtc: new Date(r.ExpiresAtUtc).toISOString(),
    };
  }

  // ==================== ADMIN SHOWROOMS & VIN INVENTORY CRUD ====================
  async getAllShowroomsAdmin() {
    const rows = await this.db.query<{
      Id: string;
      Code: string;
      Name: string;
      City: string;
      Address: string;
      Phone: string;
      OpeningHours: string;
      IsActive: boolean;
      AvailableVehicles: number;
      TotalVehicles: number;
    }>(`
      SELECT
        s.[Id], s.[Code], s.[Name], s.[City], s.[Address], s.[Phone], s.[OpeningHours], s.[IsActive],
        (SELECT COUNT(*) FROM [InventoryVehicles] v WHERE v.[ShowroomId] = s.[Id] AND v.[IsDeleted] = 0 AND v.[Status] = 'Available') AS AvailableVehicles,
        (SELECT COUNT(*) FROM [InventoryVehicles] v WHERE v.[ShowroomId] = s.[Id] AND v.[IsDeleted] = 0) AS TotalVehicles
      FROM [Showrooms] s
      ORDER BY s.[Code] ASC
    `);
    return rows.map((s) => ({
      id: normalizeGuid(s.Id),
      code: s.Code,
      name: s.Name,
      city: s.City,
      address: s.Address,
      phone: s.Phone,
      openingHours: s.OpeningHours,
      isActive: Boolean(s.IsActive),
      availableVehicles: Number(s.AvailableVehicles),
      totalVehicles: Number(s.TotalVehicles),
    }));
  }

  async createShowroom(body: unknown) {
    const parsed = showroomSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const i of parsed.error.issues) (errs[i.path.join('.') || 'request'] ||= []).push(i.message);
      throw new ValidationServiceException(errs);
    }
    const req = parsed.data;
    const code = req.code.trim().toUpperCase();
    const id = createUuidV7();
    try {
      await this.db.execute(
        `INSERT INTO [Showrooms] ([Id], [Code], [Name], [City], [Address], [Phone], [OpeningHours], [IsActive], [CreatedAt])
         VALUES (@Id, @Code, @Name, @City, @Address, @Phone, @Hours, @Active, @Now)`,
        {
          Id: id,
          Code: code,
          Name: req.name,
          City: req.city,
          Address: req.address,
          Phone: req.phone,
          Hours: req.openingHours,
          Active: req.isActive ? 1 : 0,
          Now: new Date(),
        },
      );
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('SHOWROOM_CODE_EXISTS', `Mã showroom '${code}' đã tồn tại.`);
      }
      throw err;
    }
    return {
      id,
      code,
      name: req.name,
      city: req.city,
      address: req.address,
      phone: req.phone,
      openingHours: req.openingHours,
      isActive: req.isActive,
      availableVehicles: 0,
      totalVehicles: 0,
    };
  }

  async updateShowroom(id: string, body: unknown) {
    if (!isUuid(id)) throw new NotFoundException('Showroom', id);
    const parsed = showroomSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const i of parsed.error.issues) (errs[i.path.join('.') || 'request'] ||= []).push(i.message);
      throw new ValidationServiceException(errs);
    }
    const req = parsed.data;
    const code = req.code.trim().toUpperCase();
    const existing = await this.db.queryOne<{ Id: string }>(`SELECT [Id] FROM [Showrooms] WHERE [Id] = @Id`, { Id: id });
    if (!existing) throw new NotFoundException('Showroom', id);

    try {
      await this.db.execute(
        `UPDATE [Showrooms]
         SET [Code] = @Code, [Name] = @Name, [City] = @City, [Address] = @Address,
             [Phone] = @Phone, [OpeningHours] = @Hours, [IsActive] = @Active
         WHERE [Id] = @Id`,
        {
          Id: id,
          Code: code,
          Name: req.name,
          City: req.city,
          Address: req.address,
          Phone: req.phone,
          Hours: req.openingHours,
          Active: req.isActive ? 1 : 0,
        },
      );
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('SHOWROOM_CODE_EXISTS', `Mã showroom '${code}' đã tồn tại.`);
      }
      throw err;
    }

    const all = await this.getAllShowroomsAdmin();
    return all.find((s) => s.id === normalizeGuid(id))!;
  }

  async stockInVehicle(body: unknown, actor: CurrentUser, correlationId: string): Promise<InventoryVehicleDto> {
    const parsed = stockInVehicleSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const i of parsed.error.issues) (errs[i.path.join('.') || 'request'] ||= []).push(i.message);
      throw new ValidationServiceException(errs);
    }
    const req = parsed.data;
    this.ensureShowroomManageScope(req.showroomId, actor);

    const showroom = await this.db.queryOne<{ Id: string; Code: string; Name: string }>(
      `SELECT [Id], [Code], [Name] FROM [Showrooms] WHERE [Id] = @Id`,
      { Id: req.showroomId },
    );
    if (!showroom) throw new NotFoundException('Showroom', req.showroomId);

    const id = createUuidV7();
    const now = new Date();
    try {
      await this.db.withTransaction(async (tx) => {
        await tx.execute(
          `INSERT INTO [InventoryVehicles]
            ([Id], [Vin], [ShowroomId], [CarVariantId], [BrandName], [ModelName], [ModelSlug], [VariantName],
             [ExteriorColor], [ModelYear], [SellingPrice], [Status], [IsDeleted], [CreatedAt], [UpdatedAt])
           VALUES
            (@Id, @Vin, @ShowroomId, @VariantId, @Brand, @Model, @Slug, @Variant,
             @Color, @Year, @Price, 'Available', 0, @Now, NULL)`,
          {
            Id: id,
            Vin: req.vin,
            ShowroomId: req.showroomId,
            VariantId: req.carVariantId ?? null,
            Brand: req.brandName,
            Model: req.modelName,
            Slug: req.modelSlug,
            Variant: req.variantName,
            Color: req.exteriorColor,
            Year: req.modelYear,
            Price: req.sellingPrice,
            Now: now,
          },
        );
        await tx.execute(
          `INSERT INTO [InventoryTransactions]
            ([InventoryVehicleId], [ShowroomId], [OrderId], [ActorUserId], [TransactionType], [Note], [CorrelationId], [CreatedAtUtc])
           VALUES
            (@VehicleId, @ShowroomId, NULL, @ActorId, 'StockIn', @Note, @CorrId, @Now)`,
          {
            VehicleId: id,
            ShowroomId: req.showroomId,
            ActorId: actor.userId,
            Note: `Nhập kho xe VIN ${req.vin} (${req.brandName} ${req.modelName}) tại ${showroom.Name}.`.slice(0, 400),
            CorrId: correlationId,
            Now: now,
          },
        );
      });
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('VIN_EXISTS', `Số khung VIN '${req.vin}' đã tồn tại trong kho.`);
      }
      throw err;
    }

    return {
      id,
      vin: req.vin,
      showroomId: normalizeGuid(showroom.Id),
      showroomCode: showroom.Code,
      showroomName: showroom.Name,
      brandName: req.brandName,
      modelName: req.modelName,
      modelSlug: req.modelSlug,
      variantName: req.variantName,
      exteriorColor: req.exteriorColor,
      modelYear: req.modelYear,
      sellingPrice: req.sellingPrice,
      status: 'Available',
    };
  }

  async updateVehicleStatus(
    vehicleId: string,
    body: unknown,
    actor: CurrentUser,
    correlationId: string,
  ): Promise<{ id: string; status: string }> {
    if (!isUuid(vehicleId)) throw new NotFoundException('InventoryVehicle', vehicleId);
    const parsed = updateVehicleStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationServiceException({ status: ['Trạng thái xe chỉ hỗ trợ Available, Maintenance hoặc InTransit.'] });
    }
    const req = parsed.data;

    await this.db.withTransaction(async (tx) => {
      const existing = await tx.queryOne<{ Id: string; Vin: string; ShowroomId: string; Status: string }>(
        `SELECT [Id], [Vin], [ShowroomId], [Status] FROM [InventoryVehicles] WHERE [Id] = @Id AND [IsDeleted] = 0`,
        { Id: vehicleId },
      );
      if (!existing) throw new NotFoundException('InventoryVehicle', vehicleId);

      this.ensureShowroomManageScope(normalizeGuid(existing.ShowroomId), actor);

      if (existing.Status === 'Reserved' || existing.Status === 'Sold') {
        throw new BusinessRuleException(
          'VIN_LOCKED_BY_ORDER',
          `Không thể sửa trực tiếp trạng thái xe VIN '${existing.Vin}' đang ở trạng thái '${existing.Status}'. Hãy thao tác qua đơn hàng tương ứng.`,
        );
      }

      const now = new Date();
      await tx.execute(
        `UPDATE [InventoryVehicles] SET [Status] = @Status, [UpdatedAt] = @Now WHERE [Id] = @Id`,
        { Status: req.status, Now: now, Id: vehicleId },
      );
      await tx.execute(
        `INSERT INTO [InventoryTransactions]
          ([InventoryVehicleId], [ShowroomId], [OrderId], [ActorUserId], [TransactionType], [Note], [CorrelationId], [CreatedAtUtc])
         VALUES
          (@VehicleId, @ShowroomId, NULL, @ActorId, 'StatusUpdate', @Note, @CorrId, @Now)`,
        {
          VehicleId: vehicleId,
          ShowroomId: existing.ShowroomId,
          ActorId: actor.userId,
          Note: `${req.note || 'Cập nhật trạng thái kho'}: ${existing.Status} -> ${req.status}`.slice(0, 400),
          CorrId: correlationId,
          Now: now,
        },
      );
    });

    return { id: normalizeGuid(vehicleId), status: req.status };
  }

  async deleteVehicle(vehicleId: string, actor: CurrentUser): Promise<void> {
    if (!isUuid(vehicleId)) throw new NotFoundException('InventoryVehicle', vehicleId);
    const existing = await this.db.queryOne<{ Id: string; Vin: string; ShowroomId: string; Status: string }>(
      `SELECT [Id], [Vin], [ShowroomId], [Status] FROM [InventoryVehicles] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: vehicleId },
    );
    if (!existing) throw new NotFoundException('InventoryVehicle', vehicleId);
    this.ensureShowroomManageScope(normalizeGuid(existing.ShowroomId), actor);
    if (existing.Status === 'Reserved' || existing.Status === 'Sold') {
      throw new BusinessRuleException(
        'VIN_LOCKED_BY_ORDER',
        `Không thể xóa xe VIN '${existing.Vin}' đang giữ chỗ hoặc đã bán.`,
      );
    }
    await this.db.execute(
      `UPDATE [InventoryVehicles] SET [IsDeleted] = 1, [UpdatedAt] = @Now WHERE [Id] = @Id`,
      { Now: new Date(), Id: vehicleId },
    );
  }

  private ensureShowroomManageScope(showroomId: string, actor: CurrentUser): void {
    const canSeeAll =
      actor.hasPermission(PermissionCodes.SystemAllShowrooms) || actor.hasRole(RoleNames.SuperAdmin);
    if (!canSeeAll && !actor.assignedShowroomIds.includes(normalizeGuid(showroomId))) {
      throw new ForbiddenException('Bạn không thuộc phạm vi chi nhánh showroom này.');
    }
  }
}

export class OrderConfirmedInventoryHandler implements IntegrationEventHandler {
  readonly eventType = EventRoutingKeys.OrderConfirmedV1;
  readonly consumerName = 'Inventory.OrderConfirmedHandler';

  async handle(tx: SqlExecutor, _messageId: string, payloadJson: string, correlationId: string) {
    const evt = JSON.parse(payloadJson) as {
      orderId?: string;
      OrderId?: string;
      orderCode?: string;
      OrderCode?: string;
    };
    const orderId = evt.orderId || evt.OrderId;
    if (!orderId || !isUuid(orderId)) return;

    const active = await tx.queryOne<{
      Id: string;
      InventoryVehicleId: string;
      Vin: string;
      ShowroomId: string;
    }>(
      `SELECT TOP (1) r.[Id], r.[InventoryVehicleId], v.[Vin], v.[ShowroomId]
       FROM [VehicleReservations] r
       INNER JOIN [InventoryVehicles] v ON v.[Id] = r.[InventoryVehicleId] AND v.[IsDeleted] = 0
       WHERE r.[OrderId] = @OrderId AND r.[Status] = 'Active'`,
      { OrderId: orderId },
    );
    if (!active) return;

    const now = new Date();
    await tx.execute(`UPDATE [VehicleReservations] SET [Status] = 'Converted' WHERE [Id] = @Id`, {
      Id: active.Id,
    });
    await tx.execute(
      `UPDATE [InventoryVehicles] SET [Status] = 'Sold', [UpdatedAt] = @Now WHERE [Id] = @Id`,
      { Now: now, Id: active.InventoryVehicleId },
    );
    await tx.execute(
      `INSERT INTO [InventoryTransactions]
        ([InventoryVehicleId], [ShowroomId], [OrderId], [ActorUserId], [TransactionType], [Note], [CorrelationId], [CreatedAtUtc])
       VALUES
        (@VehicleId, @ShowroomId, @OrderId, NULL, 'ConfirmSold', @Note, @CorrId, @Now)`,
      {
        VehicleId: active.InventoryVehicleId,
        ShowroomId: active.ShowroomId,
        OrderId: orderId,
        Note: `Xác nhận phân bổ bán VIN ${active.Vin} qua sự kiện OrderConfirmedV1 (${evt.orderCode || evt.OrderCode || orderId}).`,
        CorrId: correlationId,
        Now: now,
      },
    );
  }
}

export class OrderCancelledInventoryCompensationHandler implements IntegrationEventHandler {
  readonly eventType = EventRoutingKeys.OrderCancelledV1;
  readonly consumerName = 'Inventory.OrderCancelledCompensationHandler';

  async handle(tx: SqlExecutor, _messageId: string, payloadJson: string, correlationId: string) {
    const evt = JSON.parse(payloadJson) as {
      orderId?: string;
      OrderId?: string;
      orderCode?: string;
      OrderCode?: string;
      reason?: string;
      Reason?: string;
    };
    const orderId = evt.orderId || evt.OrderId;
    if (!orderId || !isUuid(orderId)) return;

    const reasonText = evt.reason || evt.Reason || 'ORDER_CANCELLED';
    const orderCode = evt.orderCode || evt.OrderCode || orderId;
    const rows = await tx.query<{
      Id: string;
      InventoryVehicleId: string;
      Vin: string;
      ShowroomId: string;
      VehicleStatus: string;
    }>(
      `SELECT r.[Id], r.[InventoryVehicleId], v.[Vin], v.[ShowroomId], v.[Status] AS VehicleStatus
       FROM [VehicleReservations] r
       INNER JOIN [InventoryVehicles] v ON v.[Id] = r.[InventoryVehicleId] AND v.[IsDeleted] = 0
       WHERE r.[OrderId] = @OrderId AND r.[Status] IN ('Active', 'Converted')`,
      { OrderId: orderId },
    );

    const now = new Date();
    for (const r of rows) {
      const releaseReason = `ORDER_CANCELLED: ${reasonText}`.slice(0, 250);
      await tx.execute(
        `UPDATE [VehicleReservations]
         SET [Status] = 'Released', [ReleasedAtUtc] = @Now, [ReleaseReason] = @Reason
         WHERE [Id] = @Id`,
        { Now: now, Reason: releaseReason, Id: r.Id },
      );
      if (r.VehicleStatus === 'Reserved' || r.VehicleStatus === 'Sold') {
        await tx.execute(
          `UPDATE [InventoryVehicles] SET [Status] = 'Available', [UpdatedAt] = @Now WHERE [Id] = @Id`,
          { Now: now, Id: r.InventoryVehicleId },
        );
      }
      await tx.execute(
        `INSERT INTO [InventoryTransactions]
          ([InventoryVehicleId], [ShowroomId], [OrderId], [ActorUserId], [TransactionType], [Note], [CorrelationId], [CreatedAtUtc])
         VALUES
          (@VehicleId, @ShowroomId, @OrderId, NULL, 'Release', @Note, @CorrId, @Now)`,
        {
          VehicleId: r.InventoryVehicleId,
          ShowroomId: r.ShowroomId,
          OrderId: orderId,
          Note: `Bù trừ giải phóng VIN ${r.Vin} do OrderCancelledV1 (${orderCode}): ${reasonText}`.slice(0, 400),
          CorrId: correlationId,
          Now: now,
        },
      );
      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.VehicleReleasedV1,
        producer: 'AUTO360.Inventory.API',
        correlationId,
        orderId: normalizeGuid(orderId),
        inventoryVehicleId: normalizeGuid(r.InventoryVehicleId),
        reason: releaseReason,
      });
    }
  }
}
