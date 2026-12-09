import { describe, expect, it, vi } from 'vitest';
import { BusinessRuleException } from '../../common/errors';
import type { ServiceConfig } from '../../common/config';
import type { CurrentUser } from '../../common/security';
import type { SqlDbService } from '../../common/sql';
import { SalesService } from './sales.service';
import type { SalesClients } from './sales-clients';

const SHOWROOM_ID = '11111111-1111-7111-8111-111111111101';
const RS7_VARIANT_ID = '01a24000-4df9-7a07-9002-a0d100000007';

function createActor(): CurrentUser {
  return {
    userId: '22222222-2222-7222-8222-222222222222',
    email: 'customer@auto360.test',
    fullName: 'AUTO360 Tester',
    roles: ['Customer'],
    permissions: [],
    assignedShowroomIds: [],
    hasRole: (r: string) => r === 'Customer',
    hasPermission: () => false,
  };
}

function createService(basePrice: number, depositAmount: number) {
  const db = {
    withTransaction: vi.fn(),
    query: vi.fn(),
    queryOne: vi.fn(),
    execute: vi.fn(),
  } as unknown as SqlDbService;

  const config = { isDevelopment: true } as unknown as ServiceConfig;

  const clients = {
    getShowrooms: vi.fn().mockResolvedValue([
      {
        id: SHOWROOM_ID,
        code: 'SR-HCM-Q1',
        name: 'AUTO360 Flagship Q1',
        city: 'TP.HCM',
        address: 'Q1',
        phone: '02838883600',
        openingHours: '08:00-20:00',
        availableVehicles: 1,
      },
    ]),
    getVariant: vi.fn().mockResolvedValue({
      id: RS7_VARIANT_ID,
      carModelId: '01a24000-4df9-7a07-9001-a0d100000007',
      brandName: 'Audi',
      modelName: 'RS 7 Sportback',
      modelSlug: 'audi-rs7',
      variantName: 'performance',
      variantSlug: 'audi-rs7-performance',
      basePrice,
      depositAmount,
      thumbnailUrl: '/storage/images/audi/rs7/front-three-quarter-ascari-bridge.webp',
    }),
    evaluateConfiguration: vi.fn().mockResolvedValue({
      isValid: true,
      basePrice,
      optionsTotal: 0,
      packageSavings: 0,
      grandTotal: basePrice,
      depositAmount,
      resolvedOptionCodes: [],
      items: [],
    }),
    reserveVehicle: vi.fn(),
  } as unknown as SalesClients;

  return { service: new SalesService(db, config, clients), db, clients };
}

describe('SalesService pricing guard for unpriced contact-only vehicles', () => {
  it('blocks quotation creation when basePrice or depositAmount is not published (<= 0)', async () => {
    const { service, db } = createService(0, 0);
    await expect(
      service.createQuotation(
        { showroomId: SHOWROOM_ID, carVariantId: RS7_VARIANT_ID },
        createActor(),
        { correlationId: 'test-corr-1' },
      ),
    ).rejects.toSatisfy((err: unknown) => {
      return err instanceof BusinessRuleException && err.errorCode === 'PRICE_NOT_PUBLISHED';
    });
    expect(db.withTransaction).not.toHaveBeenCalled();
  });

  it('blocks order creation before VIN reservation when basePrice or depositAmount is not published (<= 0)', async () => {
    const { service, clients, db } = createService(0, 0);
    await expect(
      service.createOrder(
        {
          showroomId: SHOWROOM_ID,
          carVariantId: RS7_VARIANT_ID,
          fulfillmentType: 'MadeToOrder',
        },
        createActor(),
        { correlationId: 'test-corr-2' },
      ),
    ).rejects.toSatisfy((err: unknown) => {
      return err instanceof BusinessRuleException && err.errorCode === 'PRICE_NOT_PUBLISHED';
    });
    expect(clients.reserveVehicle).not.toHaveBeenCalled();
    expect(db.withTransaction).not.toHaveBeenCalled();
  });
});
