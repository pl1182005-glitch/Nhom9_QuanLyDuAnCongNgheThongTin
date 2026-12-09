import { Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { UnauthorizedException } from '../../common/errors';
import {
  type CurrentUser,
  CurrentUserParam,
  PermissionCodes,
  RequireAuth,
  RequirePermission,
} from '../../common/security';
import type { ForwardContext } from './sales-clients';
import { SalesService } from './sales.service';

function makeForwardCtx(req: Request & { correlationId?: string }, user: CurrentUser): ForwardContext {
  return {
    correlationId: req.correlationId || 'unknown',
    authHeader: user.rawAuthHeader || req.headers.authorization,
  };
}

@Controller('api/v1/quotations')
export class QuotationsController {
  constructor(private readonly salesService: SalesService) {}

  @Post()
  @HttpCode(201)
  @RequireAuth()
  async create(
    @Body() body: unknown,
    @CurrentUserParam() user: CurrentUser,
    @Req() req: Request & { correlationId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const created = await this.salesService.createQuotation(body, user, makeForwardCtx(req, user));
    res.setHeader('Location', `/api/v1/quotations/${created.id}`);
    return created;
  }

  @Get('my')
  @RequireAuth()
  getMy(@CurrentUserParam() user: CurrentUser) {
    if (!user.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    return this.salesService.getMyQuotations(user.userId);
  }

  @Get()
  @RequirePermission(PermissionCodes.OrderView)
  getAllScoped(
    @CurrentUserParam() user: CurrentUser,
    @Query('showroomId') showroomId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.salesService.getQuotationsScoped(
      user,
      showroomId,
      Number(page || 1),
      Number(pageSize || 20),
    );
  }
}

@Controller('api/v1/orders')
export class OrdersController {
  constructor(private readonly salesService: SalesService) {}

  @Post()
  @HttpCode(201)
  @RequireAuth()
  async create(
    @Body() body: unknown,
    @CurrentUserParam() user: CurrentUser,
    @Req() req: Request & { correlationId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const created = await this.salesService.createOrder(body, user, makeForwardCtx(req, user));
    res.setHeader('Location', `/api/v1/orders/${created.id}`);
    return created;
  }

  @Get('my')
  @RequireAuth()
  getMy(@CurrentUserParam() user: CurrentUser) {
    if (!user.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    return this.salesService.getMyOrders(user.userId);
  }

  @Get('reports/summary')
  @RequirePermission(PermissionCodes.ReportView)
  getReportsSummary(@CurrentUserParam() user: CurrentUser, @Query('showroomId') showroomId?: string) {
    return this.salesService.getSalesReportSummary(user, showroomId);
  }

  @Get()
  @RequirePermission(PermissionCodes.OrderView)
  getAllScoped(
    @CurrentUserParam() user: CurrentUser,
    @Query('showroomId') showroomId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.salesService.getOrdersScoped(
      user,
      showroomId,
      status,
      Number(page || 1),
      Number(pageSize || 20),
    );
  }

  @Get(':id')
  @RequireAuth()
  getById(@Param('id') id: string, @CurrentUserParam() user: CurrentUser) {
    return this.salesService.getOrderById(id, user);
  }

  @Post(':id/deposit')
  @HttpCode(200)
  @RequireAuth()
  payDeposit(
    @Param('id') id: string,
    @Body() body: unknown,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUserParam() user: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.salesService.payOrderDeposit(
      id,
      body,
      idempotencyKey,
      user,
      makeForwardCtx(req, user),
    );
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequireAuth()
  cancelMyOrder(
    @Param('id') id: string,
    @Body() body: { reason?: string } | undefined,
    @CurrentUserParam() user: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.salesService.cancelMyOrder(id, body?.reason, user, makeForwardCtx(req, user));
  }

  @Patch(':id/status')
  @RequireAuth()
  updateStatus(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUserParam() user: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.salesService.updateOrderStatus(id, body, user, makeForwardCtx(req, user));
  }
}
