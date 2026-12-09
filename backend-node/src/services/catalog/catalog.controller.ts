import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { PermissionCodes, RequirePermission } from '../../common/security';
import { CatalogService, type CarQueryFilter } from './catalog.service';

function parseOptionalNumber(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function parseOptionalBool(val: unknown): boolean | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const s = String(val).trim().toLowerCase();
  if (s === 'true' || s === '1') return true;
  if (s === 'false' || s === '0') return false;
  return undefined;
}

function getQueryCI(query: Record<string, unknown>, key: string): unknown {
  const lower = key.toLowerCase();
  for (const [k, v] of Object.entries(query)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

@Controller('api/v1/brands')
export class BrandsController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get()
  getAll() {
    return this.catalogService.getBrands();
  }

  @Get('manage')
  @RequirePermission(PermissionCodes.BrandView)
  getAllAdmin() {
    return this.catalogService.getAllBrandsAdmin();
  }

  @Post()
  @HttpCode(201)
  @RequirePermission(PermissionCodes.BrandCreate)
  async create(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const created = await this.catalogService.createBrand(body);
    res.setHeader('Location', `/api/v1/brands?id=${created.id}`);
    return created;
  }

  @Put(':id')
  @RequirePermission(PermissionCodes.BrandUpdate)
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.catalogService.updateBrand(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission(PermissionCodes.BrandDelete)
  delete(@Param('id') id: string) {
    return this.catalogService.deleteBrand(id);
  }
}

@Controller('api/v1/segments')
export class SegmentsController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('lookups')
  getLookups() {
    return this.catalogService.getLookups();
  }
}

@Controller('api/v1/cars')
export class CarsController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('summary')
  getSummary() {
    return this.catalogService.getSummary();
  }

  @Get('manage')
  @RequirePermission(PermissionCodes.VehicleView)
  getAllAdmin() {
    return this.catalogService.getAllCarsAdmin();
  }

  @Post()
  @HttpCode(201)
  @RequirePermission(PermissionCodes.VehicleCreate)
  createCar(@Body() body: unknown, @Req() req: Request & { correlationId?: string }) {
    return this.catalogService.createCarModel(body, req.correlationId || 'unknown');
  }

  @Put(':id')
  @RequirePermission(PermissionCodes.VehicleUpdate)
  updateCar(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.catalogService.updateCarModel(id, body, req.correlationId || 'unknown');
  }

  @Patch(':id/status')
  @RequirePermission(PermissionCodes.VehiclePublish)
  updateCarStatus(@Param('id') id: string, @Body() body: unknown) {
    return this.catalogService.updateCarStatus(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission(PermissionCodes.VehicleDelete)
  deleteCar(@Param('id') id: string) {
    return this.catalogService.deleteCarModel(id);
  }

  @Post(':modelId/variants')
  @HttpCode(201)
  @RequirePermission(PermissionCodes.VehicleCreate)
  createVariant(@Param('modelId') modelId: string, @Body() body: unknown) {
    return this.catalogService.createVariant(modelId, body);
  }

  @Get()
  getCars(@Query() rawQuery: Record<string, unknown>) {
    const filter: CarQueryFilter = {
      q: getQueryCI(rawQuery, 'q') as string | undefined,
      brand: getQueryCI(rawQuery, 'brand') as string | undefined,
      segment: getQueryCI(rawQuery, 'segment') as string | undefined,
      bodyType: getQueryCI(rawQuery, 'bodyType') as string | undefined,
      fuelType: getQueryCI(rawQuery, 'fuelType') as string | undefined,
      minPrice: parseOptionalNumber(getQueryCI(rawQuery, 'minPrice')),
      maxPrice: parseOptionalNumber(getQueryCI(rawQuery, 'maxPrice')),
      year: parseOptionalNumber(getQueryCI(rawQuery, 'year')),
      seats: parseOptionalNumber(getQueryCI(rawQuery, 'seats')),
      minHp: parseOptionalNumber(getQueryCI(rawQuery, 'minHp')),
      featured: parseOptionalBool(getQueryCI(rawQuery, 'featured')),
      newRelease: parseOptionalBool(getQueryCI(rawQuery, 'newRelease')),
      sort: getQueryCI(rawQuery, 'sort') as string | undefined,
      page: parseOptionalNumber(getQueryCI(rawQuery, 'page')) ?? 1,
      pageSize: parseOptionalNumber(getQueryCI(rawQuery, 'pageSize')) ?? 12,
    };
    return this.catalogService.getCars(filter);
  }

  @Get(':slug')
  getBySlug(@Param('slug') slug: string) {
    return this.catalogService.getCarBySlug(slug);
  }
}

@Controller('api/v1/variants')
export class VariantsController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get(':id')
  getPricingLookup(@Param('id') id: string) {
    return this.catalogService.getVariantPricingLookup(id);
  }

  @Patch(':id/price')
  @RequirePermission(PermissionCodes.VehicleUpdate)
  updatePrice(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.catalogService.updateVariantPrice(id, body, req.correlationId || 'unknown');
  }
}

@Controller('api/v1/assets3d')
export class Assets3DController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get()
  @RequirePermission(PermissionCodes.Asset3DView)
  getAllAdmin() {
    return this.catalogService.getAllAssets3DAdmin();
  }

  @Put(':id')
  @RequirePermission(PermissionCodes.Asset3DUpdate)
  updateAsset(@Param('id') id: string, @Body() body: unknown) {
    return this.catalogService.updateAsset3D(id, body);
  }

  @Get('variant/:variantId')
  getByVariant(@Param('variantId') variantId: string) {
    return this.catalogService.getActiveAsset3DByVariant(variantId);
  }
}
