import { Module } from '@nestjs/common';
import { loadServiceConfig, type ServiceConfig } from '../../common/config';
import { HealthController, SERVICE_CONFIG_TOKEN, SQL_DB_TOKEN } from '../../common/http';
import { OutboxAndConsumerRunner } from '../../common/messaging';
import {
  InternalServiceGuard,
  InternalServiceTokenProvider,
  JwtAuthGuard,
  PermissionGuard,
} from '../../common/security';
import { SqlDbService } from '../../common/sql';
import { InventoryController, ShowroomsController } from './inventory.controller';
import {
  InventoryService,
  OrderCancelledInventoryCompensationHandler,
  OrderConfirmedInventoryHandler,
} from './inventory.service';

export function createInventoryModule(config: ServiceConfig) {
  @Module({
    controllers: [HealthController, ShowroomsController, InventoryController],
    providers: [
      { provide: SERVICE_CONFIG_TOKEN, useValue: config },
      { provide: SQL_DB_TOKEN, useFactory: () => new SqlDbService(config.connectionString) },
      {
        provide: InternalServiceTokenProvider,
        useFactory: () => new InternalServiceTokenProvider(config.jwt.secretKey),
      },
      JwtAuthGuard,
      PermissionGuard,
      InternalServiceGuard,
      InventoryService,
      {
        provide: OutboxAndConsumerRunner,
        useFactory: (db: SqlDbService) =>
          new OutboxAndConsumerRunner(db, config.rabbitmq, 'inventory.sales-events', [
            new OrderConfirmedInventoryHandler(),
            new OrderCancelledInventoryCompensationHandler(),
          ]),
        inject: [SQL_DB_TOKEN],
      },
    ],
  })
  class InventoryAppModule {}
  return InventoryAppModule;
}

export const defaultInventoryConfig = () => loadServiceConfig('inventory');
