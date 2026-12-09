import { Module } from '@nestjs/common';
import { loadServiceConfig, type ServiceConfig } from '../../common/config';
import { HealthController, SERVICE_CONFIG_TOKEN, SQL_DB_TOKEN } from '../../common/http';
import { OutboxAndConsumerRunner } from '../../common/messaging';
import { JwtAuthGuard, PermissionGuard } from '../../common/security';
import { SqlDbService } from '../../common/sql';
import {
  Assets3DController,
  BrandsController,
  CarsController,
  SegmentsController,
  VariantsController,
} from './catalog.controller';
import { CatalogService, UserRegisteredAuditHandler } from './catalog.service';

export function createCatalogModule(config: ServiceConfig) {
  @Module({
    controllers: [
      HealthController,
      BrandsController,
      SegmentsController,
      CarsController,
      VariantsController,
      Assets3DController,
    ],
    providers: [
      { provide: SERVICE_CONFIG_TOKEN, useValue: config },
      { provide: SQL_DB_TOKEN, useFactory: () => new SqlDbService(config.connectionString) },
      JwtAuthGuard,
      PermissionGuard,
      CatalogService,
      {
        provide: OutboxAndConsumerRunner,
        useFactory: (db: SqlDbService) =>
          new OutboxAndConsumerRunner(db, config.rabbitmq, 'catalog.identity-events', [
            new UserRegisteredAuditHandler(),
          ]),
        inject: [SQL_DB_TOKEN],
      },
    ],
  })
  class CatalogAppModule {}
  return CatalogAppModule;
}

export const defaultCatalogConfig = () => loadServiceConfig('catalog');
