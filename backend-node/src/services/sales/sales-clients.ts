import { Inject, Injectable } from '@nestjs/common';
import type { ServiceConfig } from '../../common/config';
import {
  BusinessRuleException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '../../common/errors';
import { CORRELATION_HEADER, SERVICE_CONFIG_TOKEN } from '../../common/http';
import {
  INTERNAL_SERVICE_HEADER,
  InternalServiceTokenProvider,
} from '../../common/security';

export interface RemoteCatalogVariantDto {
  id: string;
  carModelId: string;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  variantSlug: string;
  basePrice: number;
  depositAmount: number;
  thumbnailUrl: string | null;
}

export interface RemoteOptionLineDto {
  optionId: string;
  code: string;
  groupCode: string;
  subCategory: string;
  name: string;
  retailPriceDelta: number;
  effectivePriceDelta: number;
  isIncludedFree: boolean;
  includedByPackageCode: string | null;
  includedByPackageOptionId: string | null;
}

export interface RemoteSavedConfigDto {
  id: string;
  shareCode: string;
  userId: string | null;
  carVariantId: string;
  car3DAssetId: string | null;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  name: string;
  basePrice: number;
  optionsTotal: number;
  packageSavings: number;
  grandTotal: number;
  depositAmount: number;
  thumbnailUrl: string | null;
  isPublic: boolean;
  createdAtUtc: string;
  items: RemoteOptionLineDto[];
}

export interface RemoteEvaluateResultDto {
  isValid: boolean;
  basePrice: number;
  optionsTotal: number;
  packageSavings: number;
  grandTotal: number;
  depositAmount: number;
  resolvedOptionCodes: string[];
  items: RemoteOptionLineDto[];
}

export interface RemoteShowroomDto {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  openingHours: string;
  availableVehicles: number;
}

export interface RemoteReservationDto {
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

export interface RemoteReserveResult {
  succeeded: boolean;
  reservation: RemoteReservationDto | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface RemotePaymentDto {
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

export interface ForwardContext {
  correlationId: string;
  authHeader?: string;
}

async function readProblem(resp: Response): Promise<{ errorCode?: string; detail?: string }> {
  try {
    const raw = await resp.text();
    const json = JSON.parse(raw) as { errorCode?: string; detail?: string };
    return { errorCode: json.errorCode, detail: json.detail };
  } catch {
    return {};
  }
}

async function throwMapped(resp: Response, serviceName: string): Promise<never> {
  const parsed = await readProblem(resp);
  const detail = parsed.detail || `Yêu cầu sang ${serviceName} thất bại (HTTP ${resp.status}).`;
  const errorCode = parsed.errorCode || `${serviceName.toUpperCase()}_ERROR`;

  switch (resp.status) {
    case 404:
      throw new NotFoundException(serviceName, detail);
    case 403:
      throw new ForbiddenException(detail);
    case 401:
      throw new UnauthorizedException(errorCode, detail);
    case 409:
      throw new ConflictException(errorCode, detail);
    case 400:
    case 422:
      throw new BusinessRuleException(errorCode, detail);
    default:
      throw new Error(`Downstream ${serviceName} error ${resp.status}: ${detail}`);
  }
}

@Injectable()
export class SalesClients {
  constructor(
    @Inject(SERVICE_CONFIG_TOKEN) private readonly config: ServiceConfig,
    private readonly s2sTokens: InternalServiceTokenProvider,
  ) {}

  private buildHeaders(ctx: ForwardContext, includeInternal: boolean, extra?: Record<string, string>) {
    const headers: Record<string, string> = {
      [CORRELATION_HEADER]: ctx.correlationId,
      ...(extra || {}),
    };
    if (ctx.authHeader) {
      headers['Authorization'] = ctx.authHeader;
    }
    if (includeInternal) {
      headers[INTERNAL_SERVICE_HEADER] = this.s2sTokens.createHeaderValue('AUTO360.Sales.API');
    }
    return headers;
  }

  async getVariant(variantId: string, ctx: ForwardContext): Promise<RemoteCatalogVariantDto | null> {
    const resp = await fetch(`${this.config.services.catalogApi}/api/v1/variants/${variantId}`, {
      headers: this.buildHeaders(ctx, false),
      signal: AbortSignal.timeout(10000),
    });
    if (resp.status === 404) return null;
    if (!resp.ok) await throwMapped(resp, 'Catalog');
    return (await resp.json()) as RemoteCatalogVariantDto;
  }

  async getSavedConfigByShareCode(
    shareCode: string,
    ctx: ForwardContext,
  ): Promise<RemoteSavedConfigDto | null> {
    const resp = await fetch(
      `${this.config.services.configuratorApi}/api/v1/configurations/share/${encodeURIComponent(shareCode.trim())}`,
      {
        headers: this.buildHeaders(ctx, false),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (resp.status === 404) return null;
    if (!resp.ok) await throwMapped(resp, 'Configurator');
    return (await resp.json()) as RemoteSavedConfigDto;
  }

  async evaluateConfiguration(
    carVariantId: string,
    selectedOptionCodes: string[],
    ctx: ForwardContext,
  ): Promise<RemoteEvaluateResultDto> {
    const resp = await fetch(`${this.config.services.configuratorApi}/api/v1/configurations/evaluate`, {
      method: 'POST',
      headers: this.buildHeaders(ctx, false, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        carVariantId,
        selectedOptionCodes,
        autoResolve: false,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) await throwMapped(resp, 'Configurator');
    return (await resp.json()) as RemoteEvaluateResultDto;
  }

  async getShowrooms(ctx: ForwardContext): Promise<RemoteShowroomDto[]> {
    const resp = await fetch(`${this.config.services.inventoryApi}/api/v1/showrooms`, {
      headers: this.buildHeaders(ctx, false),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) await throwMapped(resp, 'Inventory');
    return (await resp.json()) as RemoteShowroomDto[];
  }

  async reserveVehicle(
    payload: {
      orderId: string;
      showroomId: string;
      modelSlug: string;
      carVariantId?: string | null;
      preferredInventoryVehicleId?: string | null;
    },
    ctx: ForwardContext,
  ): Promise<RemoteReserveResult> {
    const resp = await fetch(`${this.config.services.inventoryApi}/api/v1/inventory/reservations`, {
      method: 'POST',
      headers: this.buildHeaders(ctx, true, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        orderId: payload.orderId,
        showroomId: payload.showroomId,
        modelSlug: payload.modelSlug,
        carVariantId: payload.carVariantId ?? null,
        preferredInventoryVehicleId: payload.preferredInventoryVehicleId ?? null,
        ttlMinutes: 30,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (resp.ok) {
      const dto = (await resp.json()) as RemoteReservationDto;
      return { succeeded: true, reservation: dto, errorCode: null, errorMessage: null };
    }
    if (resp.status === 409) {
      const problem = await readProblem(resp);
      return {
        succeeded: false,
        reservation: null,
        errorCode: problem.errorCode || 'VIN_RESERVATION_CONFLICT',
        errorMessage: problem.detail || 'Không thể giữ xe sẵn kho.',
      };
    }
    await throwMapped(resp, 'Inventory');
    return { succeeded: false, reservation: null, errorCode: 'INVENTORY_ERROR', errorMessage: 'Reservation failed.' };
  }

  async releaseReservation(
    reservationId: string,
    reason: string,
    allowConvertedRelease: boolean,
    ctx: ForwardContext,
  ): Promise<void> {
    const resp = await fetch(
      `${this.config.services.inventoryApi}/api/v1/inventory/reservations/${reservationId}/release`,
      {
        method: 'POST',
        headers: this.buildHeaders(ctx, true, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reason, allowConvertedRelease }),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!resp.ok) await throwMapped(resp, 'Inventory');
  }

  async confirmReservationSold(reservationId: string, ctx: ForwardContext): Promise<void> {
    const resp = await fetch(
      `${this.config.services.inventoryApi}/api/v1/inventory/reservations/${reservationId}/confirm`,
      {
        method: 'POST',
        headers: this.buildHeaders(ctx, true),
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!resp.ok) await throwMapped(resp, 'Inventory');
  }

  async processDeposit(
    payload: {
      orderId: string;
      orderCode: string;
      showroomId: string;
      amount: number;
      paymentMethod: string;
      simulateOutcome: string;
      idempotencyKey: string;
    },
    ctx: ForwardContext,
  ): Promise<RemotePaymentDto> {
    const resp = await fetch(`${this.config.services.paymentApi}/api/v1/payments/deposit`, {
      method: 'POST',
      headers: this.buildHeaders(ctx, true, {
        'Content-Type': 'application/json',
        'Idempotency-Key': payload.idempotencyKey,
      }),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
    });
    if (!resp.ok) await throwMapped(resp, 'Payment');
    return (await resp.json()) as RemotePaymentDto;
  }

  async dispatchNotification(
    payload: {
      messageId: string;
      userId: string;
      category: string;
      eventType: string;
      title: string;
      message: string;
      actionUrl: string;
      relatedEntityId: string;
    },
    correlationId: string,
  ): Promise<void> {
    try {
      await fetch(`${this.config.services.notificationApi}/api/v1/notifications/internal/dispatch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [CORRELATION_HEADER]: correlationId,
          [INTERNAL_SERVICE_HEADER]: this.s2sTokens.createHeaderValue('AUTO360.Sales.API'),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      // Non-fatal: Outbox handles RabbitMQ delivery
    }
  }
}
