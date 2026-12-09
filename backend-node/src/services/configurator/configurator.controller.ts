import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { UnauthorizedException } from '../../common/errors';
import {
  type CurrentUser,
  CurrentUserParam,
  PermissionCodes,
  RequireAuth,
  RequirePermission,
} from '../../common/security';
import { ConfiguratorService } from './configurator.service';

@Controller('api/v1/options')
export class OptionsController {
  constructor(private readonly configuratorService: ConfiguratorService) {}

  @Get('groups')
  getGroups(@Query('variantId') variantId?: string) {
    return this.configuratorService.getOptionCatalog(variantId);
  }

  @Get('manage')
  @RequirePermission(PermissionCodes.OptionView)
  getManage() {
    return this.configuratorService.getOptionCatalogAdmin();
  }

  @Post()
  @HttpCode(201)
  @RequirePermission(PermissionCodes.OptionCreate)
  createOption(@Body() body: unknown) {
    return this.configuratorService.createOption(body);
  }

  @Put(':id')
  @RequirePermission(PermissionCodes.OptionUpdate)
  updateOption(@Param('id') id: string, @Body() body: unknown) {
    return this.configuratorService.updateOption(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission(PermissionCodes.OptionDelete)
  deleteOption(@Param('id') id: string) {
    return this.configuratorService.deleteOption(id);
  }

  @Post('rules')
  @HttpCode(201)
  @RequirePermission(PermissionCodes.OptionCreate)
  createRule(@Body() body: unknown) {
    return this.configuratorService.createOptionRule(body);
  }

  @Delete('rules/:id')
  @HttpCode(204)
  @RequirePermission(PermissionCodes.OptionDelete)
  deleteRule(@Param('id') id: string) {
    return this.configuratorService.deleteOptionRule(id);
  }
}

@Controller('api/v1/configurations')
export class ConfigurationsController {
  constructor(private readonly configuratorService: ConfiguratorService) {}

  @Post('evaluate')
  @HttpCode(200)
  evaluate(@Body() body: unknown, @Req() req: Request & { correlationId?: string }) {
    return this.configuratorService.evaluate(body, req.correlationId || 'unknown');
  }

  @Post()
  @HttpCode(201)
  async save(
    @Body() body: unknown,
    @CurrentUserParam() user: CurrentUser,
    @Req() req: Request & { correlationId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const saved = await this.configuratorService.save(
      body,
      user.userId,
      req.correlationId || 'unknown',
    );
    res.setHeader('Location', `/api/v1/configurations/share/${saved.shareCode}`);
    return saved;
  }

  @Get('share/:shareCode')
  getByShareCode(@Param('shareCode') shareCode: string, @CurrentUserParam() user: CurrentUser) {
    return this.configuratorService.getByShareCode(shareCode, user.userId);
  }

  @Get('my')
  @RequireAuth()
  getMy(@CurrentUserParam() user: CurrentUser) {
    if (!user.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    return this.configuratorService.getMyConfigurations(user.userId);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAuth()
  async delete(@Param('id') id: string, @CurrentUserParam() user: CurrentUser) {
    await this.configuratorService.deleteConfiguration(id, user);
  }
}
