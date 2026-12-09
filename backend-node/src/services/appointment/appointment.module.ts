import { Module, Type } from '@nestjs/common';
import { loadServiceConfig, type ServiceConfig } from '../../common/config';
import { HealthController, SERVICE_CONFIG_TOKEN, SQL_DB_TOKEN } from '../../common/http';
import { OutboxAndConsumerRunner } from '../../common/messaging';
import { InternalServiceTokenProvider, JwtAuthGuard, PermissionGuard } from '../../common/security';
import { SqlDbService } from '../../common/sql';
import { AppointmentController } from './appointment.controller';
import { AppointmentService } from './appointment.service';

export function createAppointmentModule(config: ServiceConfig): Type<unknown> {
  const db = new SqlDbService(config.connectionString);
  const s2sProvider = new InternalServiceTokenProvider(config.jwt.secretKey);
  const messagingRunner = new OutboxAndConsumerRunner(db, config.rabbitmq);

  @Module({
    controllers: [HealthController, AppointmentController],
    providers: [
      { provide: SERVICE_CONFIG_TOKEN, useValue: config },
      { provide: SQL_DB_TOKEN, useValue: db },
      { provide: InternalServiceTokenProvider, useValue: s2sProvider },
      { provide: OutboxAndConsumerRunner, useValue: messagingRunner },
      JwtAuthGuard,
      PermissionGuard,
      AppointmentService,
    ],
  })
  class AppointmentAppModule {}

  return AppointmentAppModule;
}

export function defaultAppointmentConfig(): ServiceConfig {
  return loadServiceConfig('appointment');
}
