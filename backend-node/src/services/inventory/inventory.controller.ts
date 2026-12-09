import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { UnauthorizedException } from '../../common/errors';
import {
  type CurrentUser,
  CurrentUserParam,
  PermissionCodes,
  RequireInternalService,
  RequirePermission,
} from '../../common/security';
import { InventoryService } from './inventory.service';

@Controller('api/v1/showrooms')
export class ShowroomsController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  getAll() {
    return this.inventoryService.getShowrooms();
  }

  @Get('manage')
  @RequirePermission(PermissionCodes.ShowroomManage)
  getAllAdmin() {
    return this.inventoryService.getAllShowroomsAdmin();
  }

  @Post()
  @HttpCode(201)
  @RequirePermission(PermissionCodes.ShowroomManage)
  create(@Body() body: unknown) {
    return this.inventoryService.createShowroom(body);
  }

  @Put(':id')
  @RequirePermission(PermissionCodes.ShowroomManage)
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.inventoryService.updateShowroom(id, body);
  }
}

@Controller('api/v1/inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('availability')
  getAvailability(@Query('modelSlug') modelSlug?: string, @Query('showroomId') showroomId?: string) {
    return this.inventoryService.getAvailability(modelSlug, showroomId);
  }

  @Get('vehicles')
  @RequirePermission(PermissionCodes.InventoryView)
  getVehicles(
    @CurrentUserParam() actor: CurrentUser,
    @Query('showroomId') showroomId?: string,
    @Query('status') status?: string,
  ) {
    return this.inventoryService.getVehiclesScoped(actor, showroomId, status);
  }

  @Post('vehicles')
  @HttpCode(201)
  @RequirePermission(PermissionCodes.InventoryManage)
  stockInVehicle(
    @Body() body: unknown,
    @CurrentUserParam() actor: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.inventoryService.stockInVehicle(body, actor, req.correlationId || 'unknown');
  }

  @Patch('vehicles/:id/status')
  @RequirePermission(PermissionCodes.InventoryManage)
  updateVehicleStatus(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUserParam() actor: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.inventoryService.updateVehicleStatus(id, body, actor, req.correlationId || 'unknown');
  }

  @Delete('vehicles/:id')
  @HttpCode(204)
  @RequirePermission(PermissionCodes.InventoryManage)
  deleteVehicle(@Param('id') id: string, @CurrentUserParam() actor: CurrentUser) {
    return this.inventoryService.deleteVehicle(id, actor);
  }

  @Post('reservations')
  @HttpCode(201)
  @RequireInternalService()
  async reserve(
    @Body() body: unknown,
    @CurrentUserParam() user: CurrentUser,
    @Req() req: Request & { correlationId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!user.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    const reservation = await this.inventoryService.reserveVehicle(
      body,
      user.userId,
      req.correlationId || 'unknown',
    );
    res.setHeader('Location', `/api/v1/inventory/reservations/${reservation.reservationId}`);
    return reservation;
  }

  @Post('reservations/:id/release')
  @HttpCode(204)
  @RequireInternalService()
  async release(
    @Param('id') id: string,
    @Body() body: { reason?: string; allowConvertedRelease?: boolean } | undefined,
    @CurrentUserParam() user: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    await this.inventoryService.releaseReservation(
      id,
      body?.reason || 'MANUAL_RELEASE',
      user,
      true,
      Boolean(body?.allowConvertedRelease),
      req.correlationId || 'unknown',
    );
  }

  @Post('reservations/:id/confirm')
  @HttpCode(204)
  @RequireInternalService()
  async confirm(
    @Param('id') id: string,
    @CurrentUserParam() user: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    await this.inventoryService.confirmReservationSold(
      id,
      user,
      true,
      req.correlationId || 'unknown',
    );
  }
}
