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
import { PaymentsController } from './payment.controller';
import { PaymentService } from './payment.service';

export function createPaymentModule(config: ServiceConfig) {
  @Module({
    controllers: [HealthController, PaymentsController],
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
      PaymentService,
      {
        provide: OutboxAndConsumerRunner,
        useFactory: (db: SqlDbService) => new OutboxAndConsumerRunner(db, config.rabbitmq),
        inject: [SQL_DB_TOKEN],
      },
    ],
  })
  class PaymentAppModule {}
  return PaymentAppModule;
}

export const defaultPaymentConfig = () => loadServiceConfig('payment');
