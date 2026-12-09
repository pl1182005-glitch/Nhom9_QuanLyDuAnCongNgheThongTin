import { Controller, Get, Inject, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { ServiceConfig } from '../../common/config';
import { ForbiddenException, NotFoundException } from '../../common/errors';
import { SERVICE_CONFIG_TOKEN } from '../../common/http';
import { type CurrentUser, CurrentUserParam, RequireAuth, RoleNames } from '../../common/security';

@Controller('gateway')
export class GatewayInfoController {
  constructor(@Inject(SERVICE_CONFIG_TOKEN) private readonly config: ServiceConfig) {}

  @Get('info')
  @RequireAuth()
  info(@CurrentUserParam() user: CurrentUser, @Res({ passthrough: true }) res: Response) {
    if (!this.config.isDevelopment) {
      throw new NotFoundException('Endpoint', '/gateway/info');
    }
    if (!user.hasRole(RoleNames.SuperAdmin)) {
      throw new ForbiddenException('Chỉ tài khoản SuperAdmin mới được xem cấu hình định tuyến Gateway.');
    }
    res.setHeader('Cache-Control', 'no-store');
    return {
      service: 'AUTO360.Gateway',
      proxy: 'NestJS Reverse Proxy',
      architecture: 'Microservices',
      routes: [
        '/api/v1/auth -> Identity.API',
        '/api/v1/users -> Identity.API',
        '/api/v1/roles -> Identity.API',
        '/api/v1/permissions -> Identity.API',
        '/api/v1/audit-logs -> Identity.API',
        '/api/v1/brands -> Catalog.API',
        '/api/v1/segments -> Catalog.API',
        '/api/v1/cars -> Catalog.API',
        '/api/v1/variants -> Catalog.API',
        '/api/v1/assets3d -> Catalog.API',
        '/api/v1/options -> Configurator.API',
        '/api/v1/configurations -> Configurator.API',
        '/api/v1/showrooms -> Inventory.API',
        '/api/v1/inventory -> Inventory.API',
        '/api/v1/quotations -> Sales.API',
        '/api/v1/orders -> Sales.API',
        '/api/v1/payments -> Payment.API',
        '/api/v1/appointments -> Appointment.API',
        '/api/v1/cms -> Cms.API',
        '/api/v1/notifications -> Notification.API',
        '/storage -> Catalog.API',
      ],
    };
  }
}
