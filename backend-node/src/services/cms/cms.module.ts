import { Module, Type } from '@nestjs/common';
import { loadServiceConfig, type ServiceConfig } from '../../common/config';
import { HealthController, SERVICE_CONFIG_TOKEN, SQL_DB_TOKEN } from '../../common/http';
import { OutboxAndConsumerRunner } from '../../common/messaging';
import { JwtAuthGuard, PermissionGuard } from '../../common/security';
import { SqlDbService } from '../../common/sql';
import { CmsController } from './cms.controller';
import { CmsService } from './cms.service';

export function createCmsModule(config: ServiceConfig): Type<unknown> {
  const db = new SqlDbService(config.connectionString);
  const messagingRunner = new OutboxAndConsumerRunner(db, config.rabbitmq);

  @Module({
    controllers: [HealthController, CmsController],
    providers: [
      { provide: SERVICE_CONFIG_TOKEN, useValue: config },
      { provide: SQL_DB_TOKEN, useValue: db },
      { provide: OutboxAndConsumerRunner, useValue: messagingRunner },
      JwtAuthGuard,
      PermissionGuard,
      CmsService,
    ],
  })
  class CmsAppModule {}

  return CmsAppModule;
}

export function defaultCmsConfig(): ServiceConfig {
  return loadServiceConfig('cms');
}
