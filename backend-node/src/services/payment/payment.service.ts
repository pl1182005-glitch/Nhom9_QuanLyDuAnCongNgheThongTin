import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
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
import { EventRoutingKeys } from '../../common/messaging';
import { type CurrentUser, PermissionCodes, RoleNames } from '../../common/security';
import { isSqlUniqueViolation, type SqlDbService, type SqlParams } from '../../common/sql';
import { createUuidV7, isUuid, normalizeGuid, randomHexUpper } from '../../common/uuid';

export interface PaymentDto {
  id: string;
  paymentCode: string;
  idempotencyKey: string;
  orderId: string;
  orderCode: string;
  showroomId: string;
  customerId: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  status: string;
  isSandbox: boolean;
  failureReason: string | null;
  providerTransactionRef: string | null;
  createdAtUtc: string;
  completedAtUtc: string | null;
  wasIdempotentReplay: boolean;
}

export interface RefundDto {
  id: string;
  refundCode: string;
  paymentId: string;
  amount: number;
  reason: string;
  processedByUserId: string;
  processedAtUtc: string;
}

const VALID_METHODS = new Map<string, string>([
  ['banktransfersandbox', 'BankTransferSandbox'],
  ['cardsandbox', 'CardSandbox'],
  ['ewalletsandbox', 'EWalletSandbox'],
  ['showroomcash', 'ShowroomCash'],
]);

const depositSchema = z.object({
  orderId: z.string().uuid(),
  orderCode: z.string().trim().min(1).max(40),
  showroomId: z.string().uuid(),
  amount: z.number().positive('Số tiền đặt cọc phải > 0.'),
  paymentMethod: z
    .string()
    .trim()
    .optional()
    .default('BankTransferSandbox')
    .refine(
      (v) => !/^\d+$/.test(v) && VALID_METHODS.has(v.toLowerCase()),
      'PaymentMethod không hợp lệ (hỗ trợ: BankTransferSandbox, CardSandbox, EWalletSandbox, ShowroomCash).',
    ),
  simulateOutcome: z
    .enum(['Success', 'Fail'], {
      errorMap: () => ({ message: "SimulateOutcome phải là 'Success' hoặc 'Fail'." }),
    })
    .optional()
    .default('Success'),
  idempotencyKey: z.string().optional().nullable(),
});

const refundSchema = z.object({
  reason: z.string().trim().min(5, 'Lý do hoàn tiền tối thiểu 5 ký tự.').max(350),
});

interface PaymentRow {
  Id: string;
  PaymentCode: string;
  IdempotencyKey: string;
  RequestHash: string;
  OrderId: string;
  OrderCodeSnapshot: string;
  ShowroomId: string;
  CustomerId: string;
  Amount: number;
  Currency: string;
  PaymentMethod: string;
  Status: string;
  IsSandbox: boolean;
  FailureReason: string | null;
  ProviderTransactionRef: string | null;
  CreatedAtUtc: Date;
  CompletedAtUtc: Date | null;
}

function formatDateYmdUtc(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function computeRequestHash(
  orderId: string,
  showroomId: string,
  customerId: string,
  amount: number,
  canonicalMethod: string,
  outcome: string,
): string {
  const raw =
    `${normalizeGuid(orderId).replace(/-/g, '')}|` +
    `${normalizeGuid(showroomId).replace(/-/g, '')}|` +
    `${normalizeGuid(customerId).replace(/-/g, '')}|` +
    `${amount.toFixed(2)}|${canonicalMethod}|${outcome.toUpperCase()}`;
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

function mapPaymentRow(p: PaymentRow, wasReplay: boolean): PaymentDto {
  return {
    id: normalizeGuid(p.Id),
    paymentCode: p.PaymentCode,
    idempotencyKey: p.IdempotencyKey,
    orderId: normalizeGuid(p.OrderId),
    orderCode: p.OrderCodeSnapshot,
    showroomId: normalizeGuid(p.ShowroomId),
    customerId: normalizeGuid(p.CustomerId),
    amount: Number(p.Amount),
    currency: p.Currency,
    paymentMethod: p.PaymentMethod,
    status: p.Status,
    isSandbox: Boolean(p.IsSandbox),
    failureReason: p.FailureReason ?? null,
    providerTransactionRef: p.ProviderTransactionRef ?? null,
    createdAtUtc: new Date(p.CreatedAtUtc).toISOString(),
    completedAtUtc: p.CompletedAtUtc ? new Date(p.CompletedAtUtc).toISOString() : null,
    wasIdempotentReplay: wasReplay,
  };
}

@Injectable()
export class PaymentService {
  constructor(
    @Inject(SQL_DB_TOKEN) private readonly db: SqlDbService,
    @Inject(SERVICE_CONFIG_TOKEN) private readonly config: ServiceConfig,
  ) {}

  async processDeposit(
    body: unknown,
    headerIdempotencyKey: string | undefined,
    customerId: string,
    correlationId: string,
  ): Promise<PaymentDto> {
    const parsed = depositSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const i of parsed.error.issues) {
        const k = i.path.join('.') || 'request';
        (errs[k] ||= []).push(i.message);
      }
      throw new ValidationServiceException(errs);
    }

    if (!this.config.allowSandboxSimulation) {
      throw new BusinessRuleException(
        'SANDBOX_DISABLED',
        'Chế độ thanh toán mô phỏng Sandbox đã bị tắt trong môi trường Production.',
      );
    }

    const req = parsed.data;
    const key = (headerIdempotencyKey || req.idempotencyKey || '').trim();
    if (!key || key.length > 100) {
      throw new BusinessRuleException(
        'IDEMPOTENCY_KEY_REQUIRED',
        "Yêu cầu đặt cọc bắt buộc phải có header 'Idempotency-Key' hợp lệ (1–100 ký tự).",
      );
    }

    const canonicalMethod = VALID_METHODS.get(req.paymentMethod.toLowerCase())!;
    const requestHash = computeRequestHash(
      req.orderId,
      req.showroomId,
      customerId,
      req.amount,
      canonicalMethod,
      req.simulateOutcome,
    );

    try {
      return await this.db.withTransaction(async (tx) => {
        const existing = await tx.queryOne<PaymentRow>(
          `SELECT TOP (1) * FROM [Payments] WHERE [CustomerId] = @CustomerId AND [IdempotencyKey] = @Key`,
          { CustomerId: customerId, Key: key },
        );
        if (existing) {
          this.ensureIdempotencyMatch(existing, customerId, requestHash);
          return mapPaymentRow(existing, true);
        }

        const isSuccess = req.simulateOutcome.toLowerCase() === 'success';
        if (isSuccess) {
          const paid = await tx.queryOne<{ found: number }>(
            `SELECT 1 AS found FROM [Payments] WHERE [OrderId] = @OrderId AND [Status] = 'Succeeded'`,
            { OrderId: req.orderId },
          );
          if (paid) {
            throw new ConflictException(
              'ORDER_ALREADY_PAID',
              `Đơn hàng '${req.orderCode}' đã có giao dịch đặt cọc thành công trước đó.`,
            );
          }
        }

        const now = new Date();
        const paymentId = createUuidV7();
        const paymentCode = `PAY-${formatDateYmdUtc(now)}-${randomHexUpper(10)}`;
        const status = isSuccess ? 'Succeeded' : 'Failed';
        const failureReason = isSuccess
          ? null
          : 'SANDBOX_SIMULATED_DECLINE: Ngân hàng mô phỏng từ chối giao dịch.';
        const providerRef = `SBX-${randomHexUpper(12)}`;

        await tx.execute(
          `INSERT INTO [Payments]
            ([Id], [PaymentCode], [IdempotencyKey], [RequestHash], [OrderId], [OrderCodeSnapshot],
             [ShowroomId], [CustomerId], [Amount], [Currency], [PaymentMethod], [Status],
             [IsSandbox], [FailureReason], [ProviderTransactionRef], [CreatedAtUtc], [CompletedAtUtc])
           VALUES
            (@Id, @PaymentCode, @IdempotencyKey, @RequestHash, @OrderId, @OrderCode,
             @ShowroomId, @CustomerId, @Amount, 'VND', @PaymentMethod, @Status,
             1, @FailureReason, @ProviderRef, @Now, @Now)`,
          {
            Id: paymentId,
            PaymentCode: paymentCode,
            IdempotencyKey: key,
            RequestHash: requestHash,
            OrderId: req.orderId,
            OrderCode: req.orderCode.trim(),
            ShowroomId: req.showroomId,
            CustomerId: customerId,
            Amount: req.amount,
            PaymentMethod: canonicalMethod,
            Status: status,
            FailureReason: failureReason,
            ProviderRef: providerRef,
            Now: now,
          },
        );

        if (isSuccess) {
          await tx.enqueueOutbox({
            eventType: EventRoutingKeys.PaymentSucceededV1,
            producer: 'AUTO360.Payment.API',
            correlationId,
            paymentId,
            orderId: normalizeGuid(req.orderId),
            customerId: normalizeGuid(customerId),
            amount: req.amount,
            isSandbox: true,
          });
        } else {
          await tx.enqueueOutbox({
            eventType: EventRoutingKeys.PaymentFailedV1,
            producer: 'AUTO360.Payment.API',
            correlationId,
            paymentId,
            orderId: normalizeGuid(req.orderId),
            customerId: normalizeGuid(customerId),
            reason: failureReason,
          });
        }

        return {
          id: paymentId,
          paymentCode,
          idempotencyKey: key,
          orderId: normalizeGuid(req.orderId),
          orderCode: req.orderCode.trim(),
          showroomId: normalizeGuid(req.showroomId),
          customerId: normalizeGuid(customerId),
          amount: req.amount,
          currency: 'VND',
          paymentMethod: canonicalMethod,
          status,
          isSandbox: true,
          failureReason,
          providerTransactionRef: providerRef,
          createdAtUtc: now.toISOString(),
          completedAtUtc: now.toISOString(),
          wasIdempotentReplay: false,
        };
      });
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        const winner = await this.db.queryOne<PaymentRow>(
          `SELECT TOP (1) * FROM [Payments] WHERE [CustomerId] = @CustomerId AND [IdempotencyKey] = @Key`,
          { CustomerId: customerId, Key: key },
        );
        if (winner) {
          this.ensureIdempotencyMatch(winner, customerId, requestHash);
          return mapPaymentRow(winner, true);
        }

        const alreadyPaid = await this.db.queryOne<{ found: number }>(
          `SELECT 1 AS found FROM [Payments] WHERE [OrderId] = @OrderId AND [Status] = 'Succeeded'`,
          { OrderId: req.orderId },
        );
        if (alreadyPaid) {
          throw new ConflictException(
            'ORDER_ALREADY_PAID',
            `Đơn hàng '${req.orderCode}' đã được đặt cọc thành công bởi một giao dịch khác.`,
          );
        }
      }
      throw err;
    }
  }

  async getMyPayments(customerId: string): Promise<PaymentDto[]> {
    const rows = await this.db.query<PaymentRow>(
      `SELECT TOP (50) * FROM [Payments]
       WHERE [CustomerId] = @CustomerId
       ORDER BY [CreatedAtUtc] DESC`,
      { CustomerId: customerId },
    );
    return rows.map((p) => mapPaymentRow(p, false));
  }

  async getAllPaymentsScoped(
    actor: CurrentUser,
    showroomId?: string,
    page = 1,
    pageSize = 20,
  ): Promise<PagedResult<PaymentDto>> {
    const p = Math.max(1, Number.isFinite(page) ? page : 1);
    const ps = Math.min(100, Math.max(1, Number.isFinite(pageSize) ? pageSize : 20));
    const offset = (p - 1) * ps;

    const where: string[] = ['1 = 1'];
    const params: SqlParams = {};

    const canSeeAll =
      actor.hasPermission(PermissionCodes.SystemAllShowrooms) || actor.hasRole(RoleNames.SuperAdmin);
    if (!canSeeAll) {
      if (actor.assignedShowroomIds.length === 0) return createPagedResult([], p, ps, 0);
      const placeholders = actor.assignedShowroomIds.map((id, i) => {
        params[`AllowedSr${i}`] = id;
        return `@AllowedSr${i}`;
      });
      where.push(`[ShowroomId] IN (${placeholders.join(', ')})`);
    }

    if (showroomId && showroomId.trim()) {
      if (!isUuid(showroomId)) return createPagedResult([], p, ps, 0);
      params.FilterSr = showroomId.trim();
      where.push(`[ShowroomId] = @FilterSr`);
    }

    const whereSql = where.join(' AND ');
    const countRow = await this.db.queryOne<{ total: number }>(
      `SELECT COUNT(*) AS total FROM [Payments] WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRow?.total ?? 0);

    const rows = await this.db.query<PaymentRow>(
      `SELECT * FROM [Payments] WHERE ${whereSql}
       ORDER BY [CreatedAtUtc] DESC
       OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY`,
      { ...params, Offset: offset, PageSize: ps },
    );

    return createPagedResult(
      rows.map((r) => mapPaymentRow(r, false)),
      p,
      ps,
      total,
    );
  }

  async refundPayment(
    paymentId: string,
    body: unknown,
    actor: CurrentUser,
    correlationId: string,
  ): Promise<RefundDto> {
    if (!isUuid(paymentId)) throw new NotFoundException('Payment', paymentId);
    const parsed = refundSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const i of parsed.error.issues) {
        const k = i.path.join('.') || 'request';
        (errs[k] ||= []).push(i.message);
      }
      throw new ValidationServiceException(errs);
    }

    const actorUserId = actor.userId;
    if (!actorUserId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người thực hiện từ JWT.');
    }

    return this.db.withTransaction(async (tx) => {
      const payment = await tx.queryOne<PaymentRow>(
        `SELECT * FROM [Payments] WITH (UPDLOCK, ROWLOCK) WHERE [Id] = @Id`,
        { Id: paymentId },
      );
      if (!payment) throw new NotFoundException('Payment', paymentId);

      const canSeeAll =
        actor.hasPermission(PermissionCodes.SystemAllShowrooms) ||
        actor.hasRole(RoleNames.SuperAdmin);
      if (!canSeeAll && !actor.assignedShowroomIds.includes(normalizeGuid(payment.ShowroomId))) {
        throw new ForbiddenException(
          'Bạn không có quyền hoàn tiền cho giao dịch thuộc chi nhánh showroom này.',
        );
      }

      if (payment.Status !== 'Succeeded') {
        throw new BusinessRuleException(
          'PAYMENT_NOT_REFUNDABLE',
          `Chỉ có thể hoàn tiền cho giao dịch ở trạng thái Succeeded (hiện tại: ${payment.Status}).`,
        );
      }

      const now = new Date();
      const refundId = createUuidV7();
      const refundCode = `REF-${formatDateYmdUtc(now)}-${randomHexUpper(10)}`;
      const reason = parsed.data.reason.trim();

      await tx.execute(`UPDATE [Payments] SET [Status] = 'Refunded' WHERE [Id] = @Id`, {
        Id: payment.Id,
      });

      await tx.execute(
        `INSERT INTO [Refunds] ([Id], [RefundCode], [PaymentId], [Amount], [Reason], [ProcessedByUserId], [ProcessedAtUtc])
         VALUES (@Id, @Code, @PaymentId, @Amount, @Reason, @ActorId, @Now)`,
        {
          Id: refundId,
          Code: refundCode,
          PaymentId: payment.Id,
          Amount: Number(payment.Amount),
          Reason: reason,
          ActorId: actorUserId,
          Now: now,
        },
      );

      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.PaymentRefundedV1,
        producer: 'AUTO360.Payment.API',
        correlationId,
        refundId,
        paymentId: normalizeGuid(payment.Id),
        orderId: normalizeGuid(payment.OrderId),
        amount: Number(payment.Amount),
        reason,
      });

      return {
        id: refundId,
        refundCode,
        paymentId: normalizeGuid(payment.Id),
        amount: Number(payment.Amount),
        reason,
        processedByUserId: normalizeGuid(actorUserId),
        processedAtUtc: now.toISOString(),
      };
    });
  }

  private ensureIdempotencyMatch(existing: PaymentRow, customerId: string, requestHash: string): void {
    if (
      normalizeGuid(existing.CustomerId) !== normalizeGuid(customerId) ||
      existing.RequestHash !== requestHash
    ) {
      throw new ConflictException(
        'IDEMPOTENCY_KEY_MISMATCH',
        'Idempotency-Key đã được sử dụng cho một yêu cầu thanh toán khác.',
      );
    }
  }
}
