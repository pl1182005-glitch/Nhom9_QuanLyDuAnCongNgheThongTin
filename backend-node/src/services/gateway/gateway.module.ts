import { Module } from '@nestjs/common';
import { loadServiceConfig, type ServiceConfig } from '../../common/config';
import { HealthController, SERVICE_CONFIG_TOKEN } from '../../common/http';
import { JwtAuthGuard } from '../../common/security';
import { GatewayInfoController } from './gateway.controller';

export function createGatewayModule(config: ServiceConfig) {
  @Module({
    controllers: [HealthController, GatewayInfoController],
    providers: [
      { provide: SERVICE_CONFIG_TOKEN, useValue: config },
      JwtAuthGuard,
    ],
  })
  class GatewayAppModule {}
  return GatewayAppModule;
}

export const defaultGatewayConfig = () => loadServiceConfig('gateway');
