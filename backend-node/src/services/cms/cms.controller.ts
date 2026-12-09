import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  type CurrentUser,
  CurrentUserParam,
  PermissionCodes,
  RequirePermission,
} from '../../common/security';
import { CmsService } from './cms.service';

@Controller('api/v1/cms')
export class CmsController {
  constructor(private readonly cmsService: CmsService) {}

  // ---- Banners ----
  @Get('banners')
  getPublicBanners(@Query('placement') placement?: string) {
    return this.cmsService.getBanners(false, placement);
  }

  @Get('banners/manage')
  @RequirePermission(PermissionCodes.CmsManage)
  getAdminBanners(@Query('placement') placement?: string) {
    return this.cmsService.getBanners(true, placement);
  }

  @Post('banners')
  @HttpCode(201)
  @RequirePermission(PermissionCodes.CmsManage)
  createBanner(@Body() body: unknown) {
    return this.cmsService.createBanner(body);
  }

  @Put('banners/:id')
  @RequirePermission(PermissionCodes.CmsManage)
  updateBanner(@Param('id') id: string, @Body() body: unknown) {
    return this.cmsService.updateBanner(id, body);
  }

  @Delete('banners/:id')
  @HttpCode(204)
  @RequirePermission(PermissionCodes.CmsManage)
  deleteBanner(@Param('id') id: string) {
    return this.cmsService.deleteBanner(id);
  }

  // ---- Articles ----
  @Get('articles')
  getPublicArticles(@Query('category') category?: string) {
    return this.cmsService.getArticles(false, category);
  }

  @Get('articles/manage')
  @RequirePermission(PermissionCodes.CmsManage)
  getAdminArticles(@Query('category') category?: string) {
    return this.cmsService.getArticles(true, category);
  }

  @Get('articles/:slug')
  getArticleBySlug(@Param('slug') slug: string, @CurrentUserParam() actor: CurrentUser) {
    const canManage = actor.hasPermission(PermissionCodes.CmsManage);
    return this.cmsService.getArticleBySlug(slug, canManage);
  }

  @Post('articles')
  @HttpCode(201)
  @RequirePermission(PermissionCodes.CmsManage)
  createArticle(@Body() body: unknown, @CurrentUserParam() actor: CurrentUser) {
    return this.cmsService.createArticle(body, actor);
  }

  @Put('articles/:id')
  @RequirePermission(PermissionCodes.CmsManage)
  updateArticle(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUserParam() actor: CurrentUser,
  ) {
    return this.cmsService.updateArticle(id, body, actor);
  }

  @Delete('articles/:id')
  @HttpCode(204)
  @RequirePermission(PermissionCodes.CmsManage)
  deleteArticle(@Param('id') id: string) {
    return this.cmsService.deleteArticle(id);
  }

  // ---- Promotions ----
  @Get('promotions')
  getPublicPromotions(@Query('brand') brand?: string) {
    return this.cmsService.getPromotions(false, brand);
  }

  @Get('promotions/manage')
  @RequirePermission(PermissionCodes.CmsManage)
  getAdminPromotions(@Query('brand') brand?: string) {
    return this.cmsService.getPromotions(true, brand);
  }

  @Post('promotions')
  @HttpCode(201)
  @RequirePermission(PermissionCodes.CmsManage)
  createPromotion(@Body() body: unknown, @Req() req: Request & { correlationId?: string }) {
    return this.cmsService.createPromotion(body, req.correlationId || 'unknown');
  }

  @Put('promotions/:id')
  @RequirePermission(PermissionCodes.CmsManage)
  updatePromotion(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.cmsService.updatePromotion(id, body, req.correlationId || 'unknown');
  }

  @Delete('promotions/:id')
  @HttpCode(204)
  @RequirePermission(PermissionCodes.CmsManage)
  deletePromotion(@Param('id') id: string) {
    return this.cmsService.deletePromotion(id);
  }

  // ---- Static Pages ----
  @Get('pages')
  @RequirePermission(PermissionCodes.CmsManage)
  getAllPages() {
    return this.cmsService.getPages(true);
  }

  @Get('pages/:slug')
  getPageBySlug(@Param('slug') slug: string) {
    return this.cmsService.getPageBySlug(slug);
  }

  @Put('pages')
  @RequirePermission(PermissionCodes.CmsManage)
  upsertPage(@Body() body: unknown) {
    return this.cmsService.upsertPage(body);
  }

  // ---- System Settings ----
  @Get('settings/public')
  getPublicSettings() {
    return this.cmsService.getPublicSettings();
  }

  @Get('settings')
  @RequirePermission(PermissionCodes.SystemManage)
  getAllSettings() {
    return this.cmsService.getAllSettings();
  }

  @Put('settings/:key')
  @RequirePermission(PermissionCodes.SystemManage)
  upsertSetting(
    @Param('key') key: string,
    @Body() body: unknown,
    @CurrentUserParam() actor: CurrentUser,
  ) {
    return this.cmsService.upsertSetting(key, body, actor);
  }
}
