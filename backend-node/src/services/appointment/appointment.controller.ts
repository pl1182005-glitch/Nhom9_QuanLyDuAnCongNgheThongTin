import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { UnauthorizedException } from '../../common/errors';
import {
  type CurrentUser,
  CurrentUserParam,
  PermissionCodes,
  RequireAuth,
  RequirePermission,
} from '../../common/security';
import { AppointmentService } from './appointment.service';

@Controller('api/v1/appointments')
export class AppointmentController {
  constructor(private readonly appointmentService: AppointmentService) {}

  @Get('slots')
  getAvailableSlots(@Query('showroomId') showroomId?: string, @Query('date') date?: string) {
    return this.appointmentService.getAvailableSlots(showroomId, date);
  }

  @Get('slots/manage')
  @RequirePermission(PermissionCodes.AppointmentManage)
  getAllSlotsAdmin() {
    return this.appointmentService.getAllSlotsAdmin();
  }

  @Post('slots')
  @HttpCode(201)
  @RequirePermission(PermissionCodes.AppointmentManage)
  createSlot(@Body() body: unknown) {
    return this.appointmentService.createSlot(body);
  }

  @Patch('slots/:id')
  @RequirePermission(PermissionCodes.AppointmentManage)
  updateSlot(@Param('id') id: string, @Body() body: unknown) {
    return this.appointmentService.updateSlot(id, body);
  }

  @Post()
  @HttpCode(201)
  @RequireAuth()
  async book(
    @Body() body: unknown,
    @CurrentUserParam() actor: CurrentUser,
    @Req() req: Request & { correlationId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const created = await this.appointmentService.bookAppointment(
      body,
      actor,
      req.correlationId || 'unknown',
    );
    res.setHeader('Location', `/api/v1/appointments/${created.id}`);
    return created;
  }

  @Get('my')
  @RequireAuth()
  getMy(@CurrentUserParam() actor: CurrentUser) {
    if (!actor.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    return this.appointmentService.getMyAppointments(actor.userId);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequireAuth()
  cancelMy(
    @Param('id') id: string,
    @Body() body: { reason?: string } | undefined,
    @CurrentUserParam() actor: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.appointmentService.cancelMyAppointment(
      id,
      body?.reason,
      actor,
      req.correlationId || 'unknown',
    );
  }

  @Get()
  @RequirePermission(PermissionCodes.AppointmentManage)
  getAllScoped(
    @CurrentUserParam() actor: CurrentUser,
    @Query('showroomId') showroomId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.appointmentService.getAllScoped(
      actor,
      showroomId,
      status,
      Number(page || 1),
      Number(pageSize || 20),
    );
  }

  @Patch(':id/status')
  @RequirePermission(PermissionCodes.AppointmentManage)
  updateStatus(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUserParam() actor: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.appointmentService.updateAppointmentStatus(
      id,
      body,
      actor,
      req.correlationId || 'unknown',
    );
  }
}
