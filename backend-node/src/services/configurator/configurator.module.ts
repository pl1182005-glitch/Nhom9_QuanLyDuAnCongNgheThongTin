import { Module } from '@nestjs/common';
import { loadServiceConfig, type ServiceConfig } from '../../common/config';
import { HealthController, SERVICE_CONFIG_TOKEN, SQL_DB_TOKEN } from '../../common/http';
import { OutboxAndConsumerRunner } from '../../common/messaging';
import { JwtAuthGuard, PermissionGuard } from '../../common/security';
import { SqlDbService } from '../../common/sql';
import { ConfigurationsController, OptionsController } from './configurator.controller';
import { CarPriceChangedConsumerHandler, ConfiguratorService } from './configurator.service';

export function createConfiguratorModule(config: ServiceConfig) {
  @Module({
    controllers: [HealthController, OptionsController, ConfigurationsController],
    providers: [
      { provide: SERVICE_CONFIG_TOKEN, useValue: config },
      { provide: SQL_DB_TOKEN, useFactory: () => new SqlDbService(config.connectionString) },
      JwtAuthGuard,
      PermissionGuard,
      ConfiguratorService,
      {
        provide: OutboxAndConsumerRunner,
        useFactory: (db: SqlDbService) =>
          new OutboxAndConsumerRunner(db, config.rabbitmq, 'configurator.catalog-events', [
            new CarPriceChangedConsumerHandler(),
          ]),
        inject: [SQL_DB_TOKEN],
      },
    ],
  })
  class ConfiguratorAppModule {}
  return ConfiguratorAppModule;
}

export const defaultConfiguratorConfig = () => loadServiceConfig('configurator');
