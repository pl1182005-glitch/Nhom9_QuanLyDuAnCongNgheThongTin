import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { UnauthorizedException } from '../../common/errors';
import {
  type CurrentUser,
  CurrentUserParam,
  PermissionCodes,
  RequireAuth,
  RequireInternalService,
  RequirePermission,
} from '../../common/security';
import { PaymentService } from './payment.service';

@Controller('api/v1/payments')
export class PaymentsController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post('deposit')
  @RequireInternalService()
  async processDeposit(
    @Body() body: unknown,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUserParam() user: CurrentUser,
    @Req() req: Request & { correlationId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!user.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    const result = await this.paymentService.processDeposit(
      body,
      idempotencyKey,
      user.userId,
      req.correlationId || 'unknown',
    );
    if (result.wasIdempotentReplay) {
      res.status(200);
    } else {
      res.status(201);
      res.setHeader('Location', `/api/v1/payments/${result.id}`);
    }
    return result;
  }

  @Get('my')
  @RequireAuth()
  getMy(@CurrentUserParam() user: CurrentUser) {
    if (!user.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    return this.paymentService.getMyPayments(user.userId);
  }

  @Get()
  @RequirePermission(PermissionCodes.PaymentView)
  getAll(
    @CurrentUserParam() actor: CurrentUser,
    @Query('showroomId') showroomId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.paymentService.getAllPaymentsScoped(
      actor,
      showroomId,
      Number(page || 1),
      Number(pageSize || 20),
    );
  }

  @Post(':id/refund')
  @HttpCode(200)
  @RequirePermission(PermissionCodes.PaymentRefund)
  refund(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUserParam() actor: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.paymentService.refundPayment(id, body, actor, req.correlationId || 'unknown');
  }
}
