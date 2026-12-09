import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { UnauthorizedException } from '../../common/errors';
import {
  type CurrentUser,
  CurrentUserParam,
  PermissionCodes,
  RequireAuth,
  RequireInternalServiceOnly,
  RequirePermission,
} from '../../common/security';
import { NotificationService } from './notification.service';

@Controller('api/v1/notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get('my')
  @RequireAuth()
  getMy(@CurrentUserParam() actor: CurrentUser, @Query('limit') limit?: string) {
    if (!actor.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    return this.notificationService.getMyNotifications(actor.userId, Number(limit || 30));
  }

  @Get('unread-count')
  @RequireAuth()
  getUnreadCount(@CurrentUserParam() actor: CurrentUser) {
    if (!actor.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    return this.notificationService.getUnreadCount(actor.userId);
  }

  @Patch(':id/read')
  @HttpCode(204)
  @RequireAuth()
  async markRead(@Param('id') id: string, @CurrentUserParam() actor: CurrentUser) {
    if (!actor.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    await this.notificationService.markAsRead(id, actor.userId);
  }

  @Post('read-all')
  @HttpCode(200)
  @RequireAuth()
  markAllRead(@CurrentUserParam() actor: CurrentUser) {
    if (!actor.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    return this.notificationService.markAllAsRead(actor.userId);
  }

  @Get('stream')
  @RequireAuth()
  stream(
    @CurrentUserParam() actor: CurrentUser,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!actor.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ status: 'ok' })}\n\n`);

    const unsubscribe = this.notificationService.subscribeUser(actor.userId, (notification) => {
      res.write(`event: notification\ndata: ${JSON.stringify(notification)}\n\n`);
    });
    const heartbeat = setInterval(() => {
      res.write(`: keepalive\n\n`);
    }, 25_000);
    heartbeat.unref();

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
      res.end();
    });
  }

  @Post('internal/dispatch')
  @HttpCode(200)
  @RequireInternalServiceOnly()
  dispatchInternal(
    @Body() body: unknown,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.notificationService.dispatchInternal(body, req.correlationId || 'unknown');
  }

  @Get('templates')
  @RequirePermission(PermissionCodes.SystemManage)
  getTemplates() {
    return this.notificationService.getTemplates();
  }

  @Put('templates/:id')
  @RequirePermission(PermissionCodes.SystemManage)
  updateTemplate(@Param('id') id: string, @Body() body: unknown) {
    return this.notificationService.updateTemplate(id, body);
  }
}
