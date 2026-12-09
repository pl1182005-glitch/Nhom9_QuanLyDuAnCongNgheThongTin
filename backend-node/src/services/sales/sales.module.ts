import { Module } from '@nestjs/common';
import { loadServiceConfig, type ServiceConfig } from '../../common/config';
import { HealthController, SERVICE_CONFIG_TOKEN, SQL_DB_TOKEN } from '../../common/http';
import { OutboxAndConsumerRunner } from '../../common/messaging';
import {
  InternalServiceTokenProvider,
  JwtAuthGuard,
  PermissionGuard,
} from '../../common/security';
import { SqlDbService } from '../../common/sql';
import { SalesClients } from './sales-clients';
import { OrdersController, QuotationsController } from './sales.controller';
import {
  PaymentFailedSagaHandler,
  PaymentRefundedSagaHandler,
  PaymentSucceededSagaHandler,
  SalesService,
  VehicleReservationExpiredSagaHandler,
} from './sales.service';

export function createSalesModule(config: ServiceConfig) {
  @Module({
    controllers: [HealthController, QuotationsController, OrdersController],
    providers: [
      { provide: SERVICE_CONFIG_TOKEN, useValue: config },
      { provide: SQL_DB_TOKEN, useFactory: () => new SqlDbService(config.connectionString) },
      {
        provide: InternalServiceTokenProvider,
        useFactory: () => new InternalServiceTokenProvider(config.jwt.secretKey),
      },
      JwtAuthGuard,
      PermissionGuard,
      SalesClients,
      SalesService,
      {
        provide: OutboxAndConsumerRunner,
        useFactory: (db: SqlDbService) =>
          new OutboxAndConsumerRunner(db, config.rabbitmq, 'sales.saga-events', [
            new PaymentSucceededSagaHandler(),
            new PaymentFailedSagaHandler(),
            new PaymentRefundedSagaHandler(),
            new VehicleReservationExpiredSagaHandler(),
          ]),
        inject: [SQL_DB_TOKEN],
      },
    ],
  })
  class SalesAppModule {}
  return SalesAppModule;
}

export const defaultSalesConfig = () => loadServiceConfig('sales');
