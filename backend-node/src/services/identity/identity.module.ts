import { Module } from '@nestjs/common';
import { loadServiceConfig, type ServiceConfig } from '../../common/config';
import { HealthController, SERVICE_CONFIG_TOKEN, SQL_DB_TOKEN } from '../../common/http';
import { OutboxAndConsumerRunner } from '../../common/messaging';
import { JwtAuthGuard, PermissionGuard } from '../../common/security';
import { SqlDbService } from '../../common/sql';
import {
  AuditLogsController,
  AuthController,
  PermissionsController,
  RolesController,
  UsersController,
} from './identity.controller';
import { IdentityService } from './identity.service';

export function createIdentityModule(config: ServiceConfig) {
  @Module({
    controllers: [
      HealthController,
      AuthController,
      UsersController,
      RolesController,
      PermissionsController,
      AuditLogsController,
    ],
    providers: [
      { provide: SERVICE_CONFIG_TOKEN, useValue: config },
      { provide: SQL_DB_TOKEN, useFactory: () => new SqlDbService(config.connectionString) },
      JwtAuthGuard,
      PermissionGuard,
      IdentityService,
      {
        provide: OutboxAndConsumerRunner,
        useFactory: (db: SqlDbService) => new OutboxAndConsumerRunner(db, config.rabbitmq),
        inject: [SQL_DB_TOKEN],
      },
    ],
  })
  class IdentityAppModule {}
  return IdentityAppModule;
}

export const defaultIdentityConfig = () => loadServiceConfig('identity');
