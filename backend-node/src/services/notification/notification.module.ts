import { Module, Type } from '@nestjs/common';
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
import { NotificationController } from './notification.controller';
import {
  createNotificationEventHandlers,
  NotificationRealtimeBus,
  NotificationService,
} from './notification.service';

export function createNotificationModule(config: ServiceConfig): Type<unknown> {
  const db = new SqlDbService(config.connectionString);
  const s2sProvider = new InternalServiceTokenProvider(config.jwt.secretKey);
  const realtimeBus = new NotificationRealtimeBus();
  const handlers = createNotificationEventHandlers(realtimeBus);
  const messagingRunner = new OutboxAndConsumerRunner(
    db,
    config.rabbitmq,
    'notification.events.queue',
    handlers,
  );

  @Module({
    controllers: [HealthController, NotificationController],
    providers: [
      { provide: SERVICE_CONFIG_TOKEN, useValue: config },
      { provide: SQL_DB_TOKEN, useValue: db },
      { provide: InternalServiceTokenProvider, useValue: s2sProvider },
      { provide: NotificationRealtimeBus, useValue: realtimeBus },
      { provide: OutboxAndConsumerRunner, useValue: messagingRunner },
      JwtAuthGuard,
      PermissionGuard,
      InternalServiceGuard,
      NotificationService,
    ],
  })
  class NotificationAppModule {}

  return NotificationAppModule;
}

export function defaultNotificationConfig(): ServiceConfig {
  return loadServiceConfig('notification');
}
