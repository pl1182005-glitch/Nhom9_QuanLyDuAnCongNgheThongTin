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
import { SERVICE_CONFIG_TOKEN, SQL_DB_TOKEN } from '../../common/http';
import { EventRoutingKeys, type IntegrationEventHandler } from '../../common/messaging';
import { type CurrentUser, PermissionCodes, RoleNames } from '../../common/security';
import type { SqlDbService, SqlExecutor, SqlParams } from '../../common/sql';
import {
  createUuidV7,
  isUuid,
  normalizeGuid,
  normalizeNullableGuid,
  randomHexUpper,
} from '../../common/uuid';
import {
  type ForwardContext,
  type RemotePaymentDto,
  type RemoteReservationDto,
  SalesClients,
} from './sales-clients';

export type OrderStatus =
  | 'PendingDeposit'
  | 'DepositPaid'
  | 'Processing'
  | 'Preparing'
  | 'ReadyForDelivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Refunded';

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PendingDeposit: ['DepositPaid', 'Cancelled'],
  DepositPaid: ['Processing', 'Cancelled', 'Refunded'],
  Processing: ['Preparing', 'Cancelled', 'Refunded'],
  Preparing: ['ReadyForDelivery', 'Refunded'],
  ReadyForDelivery: ['Delivered', 'Refunded'],
  Delivered: [],
  Cancelled: ['Refunded'],
  Refunded: [],
};

const STATUS_LOOKUP = new Map<string, OrderStatus>(
  (Object.keys(ALLOWED_TRANSITIONS) as OrderStatus[]).map((s) => [s.toLowerCase(), s]),
);

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return (ALLOWED_TRANSITIONS[from] || []).includes(to);
}

export function getAllowedOrderTransitions(from: OrderStatus): OrderStatus[] {
  return ALLOWED_TRANSITIONS[from] || [];
}

export interface SalesLineItemDto {
  optionCode: string;
  groupCode: string;
  optionName: string;
  retailPriceDelta: number;
  effectivePriceDelta: number;
  isIncludedFree: boolean;
  includedByPackageCode: string | null;
}

export interface QuotationDto {
  id: string;
  quotationCode: string;
  customerId: string;
  customerName: string;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  savedConfigurationId: string | null;
  shareCode: string | null;
  carVariantId: string;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  basePrice: number;
  optionsTotal: number;
  packageSavings: number;
  grandTotal: number;
  depositAmount: number;
  notes: string | null;
  expiresAtUtc: string;
  createdAtUtc: string;
  items: SalesLineItemDto[];
}

export interface OrderStatusHistoryDto {
  id: string;
  fromStatus: string;
  toStatus: string;
  reason: string;
  actorName: string;
  changedAtUtc: string;
}

export interface OrderSagaStateDto {
  currentState: string;
  reservationId: string | null;
  paymentId: string | null;
  compensationReason: string | null;
  requiresReconciliation: boolean;
  reconciliationNote: string | null;
  updatedAtUtc: string;
}

export interface OrderDto {
  id: string;
  orderCode: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  quotationId: string | null;
  savedConfigurationId: string | null;
  shareCode: string | null;
  carVariantId: string;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  fulfillmentType: string;
  reservationId: string | null;
  inventoryVehicleId: string | null;
  vin: string | null;
  reservationExpiresAtUtc: string | null;
  paymentId: string | null;
  paymentCode: string | null;
  basePrice: number;
  optionsTotal: number;
  packageSavings: number;
  grandTotal: number;
  depositAmount: number;
  status: string;
  allowedNextStatuses: string[];
  notes: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
  sagaState: OrderSagaStateDto | null;
  items: SalesLineItemDto[];
  history: OrderStatusHistoryDto[];
}

export interface OrderDepositResultDto {
  order: OrderDto;
  payment: RemotePaymentDto;
  compensationTriggered: boolean;
}

interface ResolvedPricingSnapshot {
  carVariantId: string;
  savedConfigurationId: string | null;
  shareCode: string | null;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  basePrice: number;
  optionsTotal: number;
  packageSavings: number;
  grandTotal: number;
  depositAmount: number;
  items: SalesLineItemDto[];
}

const ALLOWED_PAYMENT_METHODS = new Set([
  'banktransfersandbox',
  'cardsandbox',
  'ewalletsandbox',
  'showroomcash',
]);

const createQuotationSchema = z
  .object({
    showroomId: z.string().uuid(),
    carVariantId: z.string().uuid().optional().nullable(),
    shareCode: z.string().max(32).optional().nullable(),
    selectedOptionCodes: z.array(z.string()).optional().nullable(),
    notes: z.string().max(600).optional().nullable(),
  })
  .refine(
    (d) => Boolean(d.carVariantId) || Boolean(d.shareCode && d.shareCode.trim()),
    'Phải cung cấp CarVariantId hoặc ShareCode hợp lệ.',
  );

const createOrderSchema = z
  .object({
    showroomId: z.string().uuid(),
    quotationId: z.string().uuid().optional().nullable(),
    carVariantId: z.string().uuid().optional().nullable(),
    shareCode: z.string().max(32).optional().nullable(),
    selectedOptionCodes: z.array(z.string()).optional().nullable(),
    fulfillmentType: z.enum(['InStock', 'MadeToOrder']).optional().default('InStock'),
    allowMadeToOrderFallback: z.boolean().optional().default(false),
    preferredInventoryVehicleId: z.string().uuid().optional().nullable(),
    customerPhone: z.string().max(32).optional().nullable(),
    notes: z.string().max(600).optional().nullable(),
  })
  .refine(
    (d) =>
      Boolean(d.quotationId) ||
      Boolean(d.carVariantId) ||
      Boolean(d.shareCode && d.shareCode.trim()),
    'Phải cung cấp QuotationId, CarVariantId hoặc ShareCode để đặt xe.',
  );

const payDepositSchema = z.object({
  paymentMethod: z
    .string()
    .trim()
    .optional()
    .default('BankTransferSandbox')
    .refine(
      (v) => ALLOWED_PAYMENT_METHODS.has(v.toLowerCase()),
      'PaymentMethod không hợp lệ (hỗ trợ: BankTransferSandbox, CardSandbox, EWalletSandbox, ShowroomCash).',
    ),
  simulateOutcome: z.enum(['Success', 'Fail']).optional().default('Success'),
  idempotencyKey: z.string().optional().nullable(),
});

const updateStatusSchema = z.object({
  status: z.string().trim().min(1).max(32),
  reason: z.string().max(500).optional().nullable(),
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

interface QuotationRow {
  Id: string;
  QuotationCode: string;
  CustomerId: string;
  CustomerNameSnapshot: string;
  CustomerEmailSnapshot: string;
  ShowroomId: string;
  ShowroomCodeSnapshot: string;
  ShowroomNameSnapshot: string;
  SavedConfigurationId: string | null;
  ShareCodeSnapshot: string | null;
  CarVariantId: string;
  BrandNameSnapshot: string;
  ModelNameSnapshot: string;
  ModelSlugSnapshot: string;
  VariantNameSnapshot: string;
  BasePrice: number;
  OptionsTotal: number;
  PackageSavings: number;
  GrandTotal: number;
  DepositAmount: number;
  Notes: string | null;
  ExpiresAtUtc: Date;
  CreatedAtUtc: Date;
}

interface OrderRow {
  Id: string;
  OrderCode: string;
  CustomerId: string;
  CustomerNameSnapshot: string;
  CustomerEmailSnapshot: string;
  CustomerPhone: string | null;
  ShowroomId: string;
  ShowroomCodeSnapshot: string;
  ShowroomNameSnapshot: string;
  QuotationId: string | null;
  SavedConfigurationId: string | null;
  ShareCodeSnapshot: string | null;
  CarVariantId: string;
  BrandNameSnapshot: string;
  ModelNameSnapshot: string;
  ModelSlugSnapshot: string;
  VariantNameSnapshot: string;
  FulfillmentType: string;
  ReservationId: string | null;
  InventoryVehicleId: string | null;
  VinSnapshot: string | null;
  ReservationExpiresAtUtc: Date | null;
  PaymentId: string | null;
  PaymentCodeSnapshot: string | null;
  BasePrice: number;
  OptionsTotal: number;
  PackageSavings: number;
  GrandTotal: number;
  DepositAmount: number;
  Status: OrderStatus;
  Notes: string | null;
  CreatedAtUtc: Date;
  UpdatedAtUtc: Date;
}

interface OrderSagaRow {
  OrderId: string;
  CurrentState: string;
  ReservationId: string | null;
  PaymentId: string | null;
  DepositIdempotencyKey: string | null;
  CompensationReason: string | null;
  RequiresReconciliation: boolean;
  ReconciliationNote: string | null;
  UpdatedAtUtc: Date;
}

interface LineItemRow {
  OptionCode: string;
  GroupCode: string;
  OptionName: string;
  RetailPriceDelta: number;
  EffectivePriceDelta: number;
  IsIncludedFree: boolean;
  IncludedByPackageCode: string | null;
}

interface HistoryRow {
  Id: string;
  FromStatus: string;
  ToStatus: string;
  Reason: string;
  ActorName: string;
  ChangedAtUtc: Date;
}

@Injectable()
export class SalesService {
  constructor(
    @Inject(SQL_DB_TOKEN) private readonly db: SqlDbService,
    @Inject(SERVICE_CONFIG_TOKEN) private readonly config: ServiceConfig,
    private readonly clients: SalesClients,
  ) {}

  async createQuotation(
    body: unknown,
    actor: CurrentUser,
    ctx: ForwardContext,
  ): Promise<QuotationDto> {
    const req = parseOrThrow(createQuotationSchema, body);
    const customerId = this.requireUserId(actor);
    const customerName = actor.fullName || actor.email || 'AUTO360 Member';
    const customerEmail = actor.email || 'customer@auto360.local';

    const showroom = await this.resolveShowroom(req.showroomId, ctx);
    const pricing = await this.resolveAuthoritativePricing(
      req.carVariantId ?? null,
      req.shareCode ?? null,
      req.selectedOptionCodes ?? null,
      ctx,
    );
    if (pricing.basePrice <= 0 || pricing.depositAmount <= 0) {
      throw new BusinessRuleException(
        'PRICE_NOT_PUBLISHED',
        'Phiên bản xe này chưa có giá bán hoặc mức đặt cọc xác nhận. Vui lòng liên hệ showroom hoặc đặt lịch lái thử để được tư vấn.',
      );
    }

    return this.db.withTransaction(async (tx) => {
      const now = new Date();
      const id = createUuidV7();
      const quotationCode = `QT-${formatYmdUtc(now)}-${randomHexUpper(10)}`;
      const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const notes = req.notes && req.notes.trim() ? req.notes.trim() : null;

      await tx.execute(
        `INSERT INTO [Quotations]
          ([Id], [QuotationCode], [CustomerId], [CustomerNameSnapshot], [CustomerEmailSnapshot],
           [ShowroomId], [ShowroomCodeSnapshot], [ShowroomNameSnapshot], [SavedConfigurationId], [ShareCodeSnapshot],
           [CarVariantId], [BrandNameSnapshot], [ModelNameSnapshot], [ModelSlugSnapshot], [VariantNameSnapshot],
           [BasePrice], [OptionsTotal], [PackageSavings], [GrandTotal], [DepositAmount],
           [Notes], [ExpiresAtUtc], [CreatedAtUtc], [IsDeleted])
         VALUES
          (@Id, @Code, @CustomerId, @CustomerName, @CustomerEmail,
           @ShowroomId, @ShowroomCode, @ShowroomName, @SavedConfigId, @ShareCode,
           @VariantId, @BrandName, @ModelName, @ModelSlug, @VariantName,
           @BasePrice, @OptionsTotal, @PackageSavings, @GrandTotal, @DepositAmount,
           @Notes, @ExpiresAt, @CreatedAt, 0)`,
        {
          Id: id,
          Code: quotationCode,
          CustomerId: customerId,
          CustomerName: customerName,
          CustomerEmail: customerEmail,
          ShowroomId: showroom.id,
          ShowroomCode: showroom.code,
          ShowroomName: showroom.name,
          SavedConfigId: pricing.savedConfigurationId,
          ShareCode: pricing.shareCode,
          VariantId: pricing.carVariantId,
          BrandName: pricing.brandName,
          ModelName: pricing.modelName,
          ModelSlug: pricing.modelSlug,
          VariantName: pricing.variantName,
          BasePrice: pricing.basePrice,
          OptionsTotal: pricing.optionsTotal,
          PackageSavings: pricing.packageSavings,
          GrandTotal: pricing.grandTotal,
          DepositAmount: pricing.depositAmount,
          Notes: notes,
          ExpiresAt: expiresAt,
          CreatedAt: now,
        },
      );

      for (const item of pricing.items) {
        await tx.execute(
          `INSERT INTO [QuotationItems]
            ([Id], [QuotationId], [OptionCode], [GroupCode], [OptionName],
             [RetailPriceDelta], [EffectivePriceDelta], [IsIncludedFree], [IncludedByPackageCode])
           VALUES
            (@Id, @QuotationId, @OptionCode, @GroupCode, @OptionName,
             @Retail, @Effective, @IsFree, @IncludedBy)`,
          {
            Id: createUuidV7(),
            QuotationId: id,
            OptionCode: item.optionCode,
            GroupCode: item.groupCode,
            OptionName: item.optionName,
            Retail: item.retailPriceDelta,
            Effective: item.effectivePriceDelta,
            IsFree: item.isIncludedFree ? 1 : 0,
            IncludedBy: item.includedByPackageCode,
          },
        );
      }

      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.QuotationCreatedV1,
        producer: 'AUTO360.Sales.API',
        correlationId: ctx.correlationId,
        quotationId: id,
        quotationCode,
        customerId: normalizeGuid(customerId),
        showroomId: normalizeGuid(showroom.id),
        carVariantId: normalizeGuid(pricing.carVariantId),
        grandTotal: pricing.grandTotal,
        requiredDeposit: pricing.depositAmount,
      });

      return {
        id,
        quotationCode,
        customerId: normalizeGuid(customerId),
        customerName,
        showroomId: normalizeGuid(showroom.id),
        showroomCode: showroom.code,
        showroomName: showroom.name,
        savedConfigurationId: pricing.savedConfigurationId,
        shareCode: pricing.shareCode,
        carVariantId: normalizeGuid(pricing.carVariantId),
        brandName: pricing.brandName,
        modelName: pricing.modelName,
        modelSlug: pricing.modelSlug,
        variantName: pricing.variantName,
        basePrice: pricing.basePrice,
        optionsTotal: pricing.optionsTotal,
        packageSavings: pricing.packageSavings,
        grandTotal: pricing.grandTotal,
        depositAmount: pricing.depositAmount,
        notes,
        expiresAtUtc: expiresAt.toISOString(),
        createdAtUtc: now.toISOString(),
        items: pricing.items,
      };
    });
  }

  async getMyQuotations(customerId: string): Promise<QuotationDto[]> {
    const rows = await this.db.query<QuotationRow>(
      `SELECT TOP (50) * FROM [Quotations]
       WHERE [CustomerId] = @CustomerId AND [IsDeleted] = 0
       ORDER BY [CreatedAtUtc] DESC`,
      { CustomerId: customerId },
    );

    const out: QuotationDto[] = [];
    for (const q of rows) {
      const items = await this.db.query<LineItemRow>(
        `SELECT [OptionCode], [GroupCode], [OptionName], [RetailPriceDelta], [EffectivePriceDelta],
                [IsIncludedFree], [IncludedByPackageCode]
         FROM [QuotationItems] WHERE [QuotationId] = @Id`,
        { Id: q.Id },
      );
      out.push({
        id: normalizeGuid(q.Id),
        quotationCode: q.QuotationCode,
        customerId: normalizeGuid(q.CustomerId),
        customerName: q.CustomerNameSnapshot,
        showroomId: normalizeGuid(q.ShowroomId),
        showroomCode: q.ShowroomCodeSnapshot,
        showroomName: q.ShowroomNameSnapshot,
        savedConfigurationId: normalizeNullableGuid(q.SavedConfigurationId),
        shareCode: q.ShareCodeSnapshot ?? null,
        carVariantId: normalizeGuid(q.CarVariantId),
        brandName: q.BrandNameSnapshot,
        modelName: q.ModelNameSnapshot,
        modelSlug: q.ModelSlugSnapshot,
        variantName: q.VariantNameSnapshot,
        basePrice: Number(q.BasePrice),
        optionsTotal: Number(q.OptionsTotal),
        packageSavings: Number(q.PackageSavings),
        grandTotal: Number(q.GrandTotal),
        depositAmount: Number(q.DepositAmount),
        notes: q.Notes ?? null,
        expiresAtUtc: new Date(q.ExpiresAtUtc).toISOString(),
        createdAtUtc: new Date(q.CreatedAtUtc).toISOString(),
        items: items.map(this.mapLineItem),
      });
    }
    return out;
  }

  async getQuotationsScoped(
    actor: CurrentUser,
    showroomId?: string,
    page = 1,
    pageSize = 20,
  ): Promise<PagedResult<QuotationDto>> {
    const p = Math.max(1, Number.isFinite(page) ? page : 1);
    const ps = Math.min(100, Math.max(1, Number.isFinite(pageSize) ? pageSize : 20));
    const offset = (p - 1) * ps;

    const where = [`[IsDeleted] = 0`];
    const params: SqlParams = {};

    if (!this.hasGlobalShowroomAccess(actor)) {
      if (actor.assignedShowroomIds.length === 0) return createPagedResult([], p, ps, 0);
      const ph = actor.assignedShowroomIds.map((id, i) => {
        params[`AllowedSr${i}`] = id;
        return `@AllowedSr${i}`;
      });
      where.push(`[ShowroomId] IN (${ph.join(', ')})`);
    }
    if (showroomId && showroomId.trim()) {
      if (!isUuid(showroomId)) return createPagedResult([], p, ps, 0);
      params.FilterSr = showroomId.trim();
      where.push(`[ShowroomId] = @FilterSr`);
    }

    const whereSql = where.join(' AND ');
    const countRow = await this.db.queryOne<{ total: number }>(
      `SELECT COUNT(*) AS total FROM [Quotations] WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRow?.total ?? 0);

    const rows = await this.db.query<QuotationRow>(
      `SELECT * FROM [Quotations] WHERE ${whereSql}
       ORDER BY [CreatedAtUtc] DESC
       OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY`,
      { ...params, Offset: offset, PageSize: ps },
    );

    const items: QuotationDto[] = [];
    for (const q of rows) {
      const lineItems = await this.db.query<LineItemRow>(
        `SELECT [OptionCode], [GroupCode], [OptionName], [RetailPriceDelta], [EffectivePriceDelta],
                [IsIncludedFree], [IncludedByPackageCode]
         FROM [QuotationItems] WHERE [QuotationId] = @Id`,
        { Id: q.Id },
      );
      items.push({
        id: normalizeGuid(q.Id),
        quotationCode: q.QuotationCode,
        customerId: normalizeGuid(q.CustomerId),
        customerName: q.CustomerNameSnapshot,
        showroomId: normalizeGuid(q.ShowroomId),
        showroomCode: q.ShowroomCodeSnapshot,
        showroomName: q.ShowroomNameSnapshot,
        savedConfigurationId: normalizeNullableGuid(q.SavedConfigurationId),
        shareCode: q.ShareCodeSnapshot ?? null,
        carVariantId: normalizeGuid(q.CarVariantId),
        brandName: q.BrandNameSnapshot,
        modelName: q.ModelNameSnapshot,
        modelSlug: q.ModelSlugSnapshot,
        variantName: q.VariantNameSnapshot,
        basePrice: Number(q.BasePrice),
        optionsTotal: Number(q.OptionsTotal),
        packageSavings: Number(q.PackageSavings),
        grandTotal: Number(q.GrandTotal),
        depositAmount: Number(q.DepositAmount),
        notes: q.Notes ?? null,
        expiresAtUtc: new Date(q.ExpiresAtUtc).toISOString(),
        createdAtUtc: new Date(q.CreatedAtUtc).toISOString(),
        items: lineItems.map(this.mapLineItem),
      });
    }
    return createPagedResult(items, p, ps, total);
  }

  async getSalesReportSummary(actor: CurrentUser, showroomId?: string) {
    const where = [`[IsDeleted] = 0`];
    const params: SqlParams = {};

    if (!this.hasGlobalShowroomAccess(actor)) {
      if (actor.assignedShowroomIds.length === 0) {
        return {
          totalOrders: 0,
          activeOrders: 0,
          totalQuotations: 0,
          totalOrderValue: 0,
          totalDepositCollected: 0,
          byStatus: [],
          byShowroom: [],
          topModels: [],
        };
      }
      const ph = actor.assignedShowroomIds.map((id, i) => {
        params[`AllowedSr${i}`] = id;
        return `@AllowedSr${i}`;
      });
      where.push(`[ShowroomId] IN (${ph.join(', ')})`);
    }
    if (showroomId && showroomId.trim() && isUuid(showroomId)) {
      params.FilterSr = showroomId.trim();
      where.push(`[ShowroomId] = @FilterSr`);
    }

    const whereSql = where.join(' AND ');
    const [kpi, qCount, byStatus, byShowroom, topModels] = await Promise.all([
      this.db.queryOne<{
        TotalOrders: number;
        ActiveOrders: number;
        TotalOrderValue: number;
        TotalDepositCollected: number;
      }>(
        `SELECT
          COUNT(*) AS TotalOrders,
          SUM(CASE WHEN [Status] NOT IN ('Cancelled', 'Refunded') THEN 1 ELSE 0 END) AS ActiveOrders,
          COALESCE(SUM(CASE WHEN [Status] NOT IN ('Cancelled', 'Refunded') THEN [GrandTotal] ELSE 0 END), 0) AS TotalOrderValue,
          COALESCE(SUM(CASE WHEN [Status] IN ('DepositPaid', 'Processing', 'Preparing', 'ReadyForDelivery', 'Delivered') THEN [DepositAmount] ELSE 0 END), 0) AS TotalDepositCollected
         FROM [Orders] WHERE ${whereSql}`,
        params,
      ),
      this.db.queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM [Quotations] WHERE ${whereSql}`, params),
      this.db.query<{ Status: string; Count: number; Value: number }>(
        `SELECT [Status], COUNT(*) AS [Count], COALESCE(SUM([GrandTotal]), 0) AS [Value]
         FROM [Orders] WHERE ${whereSql} GROUP BY [Status] ORDER BY [Count] DESC`,
        params,
      ),
      this.db.query<{ ShowroomCode: string; ShowroomName: string; Orders: number; Value: number }>(
        `SELECT [ShowroomCodeSnapshot] AS ShowroomCode, [ShowroomNameSnapshot] AS ShowroomName,
                COUNT(*) AS Orders, COALESCE(SUM(CASE WHEN [Status] NOT IN ('Cancelled', 'Refunded') THEN [GrandTotal] ELSE 0 END), 0) AS [Value]
         FROM [Orders] WHERE ${whereSql}
         GROUP BY [ShowroomCodeSnapshot], [ShowroomNameSnapshot]
         ORDER BY Orders DESC`,
        params,
      ),
      this.db.query<{ BrandName: string; ModelName: string; Orders: number; Value: number }>(
        `SELECT TOP (6) [BrandNameSnapshot] AS BrandName, [ModelNameSnapshot] AS ModelName,
                COUNT(*) AS Orders, COALESCE(SUM([GrandTotal]), 0) AS [Value]
         FROM [Orders] WHERE ${whereSql}
         GROUP BY [BrandNameSnapshot], [ModelNameSnapshot]
         ORDER BY Orders DESC`,
        params,
      ),
    ]);

    return {
      totalOrders: Number(kpi?.TotalOrders ?? 0),
      activeOrders: Number(kpi?.ActiveOrders ?? 0),
      totalQuotations: Number(qCount?.cnt ?? 0),
      totalOrderValue: Number(kpi?.TotalOrderValue ?? 0),
      totalDepositCollected: Number(kpi?.TotalDepositCollected ?? 0),
      byStatus: byStatus.map((s) => ({ status: s.Status, count: Number(s.Count), value: Number(s.Value) })),
      byShowroom: byShowroom.map((s) => ({
        showroomCode: s.ShowroomCode,
        showroomName: s.ShowroomName,
        orders: Number(s.Orders),
        value: Number(s.Value),
      })),
      topModels: topModels.map((m) => ({
        brandName: m.BrandName,
        modelName: m.ModelName,
        orders: Number(m.Orders),
        value: Number(m.Value),
      })),
    };
  }

  async createOrder(body: unknown, actor: CurrentUser, ctx: ForwardContext): Promise<OrderDto> {
    const req = parseOrThrow(createOrderSchema, body);
    const customerId = this.requireUserId(actor);
    const customerName = actor.fullName || actor.email || 'AUTO360 Member';
    const customerEmail = actor.email || 'customer@auto360.local';

    const showroom = await this.resolveShowroom(req.showroomId, ctx);
    const pricing = await this.resolveOrderPricing(req, customerId, ctx);
    if (pricing.basePrice <= 0 || pricing.depositAmount <= 0) {
      throw new BusinessRuleException(
        'PRICE_NOT_PUBLISHED',
        'Phiên bản xe này chưa có giá bán hoặc mức đặt cọc xác nhận. Vui lòng liên hệ showroom hoặc đặt lịch lái thử để được tư vấn.',
      );
    }

    let effectiveFulfillment: 'InStock' | 'MadeToOrder' = req.fulfillmentType;
    const orderId = createUuidV7();
    let reservation: RemoteReservationDto | null = null;
    let fallbackNote: string | null = null;

    if (req.fulfillmentType === 'InStock') {
      const reserveRes = await this.clients.reserveVehicle(
        {
          orderId,
          showroomId: showroom.id,
          modelSlug: pricing.modelSlug,
          carVariantId: pricing.carVariantId,
          preferredInventoryVehicleId: req.preferredInventoryVehicleId ?? null,
        },
        ctx,
      );

      if (reserveRes.succeeded && reserveRes.reservation) {
        reservation = reserveRes.reservation;
      } else if (
        req.allowMadeToOrderFallback &&
        (reserveRes.errorCode || '').toUpperCase() === 'OUT_OF_STOCK'
      ) {
        effectiveFulfillment = 'MadeToOrder';
        fallbackNote =
          'Showroom tạm hết xe sẵn kho; đơn hàng tự động chuyển sang Đặt sản xuất theo cấu hình (MadeToOrder).';
      } else {
        throw new ConflictException(
          reserveRes.errorCode || 'VIN_RESERVATION_FAILED',
          reserveRes.errorMessage || 'Không thể giữ xe sẵn kho tại showroom đã chọn.',
        );
      }
    }

    try {
      return await this.db.withTransaction(async (tx) => {
        const now = new Date();
        const orderCode = `ORD-${formatYmdUtc(now)}-${randomHexUpper(10)}`;
        const notes = req.notes && req.notes.trim() ? req.notes.trim() : fallbackNote;
        const phone = req.customerPhone && req.customerPhone.trim() ? req.customerPhone.trim() : null;
        const resExpires = reservation ? new Date(reservation.expiresAtUtc) : null;

        await tx.execute(
          `INSERT INTO [Orders]
            ([Id], [OrderCode], [CustomerId], [CustomerNameSnapshot], [CustomerEmailSnapshot], [CustomerPhone],
             [ShowroomId], [ShowroomCodeSnapshot], [ShowroomNameSnapshot], [QuotationId], [SavedConfigurationId], [ShareCodeSnapshot],
             [CarVariantId], [BrandNameSnapshot], [ModelNameSnapshot], [ModelSlugSnapshot], [VariantNameSnapshot],
             [FulfillmentType], [ReservationId], [InventoryVehicleId], [VinSnapshot], [ReservationExpiresAtUtc],
             [PaymentId], [PaymentCodeSnapshot], [BasePrice], [OptionsTotal], [PackageSavings], [GrandTotal], [DepositAmount],
             [Status], [Notes], [CreatedAtUtc], [UpdatedAtUtc], [IsDeleted])
           VALUES
            (@Id, @OrderCode, @CustomerId, @CustomerName, @CustomerEmail, @CustomerPhone,
             @ShowroomId, @ShowroomCode, @ShowroomName, @QuotationId, @SavedConfigId, @ShareCode,
             @VariantId, @BrandName, @ModelName, @ModelSlug, @VariantName,
             @FulfillmentType, @ReservationId, @InventoryVehicleId, @VinSnapshot, @ResExpires,
             NULL, NULL, @BasePrice, @OptionsTotal, @PackageSavings, @GrandTotal, @DepositAmount,
             'PendingDeposit', @Notes, @Now, @Now, 0)`,
          {
            Id: orderId,
            OrderCode: orderCode,
            CustomerId: customerId,
            CustomerName: customerName,
            CustomerEmail: customerEmail,
            CustomerPhone: phone,
            ShowroomId: showroom.id,
            ShowroomCode: showroom.code,
            ShowroomName: showroom.name,
            QuotationId: req.quotationId ?? null,
            SavedConfigId: pricing.savedConfigurationId,
            ShareCode: pricing.shareCode,
            VariantId: pricing.carVariantId,
            BrandName: pricing.brandName,
            ModelName: pricing.modelName,
            ModelSlug: pricing.modelSlug,
            VariantName: pricing.variantName,
            FulfillmentType: effectiveFulfillment,
            ReservationId: reservation?.reservationId ?? null,
            InventoryVehicleId: reservation?.inventoryVehicleId ?? null,
            VinSnapshot: reservation?.vin ?? null,
            ResExpires: resExpires,
            BasePrice: pricing.basePrice,
            OptionsTotal: pricing.optionsTotal,
            PackageSavings: pricing.packageSavings,
            GrandTotal: pricing.grandTotal,
            DepositAmount: pricing.depositAmount,
            Notes: notes,
            Now: now,
          },
        );

        for (const item of pricing.items) {
          await tx.execute(
            `INSERT INTO [OrderItems]
              ([Id], [OrderId], [OptionCode], [GroupCode], [OptionName],
               [RetailPriceDelta], [EffectivePriceDelta], [IsIncludedFree], [IncludedByPackageCode])
             VALUES
              (@Id, @OrderId, @OptionCode, @GroupCode, @OptionName,
               @Retail, @Effective, @IsFree, @IncludedBy)`,
            {
              Id: createUuidV7(),
              OrderId: orderId,
              OptionCode: item.optionCode,
              GroupCode: item.groupCode,
              OptionName: item.optionName,
              Retail: item.retailPriceDelta,
              Effective: item.effectivePriceDelta,
              IsFree: item.isIncludedFree ? 1 : 0,
              IncludedBy: item.includedByPackageCode,
            },
          );
        }

        const historyId = createUuidV7();
        const historyReason = reservation
          ? `Tạo đơn hàng và giữ xe VIN ${reservation.vin} tại ${showroom.name} (chờ đặt cọc).`
          : fallbackNote || `Tạo đơn hàng đặt sản xuất (MadeToOrder) tại ${showroom.name} (chờ đặt cọc).`;

        await tx.execute(
          `INSERT INTO [OrderStatusHistories]
            ([Id], [OrderId], [FromStatus], [ToStatus], [Reason], [ActorUserId], [ActorName], [ChangedAtUtc])
           VALUES
            (@Id, @OrderId, 'None', 'PendingDeposit', @Reason, @ActorId, @ActorName, @Now)`,
          {
            Id: historyId,
            OrderId: orderId,
            Reason: historyReason,
            ActorId: customerId,
            ActorName: customerName,
            Now: now,
          },
        );

        await tx.execute(
          `INSERT INTO [OrderSagaStates]
            ([OrderId], [CurrentState], [ReservationId], [PaymentId], [DepositIdempotencyKey],
             [CompensationReason], [RequiresReconciliation], [ReconciliationNote], [UpdatedAtUtc])
           VALUES
            (@OrderId, 'AwaitingDeposit', @ReservationId, NULL, NULL, NULL, 0, NULL, @Now)`,
          {
            OrderId: orderId,
            ReservationId: reservation?.reservationId ?? null,
            Now: now,
          },
        );

        await tx.enqueueOutbox({
          eventType: EventRoutingKeys.OrderCreatedV1,
          producer: 'AUTO360.Sales.API',
          correlationId: ctx.correlationId,
          orderId,
          orderCode,
          customerId: normalizeGuid(customerId),
          showroomId: normalizeGuid(showroom.id),
          carVariantId: normalizeGuid(pricing.carVariantId),
          grandTotal: pricing.grandTotal,
          requiredDeposit: pricing.depositAmount,
        });

        await tx.enqueueOutbox({
          eventType: EventRoutingKeys.PaymentRequestedV1,
          producer: 'AUTO360.Sales.API',
          correlationId: ctx.correlationId,
          orderId,
          orderCode,
          customerId: normalizeGuid(customerId),
          amount: pricing.depositAmount,
        });

        return this.loadOrderDto(tx, orderId);
      });
    } catch (err) {
      let committed = false;
      try {
        const exists = await this.db.queryOne<{ found: number }>(
          `SELECT 1 AS found FROM [Orders] WHERE [Id] = @Id`,
          { Id: orderId },
        );
        committed = Boolean(exists);
      } catch {
        committed = true;
      }

      if (reservation && !committed) {
        try {
          await this.clients.releaseReservation(
            reservation.reservationId,
            'ORDER_PERSIST_FAILED',
            false,
            ctx,
          );
        } catch (compErr) {
          console.error('[Sales] Failed to compensate VIN reservation:', compErr);
        }
      }
      throw err;
    }
  }

  async payOrderDeposit(
    orderId: string,
    body: unknown,
    headerKey: string | undefined,
    actor: CurrentUser,
    ctx: ForwardContext,
  ): Promise<OrderDepositResultDto> {
    if (!isUuid(orderId)) throw new NotFoundException('Order', orderId);
    const req = parseOrThrow(payDepositSchema, body);

    if (!this.config.allowSandboxSimulation) {
      throw new BusinessRuleException(
        'SANDBOX_DISABLED',
        'Thanh toán mô phỏng Sandbox bị vô hiệu hóa trong môi trường Production.',
      );
    }

    const customerId = this.requireUserId(actor);
    const actorName = actor.fullName || actor.email || 'AUTO360 Member';
    const key = (headerKey || req.idempotencyKey || '').trim();
    if (!key || key.length > 100) {
      throw new BusinessRuleException(
        'IDEMPOTENCY_KEY_REQUIRED',
        "Thanh toán đặt cọc yêu cầu header 'Idempotency-Key' hợp lệ (1–100 ký tự).",
      );
    }

    const snapshot = await this.db.queryOne<OrderRow & { DepositIdempotencyKey?: string | null }>(
      `SELECT o.*, s.[DepositIdempotencyKey]
       FROM [Orders] o
       LEFT JOIN [OrderSagaStates] s ON s.[OrderId] = o.[Id]
       WHERE o.[Id] = @Id AND o.[IsDeleted] = 0`,
      { Id: orderId },
    );
    if (!snapshot) throw new NotFoundException('Order', orderId);

    if (normalizeGuid(snapshot.CustomerId) !== normalizeGuid(customerId)) {
      throw new ForbiddenException('Bạn chỉ có thể thanh toán đặt cọc cho đơn hàng của chính mình.');
    }

    // End-to-end idempotent replay if already DepositPaid with this EXACT Idempotency-Key
    if (snapshot.Status === 'DepositPaid' && snapshot.DepositIdempotencyKey === key) {
      const replayedPayment = await this.clients.processDeposit(
        {
          orderId: normalizeGuid(snapshot.Id),
          orderCode: snapshot.OrderCode,
          showroomId: normalizeGuid(snapshot.ShowroomId),
          amount: Number(snapshot.DepositAmount),
          paymentMethod: req.paymentMethod,
          simulateOutcome: req.simulateOutcome,
          idempotencyKey: key,
        },
        ctx,
      );
      const fullOrder = await this.loadOrderDto(this.db, orderId);
      return { order: fullOrder, payment: replayedPayment, compensationTriggered: false };
    }

    if (snapshot.Status !== 'PendingDeposit') {
      throw new BusinessRuleException(
        'ORDER_NOT_PAYABLE',
        `Đơn hàng '${snapshot.OrderCode}' hiện ở trạng thái '${snapshot.Status}', không thể thực hiện đặt cọc.`,
      );
    }

    // Guard against charging customer for an EXPIRED VIN reservation!
    if (
      snapshot.ReservationId &&
      snapshot.ReservationExpiresAtUtc &&
      new Date(snapshot.ReservationExpiresAtUtc).getTime() <= Date.now()
    ) {
      await this.cancelExpiredOrderBeforePayment(snapshot.Id, actorName, customerId, ctx.correlationId);
      try {
        await this.clients.releaseReservation(
          normalizeGuid(snapshot.ReservationId),
          'RESERVATION_TTL_EXPIRED',
          false,
          ctx,
        );
      } catch {
        // Outbox / reaper will reconcile
      }
      throw new BusinessRuleException(
        'RESERVATION_EXPIRED',
        `Phiếu giữ xe VIN '${snapshot.VinSnapshot}' đã hết thời hạn thanh toán cọc. Đơn hàng đã tự động hủy để giải phóng xe.`,
      );
    }

    const payment = await this.clients.processDeposit(
      {
        orderId: normalizeGuid(snapshot.Id),
        orderCode: snapshot.OrderCode,
        showroomId: normalizeGuid(snapshot.ShowroomId),
        amount: Number(snapshot.DepositAmount),
        paymentMethod: req.paymentMethod,
        simulateOutcome: req.simulateOutcome,
        idempotencyKey: key,
      },
      ctx,
    );

    const succeeded = payment.status.toLowerCase() === 'succeeded';
    let compensationTriggered = false;
    let reservationToConfirm: string | null = null;
    let reservationToRelease: string | null = null;
    let releaseReason: string | null = null;

    // INVERTED SAGA ORDER: Commit Sales DB state + Outbox FIRST under UPDLOCK, THEN sync Inventory!
    const updatedOrder = await this.db.withTransaction(async (tx) => {
      const order = await tx.queryOne<OrderRow>(
        `SELECT * FROM [Orders] WITH (UPDLOCK, ROWLOCK) WHERE [Id] = @Id AND [IsDeleted] = 0`,
        { Id: orderId },
      );
      if (!order) throw new NotFoundException('Order', orderId);

      const now = new Date();
      if (succeeded) {
        if (order.Status === 'Cancelled') {
          await tx.execute(
            `UPDATE [OrderSagaStates]
             SET [RequiresReconciliation] = 1, [PaymentId] = @PaymentId,
                 [ReconciliationNote] = @Note, [UpdatedAtUtc] = @Now
             WHERE [OrderId] = @OrderId`,
            {
              PaymentId: payment.id,
              Note: `Thanh toán ${payment.paymentCode} thành công sau khi đơn đã hủy. Cần Kế toán hoàn tiền.`,
              Now: now,
              OrderId: order.Id,
            },
          );
        } else if (
          order.Status === 'DepositPaid' &&
          normalizeNullableGuid(order.PaymentId) !== normalizeGuid(payment.id)
        ) {
          await tx.execute(
            `UPDATE [OrderSagaStates]
             SET [RequiresReconciliation] = 1, [ReconciliationNote] = @Note, [UpdatedAtUtc] = @Now
             WHERE [OrderId] = @OrderId`,
            {
              Note: `Phát hiện giao dịch trùng ${payment.paymentCode} cho đơn đã đặt cọc (${order.PaymentCodeSnapshot}). Cần đối soát hoàn tiền.`,
              Now: now,
              OrderId: order.Id,
            },
          );
        } else if (order.Status === 'PendingDeposit') {
          await tx.execute(
            `UPDATE [Orders]
             SET [Status] = 'DepositPaid', [PaymentId] = @PaymentId, [PaymentCodeSnapshot] = @PaymentCode, [UpdatedAtUtc] = @Now
             WHERE [Id] = @Id`,
            { PaymentId: payment.id, PaymentCode: payment.paymentCode, Now: now, Id: order.Id },
          );
          await tx.execute(
            `UPDATE [OrderSagaStates]
             SET [CurrentState] = 'DepositPaid', [PaymentId] = @PaymentId, [DepositIdempotencyKey] = @Key, [UpdatedAtUtc] = @Now
             WHERE [OrderId] = @OrderId`,
            { PaymentId: payment.id, Key: key, Now: now, OrderId: order.Id },
          );
          await tx.execute(
            `INSERT INTO [OrderStatusHistories]
              ([Id], [OrderId], [FromStatus], [ToStatus], [Reason], [ActorUserId], [ActorName], [ChangedAtUtc])
             VALUES
              (@Id, @OrderId, 'PendingDeposit', 'DepositPaid', @Reason, @ActorId, @ActorName, @Now)`,
            {
              Id: createUuidV7(),
              OrderId: order.Id,
              Reason: `Đặt cọc Sandbox thành công (${payment.paymentCode}, Ref: ${payment.providerTransactionRef}).`,
              ActorId: customerId,
              ActorName: actorName,
              Now: now,
            },
          );
          await tx.enqueueOutbox({
            eventType: EventRoutingKeys.OrderConfirmedV1,
            producer: 'AUTO360.Sales.API',
            correlationId: ctx.correlationId,
            orderId: normalizeGuid(order.Id),
            orderCode: order.OrderCode,
            customerId: normalizeGuid(order.CustomerId),
          });
          reservationToConfirm = normalizeNullableGuid(order.ReservationId);
        }
      } else {
        if (order.Status === 'PendingDeposit') {
          const failReason = payment.failureReason || 'SANDBOX_PAYMENT_FAILED';
          await tx.execute(
            `UPDATE [Orders]
             SET [Status] = 'Cancelled', [PaymentId] = @PaymentId, [PaymentCodeSnapshot] = @PaymentCode, [UpdatedAtUtc] = @Now
             WHERE [Id] = @Id`,
            { PaymentId: payment.id, PaymentCode: payment.paymentCode, Now: now, Id: order.Id },
          );
          await tx.execute(
            `UPDATE [OrderSagaStates]
             SET [CurrentState] = 'CompensatedPaymentFailed', [PaymentId] = @PaymentId,
                 [CompensationReason] = @Reason, [UpdatedAtUtc] = @Now
             WHERE [OrderId] = @OrderId`,
            { PaymentId: payment.id, Reason: failReason.slice(0, 500), Now: now, OrderId: order.Id },
          );
          await tx.execute(
            `INSERT INTO [OrderStatusHistories]
              ([Id], [OrderId], [FromStatus], [ToStatus], [Reason], [ActorUserId], [ActorName], [ChangedAtUtc])
             VALUES
              (@Id, @OrderId, 'PendingDeposit', 'Cancelled', @Reason, @ActorId, @ActorName, @Now)`,
            {
              Id: createUuidV7(),
              OrderId: order.Id,
              Reason: order.VinSnapshot
                ? `Thanh toán đặt cọc thất bại (${failReason}). Saga tự động hủy đơn và giải phóng VIN ${order.VinSnapshot} về kho.`
                : `Thanh toán đặt cọc thất bại (${failReason}). Saga tự động hủy đơn.`,
              ActorId: customerId,
              ActorName: actorName,
              Now: now,
            },
          );
          await tx.enqueueOutbox({
            eventType: EventRoutingKeys.OrderCancelledV1,
            producer: 'AUTO360.Sales.API',
            correlationId: ctx.correlationId,
            orderId: normalizeGuid(order.Id),
            orderCode: order.OrderCode,
            customerId: normalizeGuid(order.CustomerId),
            reason: failReason,
          });
          reservationToRelease = normalizeNullableGuid(order.ReservationId);
          releaseReason = `PAYMENT_FAILED: ${failReason}`;
          compensationTriggered = true;
        }
      }

      return this.loadOrderDto(tx, order.Id);
    });

    // Synchronous Inventory Confirm/Release AFTER Sales DB commit
    if (reservationToConfirm) {
      try {
        await this.clients.confirmReservationSold(reservationToConfirm, ctx);
      } catch {
        await this.db.execute(
          `UPDATE [OrderSagaStates]
           SET [RequiresReconciliation] = 1, [ReconciliationNote] = @Note, [UpdatedAtUtc] = @Now
           WHERE [OrderId] = @OrderId`,
          {
            Note: `Xác nhận trực tiếp VIN Sold thất bại cho phiếu giữ ${reservationToConfirm}; chờ Outbox OrderConfirmedV1 đồng bộ.`,
            Now: new Date(),
            OrderId: orderId,
          },
        );
      }
    } else if (reservationToRelease) {
      try {
        await this.clients.releaseReservation(
          reservationToRelease,
          releaseReason || 'PAYMENT_FAILED',
          false,
          ctx,
        );
      } catch (err) {
        console.warn('[Sales] Direct VIN release failed after Cancelled commit; Outbox will compensate:', err);
      }
    }

    if (updatedOrder.status === 'DepositPaid' || updatedOrder.status === 'Cancelled') {
      void this.clients.dispatchNotification(
        {
          messageId: createUuidV7(),
          userId: updatedOrder.customerId,
          category: updatedOrder.status === 'DepositPaid' ? 'Payment' : 'Order',
          eventType:
            updatedOrder.status === 'DepositPaid'
              ? EventRoutingKeys.OrderConfirmedV1
              : EventRoutingKeys.OrderCancelledV1,
          title:
            updatedOrder.status === 'DepositPaid'
              ? `Đặt cọc thành công đơn ${updatedOrder.orderCode}`
              : `Đơn hàng ${updatedOrder.orderCode} đã hủy`,
          message:
            updatedOrder.status === 'DepositPaid'
              ? `Đơn hàng ${updatedOrder.brandName} ${updatedOrder.modelName} đã ghi nhận tiền cọc${updatedOrder.vin ? ` (VIN ${updatedOrder.vin})` : ''}.`
              : `Thanh toán cọc thất bại; hệ thống đã tự động hủy đơn và giải phóng xe giữ chỗ.`,
          actionUrl: '/orders',
          relatedEntityId: updatedOrder.id,
        },
        ctx.correlationId,
      );
    }

    return { order: updatedOrder, payment, compensationTriggered };
  }

  async cancelMyOrder(
    orderId: string,
    reason: string | undefined,
    actor: CurrentUser,
    ctx: ForwardContext,
  ): Promise<OrderDto> {
    if (!isUuid(orderId)) throw new NotFoundException('Order', orderId);
    const customerId = this.requireUserId(actor);
    const actorName = actor.fullName || actor.email || 'AUTO360 Member';
    const cancelReason =
      reason && reason.trim() ? reason.trim() : 'Khách hàng hủy đơn trước khi đặt cọc.';

    let reservationToRelease: string | null = null;
    const updated = await this.db.withTransaction(async (tx) => {
      const order = await tx.queryOne<OrderRow>(
        `SELECT * FROM [Orders] WITH (UPDLOCK, ROWLOCK) WHERE [Id] = @Id AND [IsDeleted] = 0`,
        { Id: orderId },
      );
      if (!order) throw new NotFoundException('Order', orderId);
      if (normalizeGuid(order.CustomerId) !== normalizeGuid(customerId)) {
        throw new ForbiddenException('Bạn chỉ có thể hủy đơn hàng của chính mình.');
      }
      if (order.Status !== 'PendingDeposit') {
        throw new BusinessRuleException(
          'CANNOT_SELF_CANCEL',
          `Chỉ có thể tự hủy đơn hàng ở trạng thái PendingDeposit (hiện tại: ${order.Status}). Vui lòng liên hệ Showroom.`,
        );
      }

      const now = new Date();
      await tx.execute(
        `UPDATE [Orders] SET [Status] = 'Cancelled', [UpdatedAtUtc] = @Now WHERE [Id] = @Id`,
        { Now: now, Id: order.Id },
      );
      await tx.execute(
        `UPDATE [OrderSagaStates]
         SET [CurrentState] = 'CompensatedCancelled', [CompensationReason] = @Reason, [UpdatedAtUtc] = @Now
         WHERE [OrderId] = @OrderId`,
        { Reason: cancelReason.slice(0, 500), Now: now, OrderId: order.Id },
      );
      await tx.execute(
        `INSERT INTO [OrderStatusHistories]
          ([Id], [OrderId], [FromStatus], [ToStatus], [Reason], [ActorUserId], [ActorName], [ChangedAtUtc])
         VALUES
          (@Id, @OrderId, 'PendingDeposit', 'Cancelled', @Reason, @ActorId, @ActorName, @Now)`,
        {
          Id: createUuidV7(),
          OrderId: order.Id,
          Reason: cancelReason.slice(0, 500),
          ActorId: customerId,
          ActorName: actorName,
          Now: now,
        },
      );
      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.OrderCancelledV1,
        producer: 'AUTO360.Sales.API',
        correlationId: ctx.correlationId,
        orderId: normalizeGuid(order.Id),
        orderCode: order.OrderCode,
        customerId: normalizeGuid(order.CustomerId),
        reason: cancelReason,
      });

      reservationToRelease = normalizeNullableGuid(order.ReservationId);
      return this.loadOrderDto(tx, order.Id);
    });

    if (reservationToRelease) {
      try {
        await this.clients.releaseReservation(
          reservationToRelease,
          `CUSTOMER_CANCELLED: ${cancelReason}`,
          false,
          ctx,
        );
      } catch {
        // Outbox will compensate
      }
    }

    return updated;
  }

  async getMyOrders(customerId: string): Promise<OrderDto[]> {
    const rows = await this.db.query<{ Id: string }>(
      `SELECT TOP (50) [Id] FROM [Orders]
       WHERE [CustomerId] = @CustomerId AND [IsDeleted] = 0
       ORDER BY [CreatedAtUtc] DESC`,
      { CustomerId: customerId },
    );
    const out: OrderDto[] = [];
    for (const r of rows) {
      out.push(await this.loadOrderDto(this.db, r.Id));
    }
    return out;
  }

  async getOrderById(orderId: string, actor: CurrentUser): Promise<OrderDto> {
    if (!isUuid(orderId)) throw new NotFoundException('Order', orderId);
    const order = await this.loadOrderDto(this.db, orderId);

    const isOwner =
      Boolean(actor.userId) && normalizeGuid(order.customerId) === normalizeGuid(actor.userId!);
    if (!isOwner) {
      if (!actor.hasPermission(PermissionCodes.OrderView) && !actor.hasRole(RoleNames.SuperAdmin)) {
        throw new ForbiddenException('Bạn không có quyền xem đơn hàng này.');
      }
      this.ensureBranchScope(order.showroomId, actor);
    }

    return order;
  }

  async getOrdersScoped(
    actor: CurrentUser,
    showroomId?: string,
    status?: string,
    page = 1,
    pageSize = 20,
  ): Promise<PagedResult<OrderDto>> {
    const p = Math.max(1, Number.isFinite(page) ? page : 1);
    const ps = Math.min(100, Math.max(1, Number.isFinite(pageSize) ? pageSize : 20));
    const offset = (p - 1) * ps;

    const where = [`[IsDeleted] = 0`];
    const params: SqlParams = {};

    if (!this.hasGlobalShowroomAccess(actor)) {
      if (actor.assignedShowroomIds.length === 0) return createPagedResult([], p, ps, 0);
      const ph = actor.assignedShowroomIds.map((id, i) => {
        params[`AllowedSr${i}`] = id;
        return `@AllowedSr${i}`;
      });
      where.push(`[ShowroomId] IN (${ph.join(', ')})`);
    }

    if (showroomId && showroomId.trim()) {
      if (!isUuid(showroomId)) return createPagedResult([], p, ps, 0);
      params.FilterSr = showroomId.trim();
      where.push(`[ShowroomId] = @FilterSr`);
    }

    if (status && status.trim()) {
      const trimmed = status.trim();
      const canonical = !/^\d+$/.test(trimmed) ? STATUS_LOOKUP.get(trimmed.toLowerCase()) : undefined;
      if (!canonical) {
        throw new BusinessRuleException(
          'INVALID_STATUS_FILTER',
          `Trạng thái lọc đơn hàng '${status}' không hợp lệ.`,
        );
      }
      params.Status = canonical;
      where.push(`[Status] = @Status`);
    }

    const whereSql = where.join(' AND ');
    const countRow = await this.db.queryOne<{ total: number }>(
      `SELECT COUNT(*) AS total FROM [Orders] WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRow?.total ?? 0);

    const ids = await this.db.query<{ Id: string }>(
      `SELECT [Id] FROM [Orders] WHERE ${whereSql}
       ORDER BY [CreatedAtUtc] DESC
       OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY`,
      { ...params, Offset: offset, PageSize: ps },
    );

    const items: OrderDto[] = [];
    for (const row of ids) {
      items.push(await this.loadOrderDto(this.db, row.Id));
    }
    return createPagedResult(items, p, ps, total);
  }

  async updateOrderStatus(
    orderId: string,
    body: unknown,
    actor: CurrentUser,
    ctx: ForwardContext,
  ): Promise<OrderDto> {
    if (!isUuid(orderId)) throw new NotFoundException('Order', orderId);
    const req = parseOrThrow(updateStatusSchema, body);
    const actorId = this.requireUserId(actor);
    const actorName = actor.fullName || actor.email || 'AUTO360 Staff';

    const trimmed = req.status.trim();
    const targetStatus = !/^\d+$/.test(trimmed) ? STATUS_LOOKUP.get(trimmed.toLowerCase()) : undefined;
    if (!targetStatus) {
      throw new BusinessRuleException(
        'INVALID_ORDER_STATUS',
        `Trạng thái đơn hàng '${req.status}' không hợp lệ.`,
      );
    }

    this.ensureTransitionPermission(targetStatus, actor);

    let reservationToRelease: string | null = null;
    let releaseConverted = false;
    let reservationToConfirm: string | null = null;
    let releaseReason: string | null = null;

    const updated = await this.db.withTransaction(async (tx) => {
      const order = await tx.queryOne<OrderRow>(
        `SELECT * FROM [Orders] WITH (UPDLOCK, ROWLOCK) WHERE [Id] = @Id AND [IsDeleted] = 0`,
        { Id: orderId },
      );
      if (!order) throw new NotFoundException('Order', orderId);

      this.ensureBranchScope(normalizeGuid(order.ShowroomId), actor);

      if (!canTransitionOrder(order.Status, targetStatus)) {
        throw new BusinessRuleException(
          'INVALID_ORDER_TRANSITION',
          `Không thể chuyển đơn hàng '${order.OrderCode}' từ '${order.Status}' sang '${targetStatus}'.`,
        );
      }

      const fromStatus = order.Status;
      const now = new Date();
      const reasonText =
        req.reason && req.reason.trim()
          ? req.reason.trim()
          : `Cập nhật trạng thái đơn từ ${fromStatus} sang ${targetStatus}.`;

      await tx.execute(
        `UPDATE [Orders] SET [Status] = @Status, [UpdatedAtUtc] = @Now WHERE [Id] = @Id`,
        { Status: targetStatus, Now: now, Id: order.Id },
      );

      const nextSagaStep =
        targetStatus === 'DepositPaid'
          ? 'DepositPaid'
          : targetStatus === 'Delivered'
            ? 'Completed'
            : targetStatus === 'Cancelled'
              ? 'CompensatedCancelled'
              : targetStatus === 'Refunded'
                ? 'Refunded'
                : null;

      if (nextSagaStep) {
        await tx.execute(
          `UPDATE [OrderSagaStates]
           SET [CurrentState] = @Step,
               [CompensationReason] = CASE WHEN @Status = 'Cancelled' THEN @Reason ELSE [CompensationReason] END,
               [UpdatedAtUtc] = @Now
           WHERE [OrderId] = @OrderId`,
          { Step: nextSagaStep, Status: targetStatus, Reason: reasonText.slice(0, 500), Now: now, OrderId: order.Id },
        );
      }

      await tx.execute(
        `INSERT INTO [OrderStatusHistories]
          ([Id], [OrderId], [FromStatus], [ToStatus], [Reason], [ActorUserId], [ActorName], [ChangedAtUtc])
         VALUES
          (@Id, @OrderId, @From, @To, @Reason, @ActorId, @ActorName, @Now)`,
        {
          Id: createUuidV7(),
          OrderId: order.Id,
          From: fromStatus,
          To: targetStatus,
          Reason: reasonText.slice(0, 500),
          ActorId: actorId,
          ActorName: actorName,
          Now: now,
        },
      );

      if (targetStatus === 'Cancelled' || targetStatus === 'Refunded') {
        await tx.enqueueOutbox({
          eventType: EventRoutingKeys.OrderCancelledV1,
          producer: 'AUTO360.Sales.API',
          correlationId: ctx.correlationId,
          orderId: normalizeGuid(order.Id),
          orderCode: order.OrderCode,
          customerId: normalizeGuid(order.CustomerId),
          reason: reasonText,
        });
        if (order.ReservationId) {
          reservationToRelease = normalizeGuid(order.ReservationId);
          releaseConverted = fromStatus !== 'PendingDeposit';
          releaseReason = `STAFF_${targetStatus.toUpperCase()}: ${reasonText}`;
        }
      } else if (targetStatus === 'DepositPaid') {
        await tx.enqueueOutbox({
          eventType: EventRoutingKeys.OrderConfirmedV1,
          producer: 'AUTO360.Sales.API',
          correlationId: ctx.correlationId,
          orderId: normalizeGuid(order.Id),
          orderCode: order.OrderCode,
          customerId: normalizeGuid(order.CustomerId),
        });
        reservationToConfirm = normalizeNullableGuid(order.ReservationId);
      }

      return this.loadOrderDto(tx, order.Id);
    });

    if (reservationToRelease) {
      try {
        await this.clients.releaseReservation(
          reservationToRelease,
          releaseReason || 'STAFF_CANCELLED',
          releaseConverted,
          ctx,
        );
      } catch {
        // Outbox will compensate
      }
    } else if (reservationToConfirm) {
      try {
        await this.clients.confirmReservationSold(reservationToConfirm, ctx);
      } catch {
        // Outbox will reconcile
      }
    }

    return updated;
  }

  private async cancelExpiredOrderBeforePayment(
    orderId: string,
    actorName: string,
    actorUserId: string,
    correlationId: string,
  ): Promise<void> {
    await this.db.withTransaction(async (tx) => {
      const order = await tx.queryOne<OrderRow>(
        `SELECT * FROM [Orders] WITH (UPDLOCK, ROWLOCK) WHERE [Id] = @Id AND [IsDeleted] = 0`,
        { Id: orderId },
      );
      if (!order || order.Status !== 'PendingDeposit') return;
      const now = new Date();
      await tx.execute(
        `UPDATE [Orders] SET [Status] = 'Cancelled', [UpdatedAtUtc] = @Now WHERE [Id] = @Id`,
        { Now: now, Id: order.Id },
      );
      await tx.execute(
        `UPDATE [OrderSagaStates]
         SET [CurrentState] = 'CompensatedReservationExpired', [CompensationReason] = 'RESERVATION_TTL_EXPIRED', [UpdatedAtUtc] = @Now
         WHERE [OrderId] = @OrderId`,
        { Now: now, OrderId: order.Id },
      );
      await tx.execute(
        `INSERT INTO [OrderStatusHistories]
          ([Id], [OrderId], [FromStatus], [ToStatus], [Reason], [ActorUserId], [ActorName], [ChangedAtUtc])
         VALUES
          (@Id, @OrderId, 'PendingDeposit', 'Cancelled', N'Phiếu giữ xe đã hết thời hạn thanh toán cọc; đơn tự động hủy trước khi thu cọc.', @ActorId, @ActorName, @Now)`,
        { Id: createUuidV7(), OrderId: order.Id, ActorId: actorUserId, ActorName: actorName, Now: now },
      );
      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.OrderCancelledV1,
        producer: 'AUTO360.Sales.API',
        correlationId,
        orderId: normalizeGuid(order.Id),
        orderCode: order.OrderCode,
        customerId: normalizeGuid(order.CustomerId),
        reason: 'RESERVATION_TTL_EXPIRED',
      });
    });
  }

  private async resolveShowroom(showroomId: string, ctx: ForwardContext) {
    const showrooms = await this.clients.getShowrooms(ctx);
    const found = showrooms.find((s) => normalizeGuid(s.id) === normalizeGuid(showroomId));
    if (!found) throw new NotFoundException('Showroom', showroomId);
    return found;
  }

  private async resolveOrderPricing(
    req: z.infer<typeof createOrderSchema>,
    customerId: string,
    ctx: ForwardContext,
  ): Promise<ResolvedPricingSnapshot> {
    if (req.quotationId) {
      const q = await this.db.queryOne<QuotationRow>(
        `SELECT * FROM [Quotations] WHERE [Id] = @Id AND [IsDeleted] = 0`,
        { Id: req.quotationId },
      );
      if (!q) throw new NotFoundException('Quotation', req.quotationId);
      if (normalizeGuid(q.CustomerId) !== normalizeGuid(customerId)) {
        throw new ForbiddenException('Bạn không thể đặt hàng từ báo giá của khách hàng khác.');
      }
      if (new Date(q.ExpiresAtUtc).getTime() < Date.now()) {
        throw new BusinessRuleException(
          'QUOTATION_EXPIRED',
          'Báo giá đã hết hiệu lực. Vui lòng tạo báo giá mới.',
        );
      }
      const items = await this.db.query<LineItemRow>(
        `SELECT [OptionCode], [GroupCode], [OptionName], [RetailPriceDelta], [EffectivePriceDelta],
                [IsIncludedFree], [IncludedByPackageCode]
         FROM [QuotationItems] WHERE [QuotationId] = @Id`,
        { Id: q.Id },
      );

      return {
        carVariantId: normalizeGuid(q.CarVariantId),
        savedConfigurationId: normalizeNullableGuid(q.SavedConfigurationId),
        shareCode: q.ShareCodeSnapshot ?? null,
        brandName: q.BrandNameSnapshot,
        modelName: q.ModelNameSnapshot,
        modelSlug: q.ModelSlugSnapshot,
        variantName: q.VariantNameSnapshot,
        basePrice: Number(q.BasePrice),
        optionsTotal: Number(q.OptionsTotal),
        packageSavings: Number(q.PackageSavings),
        grandTotal: Number(q.GrandTotal),
        depositAmount: Number(q.DepositAmount),
        items: items.map(this.mapLineItem),
      };
    }

    return this.resolveAuthoritativePricing(
      req.carVariantId ?? null,
      req.shareCode ?? null,
      req.selectedOptionCodes ?? null,
      ctx,
    );
  }

  private async resolveAuthoritativePricing(
    carVariantId: string | null,
    shareCode: string | null,
    selectedOptionCodes: string[] | null,
    ctx: ForwardContext,
  ): Promise<ResolvedPricingSnapshot> {
    if (shareCode && shareCode.trim()) {
      const config = await this.clients.getSavedConfigByShareCode(shareCode, ctx);
      if (!config) throw new NotFoundException('SavedConfiguration', shareCode);

      const codes = config.items.map((i) => i.code);
      const liveEval = await this.clients.evaluateConfiguration(config.carVariantId, codes, ctx);
      if (!liveEval.isValid) {
        throw new BusinessRuleException(
          'CONFIGURATION_OUTDATED',
          'Bản cấu hình đã lưu không còn hợp lệ theo quy tắc trang bị hiện hành. Vui lòng mở lại Studio 3D để cập nhật.',
        );
      }

      return {
        carVariantId: normalizeGuid(config.carVariantId),
        savedConfigurationId: normalizeGuid(config.id),
        shareCode: config.shareCode,
        brandName: config.brandName,
        modelName: config.modelName,
        modelSlug: config.modelSlug,
        variantName: config.variantName,
        basePrice: liveEval.basePrice,
        optionsTotal: liveEval.optionsTotal,
        packageSavings: liveEval.packageSavings,
        grandTotal: liveEval.grandTotal,
        depositAmount: liveEval.depositAmount,
        items: liveEval.items.map((i) => ({
          optionCode: i.code,
          groupCode: i.groupCode,
          optionName: i.name,
          retailPriceDelta: i.retailPriceDelta,
          effectivePriceDelta: i.effectivePriceDelta,
          isIncludedFree: i.isIncludedFree,
          includedByPackageCode: i.includedByPackageCode,
        })),
      };
    }

    if (!carVariantId) {
      throw new BusinessRuleException(
        'VARIANT_OR_SHARECODE_REQUIRED',
        'Phải cung cấp CarVariantId hoặc ShareCode hợp lệ.',
      );
    }

    const variant = await this.clients.getVariant(carVariantId, ctx);
    if (!variant) throw new NotFoundException('CarVariant', carVariantId);

    if (selectedOptionCodes && selectedOptionCodes.length > 0) {
      const evaluated = await this.clients.evaluateConfiguration(variant.id, selectedOptionCodes, ctx);
      if (!evaluated.isValid) {
        throw new BusinessRuleException(
          'CONFIGURATION_INVALID',
          'Cấu hình tùy chọn có xung đột chưa được xử lý. Vui lòng hoàn tất cấu hình hợp lệ trước khi đặt xe.',
        );
      }

      return {
        carVariantId: normalizeGuid(variant.id),
        savedConfigurationId: null,
        shareCode: null,
        brandName: variant.brandName,
        modelName: variant.modelName,
        modelSlug: variant.modelSlug,
        variantName: variant.variantName,
        basePrice: evaluated.basePrice,
        optionsTotal: evaluated.optionsTotal,
        packageSavings: evaluated.packageSavings,
        grandTotal: evaluated.grandTotal,
        depositAmount: evaluated.depositAmount,
        items: evaluated.items.map((i) => ({
          optionCode: i.code,
          groupCode: i.groupCode,
          optionName: i.name,
          retailPriceDelta: i.retailPriceDelta,
          effectivePriceDelta: i.effectivePriceDelta,
          isIncludedFree: i.isIncludedFree,
          includedByPackageCode: i.includedByPackageCode,
        })),
      };
    }

    return {
      carVariantId: normalizeGuid(variant.id),
      savedConfigurationId: null,
      shareCode: null,
      brandName: variant.brandName,
      modelName: variant.modelName,
      modelSlug: variant.modelSlug,
      variantName: variant.variantName,
      basePrice: variant.basePrice,
      optionsTotal: 0,
      packageSavings: 0,
      grandTotal: variant.basePrice,
      depositAmount: variant.depositAmount,
      items: [],
    };
  }

  private async loadOrderDto(executor: SqlExecutor, orderId: string): Promise<OrderDto> {
    const order = await executor.queryOne<OrderRow>(
      `SELECT * FROM [Orders] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: orderId },
    );
    if (!order) throw new NotFoundException('Order', orderId);

    const [items, history, saga] = await Promise.all([
      executor.query<LineItemRow>(
        `SELECT [OptionCode], [GroupCode], [OptionName], [RetailPriceDelta], [EffectivePriceDelta],
                [IsIncludedFree], [IncludedByPackageCode]
         FROM [OrderItems] WHERE [OrderId] = @OrderId`,
        { OrderId: order.Id },
      ),
      executor.query<HistoryRow>(
        `SELECT [Id], [FromStatus], [ToStatus], [Reason], [ActorName], [ChangedAtUtc]
         FROM [OrderStatusHistories] WHERE [OrderId] = @OrderId
         ORDER BY [ChangedAtUtc] DESC`,
        { OrderId: order.Id },
      ),
      executor.queryOne<OrderSagaRow>(
        `SELECT [OrderId], [CurrentState], [ReservationId], [PaymentId], [DepositIdempotencyKey],
                [CompensationReason], [RequiresReconciliation], [ReconciliationNote], [UpdatedAtUtc]
         FROM [OrderSagaStates] WHERE [OrderId] = @OrderId`,
        { OrderId: order.Id },
      ),
    ]);

    return {
      id: normalizeGuid(order.Id),
      orderCode: order.OrderCode,
      customerId: normalizeGuid(order.CustomerId),
      customerName: order.CustomerNameSnapshot,
      customerEmail: order.CustomerEmailSnapshot,
      customerPhone: order.CustomerPhone ?? null,
      showroomId: normalizeGuid(order.ShowroomId),
      showroomCode: order.ShowroomCodeSnapshot,
      showroomName: order.ShowroomNameSnapshot,
      quotationId: normalizeNullableGuid(order.QuotationId),
      savedConfigurationId: normalizeNullableGuid(order.SavedConfigurationId),
      shareCode: order.ShareCodeSnapshot ?? null,
      carVariantId: normalizeGuid(order.CarVariantId),
      brandName: order.BrandNameSnapshot,
      modelName: order.ModelNameSnapshot,
      modelSlug: order.ModelSlugSnapshot,
      variantName: order.VariantNameSnapshot,
      fulfillmentType: order.FulfillmentType,
      reservationId: normalizeNullableGuid(order.ReservationId),
      inventoryVehicleId: normalizeNullableGuid(order.InventoryVehicleId),
      vin: order.VinSnapshot ?? null,
      reservationExpiresAtUtc: order.ReservationExpiresAtUtc
        ? new Date(order.ReservationExpiresAtUtc).toISOString()
        : null,
      paymentId: normalizeNullableGuid(order.PaymentId),
      paymentCode: order.PaymentCodeSnapshot ?? null,
      basePrice: Number(order.BasePrice),
      optionsTotal: Number(order.OptionsTotal),
      packageSavings: Number(order.PackageSavings),
      grandTotal: Number(order.GrandTotal),
      depositAmount: Number(order.DepositAmount),
      status: order.Status,
      allowedNextStatuses: getAllowedOrderTransitions(order.Status),
      notes: order.Notes ?? null,
      createdAtUtc: new Date(order.CreatedAtUtc).toISOString(),
      updatedAtUtc: new Date(order.UpdatedAtUtc).toISOString(),
      sagaState: saga
        ? {
            currentState: saga.CurrentState,
            reservationId: normalizeNullableGuid(saga.ReservationId),
            paymentId: normalizeNullableGuid(saga.PaymentId),
            compensationReason: saga.CompensationReason ?? null,
            requiresReconciliation: Boolean(saga.RequiresReconciliation),
            reconciliationNote: saga.ReconciliationNote ?? null,
            updatedAtUtc: new Date(saga.UpdatedAtUtc).toISOString(),
          }
        : null,
      items: items.map(this.mapLineItem),
      history: history.map((h) => ({
        id: normalizeGuid(h.Id),
        fromStatus: h.FromStatus,
        toStatus: h.ToStatus,
        reason: h.Reason,
        actorName: h.ActorName,
        changedAtUtc: new Date(h.ChangedAtUtc).toISOString(),
      })),
    };
  }

  private mapLineItem = (i: LineItemRow): SalesLineItemDto => ({
    optionCode: i.OptionCode,
    groupCode: i.GroupCode,
    optionName: i.OptionName,
    retailPriceDelta: Number(i.RetailPriceDelta),
    effectivePriceDelta: Number(i.EffectivePriceDelta),
    isIncludedFree: Boolean(i.IsIncludedFree),
    includedByPackageCode: i.IncludedByPackageCode ?? null,
  });

  private requireUserId(actor: CurrentUser): string {
    if (!actor.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    return actor.userId;
  }

  private hasGlobalShowroomAccess(actor: CurrentUser): boolean {
    return (
      actor.hasPermission(PermissionCodes.SystemAllShowrooms) ||
      actor.hasRole(RoleNames.SuperAdmin)
    );
  }

  private ensureBranchScope(showroomId: string, actor: CurrentUser): void {
    if (this.hasGlobalShowroomAccess(actor)) return;
    if (!actor.assignedShowroomIds.includes(normalizeGuid(showroomId))) {
      throw new ForbiddenException('Bạn không có quyền truy cập đơn hàng của chi nhánh showroom này.');
    }
  }

  private ensureTransitionPermission(targetStatus: OrderStatus, actor: CurrentUser): void {
    if (actor.hasRole(RoleNames.SuperAdmin)) return;
    const reqPerm =
      targetStatus === 'Cancelled'
        ? PermissionCodes.OrderCancel
        : targetStatus === 'DepositPaid'
          ? PermissionCodes.PaymentConfirm
          : targetStatus === 'Refunded'
            ? PermissionCodes.PaymentRefund
            : PermissionCodes.OrderApprove;
    if (!actor.hasPermission(reqPerm)) {
      throw new ForbiddenException(
        `Chuyển trạng thái sang '${targetStatus}' yêu cầu quyền '${reqPerm}'.`,
      );
    }
  }
}

// =========================================================================
// Idempotent RabbitMQ Saga Consumers
// =========================================================================

export class PaymentSucceededSagaHandler implements IntegrationEventHandler {
  readonly eventType = EventRoutingKeys.PaymentSucceededV1;
  readonly consumerName = 'Sales.PaymentSucceededSagaHandler';

  async handle(tx: SqlExecutor, _messageId: string, payloadJson: string, correlationId: string) {
    const evt = JSON.parse(payloadJson) as Record<string, unknown>;
    const orderId = String(evt.orderId || evt.OrderId || '');
    const paymentId = String(evt.paymentId || evt.PaymentId || '');
    const customerId = String(evt.customerId || evt.CustomerId || '');
    const amount = Number(evt.amount ?? evt.Amount ?? 0);
    if (!isUuid(orderId) || !isUuid(paymentId)) return;

    const order = await tx.queryOne<OrderRow>(
      `SELECT * FROM [Orders] WITH (UPDLOCK, ROWLOCK) WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: orderId },
    );
    if (!order) return;

    const now = new Date();
    if (normalizeGuid(customerId) !== normalizeGuid(order.CustomerId) || amount !== Number(order.DepositAmount)) {
      await tx.execute(
        `UPDATE [OrderSagaStates]
         SET [RequiresReconciliation] = 1, [ReconciliationNote] = @Note, [UpdatedAtUtc] = @Now
         WHERE [OrderId] = @OrderId`,
        {
          Note: `Cảnh báo sai lệch thanh toán ${paymentId}: expected Amount=${order.DepositAmount}, got Amount=${amount}.`,
          Now: now,
          OrderId: order.Id,
        },
      );
      return;
    }

    if (order.Status === 'Cancelled') {
      const note = `Late PaymentSucceededV1 (${paymentId}, ${amount} VND) arrived after Order was Cancelled. Auto-refund / Accountant reconciliation required.`;
      await tx.execute(
        `UPDATE [OrderSagaStates]
         SET [RequiresReconciliation] = 1, [PaymentId] = @PaymentId, [ReconciliationNote] = @Note, [UpdatedAtUtc] = @Now
         WHERE [OrderId] = @OrderId`,
        { PaymentId: paymentId, Note: note, Now: now, OrderId: order.Id },
      );
      await tx.execute(
        `INSERT INTO [OrderStatusHistories] ([Id], [OrderId], [FromStatus], [ToStatus], [Reason], [ActorName], [ChangedAtUtc])
         VALUES (@Id, @OrderId, 'Cancelled', 'Cancelled', @Note, 'Sales.SagaOrchestrator', @Now)`,
        { Id: createUuidV7(), OrderId: order.Id, Note: note.slice(0, 500), Now: now },
      );
      return;
    }

    if (order.Status === 'PendingDeposit') {
      await tx.execute(
        `UPDATE [Orders] SET [Status] = 'DepositPaid', [PaymentId] = @PaymentId, [UpdatedAtUtc] = @Now WHERE [Id] = @Id`,
        { PaymentId: paymentId, Now: now, Id: order.Id },
      );
      await tx.execute(
        `UPDATE [OrderSagaStates] SET [CurrentState] = 'DepositPaid', [PaymentId] = @PaymentId, [UpdatedAtUtc] = @Now WHERE [OrderId] = @OrderId`,
        { PaymentId: paymentId, Now: now, OrderId: order.Id },
      );
      await tx.execute(
        `INSERT INTO [OrderStatusHistories] ([Id], [OrderId], [FromStatus], [ToStatus], [Reason], [ActorName], [ChangedAtUtc])
         VALUES (@Id, @OrderId, 'PendingDeposit', 'DepositPaid', @Reason, 'Sales.SagaOrchestrator', @Now)`,
        { Id: createUuidV7(), OrderId: order.Id, Reason: `Nhận sự kiện PaymentSucceededV1 (${paymentId}).`, Now: now },
      );
      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.OrderConfirmedV1,
        producer: 'AUTO360.Sales.API',
        correlationId,
        orderId: normalizeGuid(order.Id),
        orderCode: order.OrderCode,
        customerId: normalizeGuid(order.CustomerId),
      });
    }
  }
}

export class PaymentFailedSagaHandler implements IntegrationEventHandler {
  readonly eventType = EventRoutingKeys.PaymentFailedV1;
  readonly consumerName = 'Sales.PaymentFailedSagaHandler';

  async handle(tx: SqlExecutor, _messageId: string, payloadJson: string, correlationId: string) {
    const evt = JSON.parse(payloadJson) as Record<string, unknown>;
    const orderId = String(evt.orderId || evt.OrderId || '');
    const paymentId = String(evt.paymentId || evt.PaymentId || '');
    const customerId = String(evt.customerId || evt.CustomerId || '');
    const reason = String(evt.reason || evt.Reason || 'PAYMENT_FAILED');
    if (!isUuid(orderId) || !isUuid(paymentId)) return;

    const order = await tx.queryOne<OrderRow>(
      `SELECT * FROM [Orders] WITH (UPDLOCK, ROWLOCK) WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: orderId },
    );
    if (!order || order.Status !== 'PendingDeposit') return;
    if (normalizeGuid(customerId) !== normalizeGuid(order.CustomerId)) return;

    const now = new Date();
    await tx.execute(
      `UPDATE [Orders] SET [Status] = 'Cancelled', [PaymentId] = @PaymentId, [UpdatedAtUtc] = @Now WHERE [Id] = @Id`,
      { PaymentId: paymentId, Now: now, Id: order.Id },
    );
    await tx.execute(
      `UPDATE [OrderSagaStates]
       SET [CurrentState] = 'CompensatedPaymentFailed', [PaymentId] = @PaymentId, [CompensationReason] = @Reason, [UpdatedAtUtc] = @Now
       WHERE [OrderId] = @OrderId`,
      { PaymentId: paymentId, Reason: reason.slice(0, 500), Now: now, OrderId: order.Id },
    );
    await tx.execute(
      `INSERT INTO [OrderStatusHistories] ([Id], [OrderId], [FromStatus], [ToStatus], [Reason], [ActorName], [ChangedAtUtc])
       VALUES (@Id, @OrderId, 'PendingDeposit', 'Cancelled', @Reason, 'Sales.SagaOrchestrator', @Now)`,
      { Id: createUuidV7(), OrderId: order.Id, Reason: `Thanh toán thất bại qua sự kiện PaymentFailedV1: ${reason}`.slice(0, 500), Now: now },
    );
    await tx.enqueueOutbox({
      eventType: EventRoutingKeys.OrderCancelledV1,
      producer: 'AUTO360.Sales.API',
      correlationId,
      orderId: normalizeGuid(order.Id),
      orderCode: order.OrderCode,
      customerId: normalizeGuid(order.CustomerId),
      reason,
    });
  }
}

export class PaymentRefundedSagaHandler implements IntegrationEventHandler {
  readonly eventType = EventRoutingKeys.PaymentRefundedV1;
  readonly consumerName = 'Sales.PaymentRefundedSagaHandler';

  async handle(tx: SqlExecutor, _messageId: string, payloadJson: string, correlationId: string) {
    const evt = JSON.parse(payloadJson) as Record<string, unknown>;
    const orderId = String(evt.orderId || evt.OrderId || '');
    const refundId = String(evt.refundId || evt.RefundId || '');
    const amount = Number(evt.amount ?? evt.Amount ?? 0);
    const reason = String(evt.reason || evt.Reason || 'REFUNDED');
    if (!isUuid(orderId)) return;

    const order = await tx.queryOne<OrderRow>(
      `SELECT * FROM [Orders] WITH (UPDLOCK, ROWLOCK) WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: orderId },
    );
    if (!order || order.Status === 'Refunded' || !canTransitionOrder(order.Status, 'Refunded')) return;

    const prev = order.Status;
    const now = new Date();
    await tx.execute(
      `UPDATE [Orders] SET [Status] = 'Refunded', [UpdatedAtUtc] = @Now WHERE [Id] = @Id`,
      { Now: now, Id: order.Id },
    );
    await tx.execute(
      `UPDATE [OrderSagaStates]
       SET [CurrentState] = 'Refunded', [RequiresReconciliation] = 0, [ReconciliationNote] = @Note, [UpdatedAtUtc] = @Now
       WHERE [OrderId] = @OrderId`,
      { Note: `Đã hoàn tiền qua giao dịch ${refundId} (${amount} VND).`, Now: now, OrderId: order.Id },
    );
    await tx.execute(
      `INSERT INTO [OrderStatusHistories] ([Id], [OrderId], [FromStatus], [ToStatus], [Reason], [ActorName], [ChangedAtUtc])
       VALUES (@Id, @OrderId, @Prev, 'Refunded', @Reason, 'Sales.SagaOrchestrator', @Now)`,
      { Id: createUuidV7(), OrderId: order.Id, Prev: prev, Reason: `Hoàn cọc thành công (${amount} VND): ${reason}`.slice(0, 500), Now: now },
    );
    if (order.ReservationId && prev !== 'Cancelled') {
      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.OrderCancelledV1,
        producer: 'AUTO360.Sales.API',
        correlationId,
        orderId: normalizeGuid(order.Id),
        orderCode: order.OrderCode,
        customerId: normalizeGuid(order.CustomerId),
        reason: `PAYMENT_REFUNDED: ${reason}`,
      });
    }
  }
}

export class VehicleReservationExpiredSagaHandler implements IntegrationEventHandler {
  readonly eventType = EventRoutingKeys.VehicleReservationExpiredV1;
  readonly consumerName = 'Sales.VehicleReservationExpiredSagaHandler';

  async handle(tx: SqlExecutor, _messageId: string, payloadJson: string, correlationId: string) {
    const evt = JSON.parse(payloadJson) as Record<string, unknown>;
    const orderId = String(evt.orderId || evt.OrderId || '');
    if (!isUuid(orderId)) return;

    const order = await tx.queryOne<OrderRow>(
      `SELECT * FROM [Orders] WITH (UPDLOCK, ROWLOCK) WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: orderId },
    );
    if (!order || order.Status !== 'PendingDeposit') return;

    const now = new Date();
    await tx.execute(
      `UPDATE [Orders] SET [Status] = 'Cancelled', [UpdatedAtUtc] = @Now WHERE [Id] = @Id`,
      { Now: now, Id: order.Id },
    );
    await tx.execute(
      `UPDATE [OrderSagaStates]
       SET [CurrentState] = 'CompensatedReservationExpired', [CompensationReason] = 'RESERVATION_TTL_EXPIRED', [UpdatedAtUtc] = @Now
       WHERE [OrderId] = @OrderId`,
      { Now: now, OrderId: order.Id },
    );
    await tx.execute(
      `INSERT INTO [OrderStatusHistories] ([Id], [OrderId], [FromStatus], [ToStatus], [Reason], [ActorName], [ChangedAtUtc])
       VALUES (@Id, @OrderId, 'PendingDeposit', 'Cancelled', N'Quá thời hạn giữ xe (TTL), Saga tự động hủy đơn chờ cọc.', 'Sales.SagaOrchestrator', @Now)`,
      { Id: createUuidV7(), OrderId: order.Id, Now: now },
    );
    await tx.enqueueOutbox({
      eventType: EventRoutingKeys.OrderCancelledV1,
      producer: 'AUTO360.Sales.API',
      correlationId,
      orderId: normalizeGuid(order.Id),
      orderCode: order.OrderCode,
      customerId: normalizeGuid(order.CustomerId),
      reason: 'RESERVATION_TTL_EXPIRED',
    });
  }
}
