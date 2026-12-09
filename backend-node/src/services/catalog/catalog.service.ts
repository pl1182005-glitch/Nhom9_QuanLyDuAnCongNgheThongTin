import { existsSync } from 'node:fs';
import { dirname, basename, join } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { ServiceConfig } from '../../common/config';
import {
  BusinessRuleException,
  ConflictException,
  createPagedResult,
  NotFoundException,
  type PagedResult,
  ValidationServiceException,
} from '../../common/errors';
import { SERVICE_CONFIG_TOKEN, SQL_DB_TOKEN } from '../../common/http';
import { EventRoutingKeys, type IntegrationEventHandler } from '../../common/messaging';
import { isSqlUniqueViolation, type SqlDbService, type SqlExecutor, type SqlParams } from '../../common/sql';
import { createUuidV7, isUuid, normalizeGuid } from '../../common/uuid';

export interface BrandDto {
  id: string;
  name: string;
  slug: string;
  country: string;
  description: string | null;
  logoUrl: string | null;
  displayOrder: number;
  isActive: boolean;
  modelCount: number;
}

export interface CarCardDto {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  brandName: string;
  brandSlug: string;
  segmentName: string;
  bodyTypeName: string;
  launchYear: number;
  isFeatured: boolean;
  isNewRelease: boolean;
  startingPrice: number;
  maxHorsepower: number;
  has3DModel: boolean;
  thumbnailUrl: string | null;
  variantCount: number;
}

export interface CarSpecificationDto {
  category: string;
  specKey: string;
  specLabel: string;
  specValue: string;
  unit: string | null;
}

export interface CarVariantDetailDto {
  id: string;
  name: string;
  slug: string;
  trimCode: string;
  modelYear: number;
  basePrice: number;
  depositAmount: number;
  fuelTypeName: string;
  fuelBadge: string;
  seats: number;
  doors: number;
  horsepower: number;
  torqueNm: number;
  accelerationZeroToHundred: number | null;
  topSpeedKmh: number | null;
  drivetrain: string;
  transmission: string;
  isDefaultVariant: boolean;
  has3DAsset: boolean;
  specifications?: CarSpecificationDto[];
}

export interface CarGalleryItemDto {
  url: string;
  thumbnailUrl: string;
  alt: string;
  imageType: string;
}

export interface CarDetailDto {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  brandName: string;
  brandSlug: string;
  segmentName: string;
  bodyTypeName: string;
  launchYear: number;
  isIllustrativeData: boolean;
  variants: CarVariantDetailDto[];
  images: string[];
  gallery: CarGalleryItemDto[];
}

export interface Asset3DDetailDto {
  id: string;
  carVariantId: string;
  version: number;
  assetName: string;
  glbPath: string;
  fileSizeBytes: number;
  sha256Checksum: string;
  fallbackImageUrl: string;
  isPlaceholder: boolean;
  materialMappings: Array<{
    semanticRole: string;
    targetMaterialPattern: string;
    useRegex: boolean;
    defaultHexColor: string | null;
  }>;
  meshMappings: Array<{
    optionCode: string;
    targetMeshPattern: string;
    actionType: string;
    defaultVisible: boolean;
  }>;
  cameraPresets: Array<{
    code: string;
    label: string;
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
  }>;
}

export interface CatalogSummaryDto {
  brands: number;
  carModels: number;
  carVariants: number;
  assets3D: number;
  database: string;
}

export interface VariantPricingLookupDto {
  id: string;
  carModelId: string;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  variantSlug: string;
  basePrice: number;
  depositAmount: number;
  thumbnailUrl: string | null;
}

export interface CarQueryFilter {
  q?: string;
  brand?: string;
  segment?: string;
  bodyType?: string;
  fuelType?: string;
  minPrice?: number;
  maxPrice?: number;
  year?: number;
  seats?: number;
  minHp?: number;
  featured?: boolean;
  newRelease?: boolean;
  sort?: string;
  page?: number;
  pageSize?: number;
}

const createBrandSchema = z.object({
  name: z.string().trim().min(1, 'Tên thương hiệu không được để trống.').max(100),
  country: z.string().trim().min(1, 'Quốc gia không được để trống.').max(80),
  description: z.string().max(2000).optional().nullable(),
  displayOrder: z.number().int().optional().default(10),
});

const updatePriceSchema = z.object({
  newBasePrice: z.number().min(0, 'Giá niêm yết phải >= 0.'),
  newDepositAmount: z.number().min(0, 'Tiền đặt cọc phải >= 0.').optional().nullable(),
});

const updateBrandSchema = z.object({
  name: z.string().trim().min(1).max(100),
  country: z.string().trim().min(1).max(80),
  description: z.string().max(2000).optional().nullable(),
  displayOrder: z.number().int().min(0).max(999).optional().default(10),
  isActive: z.boolean().optional().default(true),
});

const createCarModelSchema = z.object({
  brandId: z.string().uuid(),
  segmentId: z.string().uuid(),
  bodyTypeId: z.string().uuid(),
  fuelTypeId: z.string().uuid(),
  name: z.string().trim().min(2).max(150),
  tagline: z.string().trim().max(250).optional().nullable(),
  description: z.string().max(5000).optional().nullable(),
  launchYear: z.number().int().min(1990).max(2100).optional().default(2026),
  status: z.enum(['Draft', 'Published', 'Archived']).optional().default('Draft'),
  isFeatured: z.boolean().optional().default(false),
  isNewRelease: z.boolean().optional().default(true),
  thumbnailUrl: z.string().trim().max(500).optional().nullable(),
  defaultVariantName: z.string().trim().min(1).max(150).optional().default('Standard'),
  trimCode: z.string().trim().min(1).max(40).optional().default('STD'),
  basePrice: z.number().min(0),
  depositAmount: z.number().min(0).optional(),
  seats: z.number().int().min(1).max(12).optional().default(4),
  doors: z.number().int().min(2).max(6).optional().default(2),
  horsepower: z.number().int().min(50).max(3000).optional().default(400),
  torqueNm: z.number().int().min(50).max(3000).optional().default(500),
  drivetrain: z.string().trim().max(40).optional().default('AWD'),
  transmission: z.string().trim().max(80).optional().default('8-Speed PDK'),
});

const updateCarModelSchema = z.object({
  brandId: z.string().uuid(),
  segmentId: z.string().uuid(),
  bodyTypeId: z.string().uuid(),
  name: z.string().trim().min(2).max(150),
  tagline: z.string().trim().max(250).optional().nullable(),
  description: z.string().max(5000).optional().nullable(),
  launchYear: z.number().int().min(1990).max(2100),
  isFeatured: z.boolean().optional().default(false),
  isNewRelease: z.boolean().optional().default(false),
});

const updateCarStatusSchema = z.object({
  status: z.enum(['Draft', 'Published', 'Archived']),
});

const createVariantSchema = z.object({
  fuelTypeId: z.string().uuid(),
  name: z.string().trim().min(1).max(150),
  trimCode: z.string().trim().min(1).max(40),
  modelYear: z.number().int().min(1990).max(2100).optional().default(2026),
  basePrice: z.number().min(0),
  depositAmount: z.number().min(0).optional(),
  seats: z.number().int().min(1).max(12).optional().default(4),
  doors: z.number().int().min(2).max(6).optional().default(2),
  horsepower: z.number().int().min(50).max(3000).optional().default(400),
  torqueNm: z.number().int().min(50).max(3000).optional().default(500),
  drivetrain: z.string().trim().max(40).optional().default('AWD'),
  transmission: z.string().trim().max(80).optional().default('Automatic'),
  status: z.enum(['Draft', 'Published', 'Archived']).optional().default('Published'),
});

const updateAsset3DSchema = z.object({
  assetName: z.string().trim().min(2).max(150),
  glbPath: z.string().trim().min(2).max(500).refine(
    (p) => p.startsWith('/storage/') || p.startsWith('/models/'),
    'Đường dẫn 3D phải bắt đầu bằng /storage/ hoặc /models/.',
  ),
  fallbackImageUrl: z.string().trim().min(2).max(500),
  isPlaceholder: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export interface AdminCarModelDto {
  id: string;
  brandId: string;
  brandName: string;
  segmentId: string;
  segmentName: string;
  bodyTypeId: string;
  bodyTypeName: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  launchYear: number;
  status: string;
  isFeatured: boolean;
  isNewRelease: boolean;
  variants: Array<{
    id: string;
    name: string;
    slug: string;
    trimCode: string;
    modelYear: number;
    basePrice: number;
    depositAmount: number;
    horsepower: number;
    torqueNm: number;
    status: string;
    has3DAsset: boolean;
  }>;
}

export interface AdminAsset3DSummaryDto {
  id: string;
  carVariantId: string;
  brandName: string;
  modelName: string;
  variantName: string;
  version: number;
  assetName: string;
  glbPath: string;
  fileSizeBytes: number;
  fallbackImageUrl: string;
  isPlaceholder: boolean;
  isActive: boolean;
  materialMappingCount: number;
  meshMappingCount: number;
  cameraPresetCount: number;
}

export function toAsciiSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable()
export class CatalogService {
  constructor(
    @Inject(SQL_DB_TOKEN) private readonly db: SqlDbService,
    @Inject(SERVICE_CONFIG_TOKEN) private readonly config: ServiceConfig,
  ) {}

  async getSummary(): Promise<CatalogSummaryDto> {
    const row = await this.db.queryOne<{
      brands: number;
      carModels: number;
      carVariants: number;
      assets3D: number;
    }>(`
      SELECT
        (SELECT COUNT(*) FROM [Brands] WHERE [IsDeleted] = 0 AND [IsActive] = 1) AS brands,
        (SELECT COUNT(*) FROM [CarModels] WHERE [IsDeleted] = 0 AND [Status] = 'Published') AS carModels,
        (SELECT COUNT(*) FROM [CarVariants] v
          INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
          WHERE v.[IsDeleted] = 0 AND v.[Status] = 'Published'
            AND m.[IsDeleted] = 0 AND m.[Status] = 'Published') AS carVariants,
        (SELECT COUNT(*) FROM [Car3DAssets] a
          INNER JOIN [CarVariants] v ON v.[Id] = a.[CarVariantId]
          WHERE a.[IsDeleted] = 0 AND a.[IsActive] = 1
            AND v.[IsDeleted] = 0 AND v.[Status] = 'Published') AS assets3D
    `);

    return {
      brands: Number(row?.brands ?? 0),
      carModels: Number(row?.carModels ?? 0),
      carVariants: Number(row?.carVariants ?? 0),
      assets3D: Number(row?.assets3D ?? 0),
      database: this.config.isDevelopment
        ? 'auto360_catalog_db (Microsoft SQL Server)'
        : 'AUTO360 Catalog Service',
    };
  }

  async getBrands(): Promise<BrandDto[]> {
    const rows = await this.db.query<{
      Id: string;
      Name: string;
      Slug: string;
      Country: string;
      Description: string | null;
      LogoUrl: string | null;
      DisplayOrder: number;
      IsActive: boolean;
      ModelCount: number;
    }>(`
      SELECT
        b.[Id], b.[Name], b.[Slug], b.[Country], b.[Description], b.[LogoUrl],
        b.[DisplayOrder], b.[IsActive],
        (SELECT COUNT(*) FROM [CarModels] m
         WHERE m.[BrandId] = b.[Id] AND m.[IsDeleted] = 0 AND m.[Status] = 'Published') AS ModelCount
      FROM [Brands] b
      WHERE b.[IsDeleted] = 0 AND b.[IsActive] = 1
      ORDER BY b.[DisplayOrder] ASC
    `);

    return rows.map((b) => ({
      id: normalizeGuid(b.Id),
      name: b.Name,
      slug: b.Slug,
      country: b.Country,
      description: b.Description ?? null,
      logoUrl: b.LogoUrl ?? null,
      displayOrder: Number(b.DisplayOrder),
      isActive: Boolean(b.IsActive),
      modelCount: Number(b.ModelCount),
    }));
  }

  async createBrand(body: unknown): Promise<BrandDto> {
    const parsed = createBrandSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'request';
        (errs[key] ||= []).push(issue.message);
      }
      throw new ValidationServiceException(errs);
    }

    const req = parsed.data;
    const slug = toAsciiSlug(req.name);
    if (!slug) {
      throw new BusinessRuleException(
        'INVALID_BRAND_SLUG',
        'Tên thương hiệu phải chứa ít nhất một ký tự chữ hoặc số hợp lệ.',
      );
    }

    const exists = await this.db.queryOne<{ Id: string }>(
      `SELECT TOP (1) [Id] FROM [Brands] WHERE [Slug] = @Slug AND [IsDeleted] = 0`,
      { Slug: slug },
    );
    if (exists) {
      throw new ConflictException('BRAND_SLUG_EXISTS', `Thương hiệu với slug '${slug}' đã tồn tại.`);
    }

    const id = createUuidV7();
    const now = new Date();
    const logoUrl = '/storage/images/poc-coupe-fallback.svg';

    try {
      await this.db.execute(
        `INSERT INTO [Brands]
          ([Id], [Name], [Slug], [Country], [Description], [LogoUrl], [BannerUrl], [IsActive], [DisplayOrder], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt])
         VALUES
          (@Id, @Name, @Slug, @Country, @Description, @LogoUrl, @BannerUrl, 1, @DisplayOrder, @CreatedAt, NULL, 0, NULL)`,
        {
          Id: id,
          Name: req.name,
          Slug: slug,
          Country: req.country,
          Description: req.description?.trim() || null,
          LogoUrl: logoUrl,
          BannerUrl: logoUrl,
          DisplayOrder: req.displayOrder,
          CreatedAt: now,
        },
      );
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('BRAND_SLUG_EXISTS', `Thương hiệu với slug '${slug}' đã tồn tại.`);
      }
      throw err;
    }

    return {
      id,
      name: req.name,
      slug,
      country: req.country,
      description: req.description?.trim() || null,
      logoUrl,
      displayOrder: req.displayOrder,
      isActive: true,
      modelCount: 0,
    };
  }

  async getLookups() {
    const [segments, bodyTypes, fuelTypes] = await Promise.all([
      this.db.query<{
        Id: string;
        Name: string;
        Slug: string;
        Description: string | null;
        DisplayOrder: number;
      }>(`SELECT [Id], [Name], [Slug], [Description], [DisplayOrder] FROM [Segments] ORDER BY [DisplayOrder] ASC`),
      this.db.query<{
        Id: string;
        Name: string;
        Slug: string;
        IconName: string | null;
        DisplayOrder: number;
      }>(`SELECT [Id], [Name], [Slug], [IconName], [DisplayOrder] FROM [BodyTypes] ORDER BY [DisplayOrder] ASC`),
      this.db.query<{
        Id: string;
        Name: string;
        Slug: string;
        BadgeLabel: string;
        DisplayOrder: number;
      }>(`SELECT [Id], [Name], [Slug], [BadgeLabel], [DisplayOrder] FROM [FuelTypes] ORDER BY [DisplayOrder] ASC`),
    ]);

    return {
      segments: segments.map((s) => ({
        id: normalizeGuid(s.Id),
        name: s.Name,
        slug: s.Slug,
        description: s.Description ?? null,
        displayOrder: Number(s.DisplayOrder),
      })),
      bodyTypes: bodyTypes.map((b) => ({
        id: normalizeGuid(b.Id),
        name: b.Name,
        slug: b.Slug,
        iconName: b.IconName ?? null,
        displayOrder: Number(b.DisplayOrder),
      })),
      fuelTypes: fuelTypes.map((f) => ({
        id: normalizeGuid(f.Id),
        name: f.Name,
        slug: f.Slug,
        badgeLabel: f.BadgeLabel,
        displayOrder: Number(f.DisplayOrder),
      })),
    };
  }

  async getCars(f: CarQueryFilter): Promise<PagedResult<CarCardDto>> {
    const page = Math.max(1, Number.isFinite(f.page) ? Number(f.page) : 1);
    const pageSize = Math.min(100, Math.max(1, Number.isFinite(f.pageSize) ? Number(f.pageSize) : 12));
    const offset = (page - 1) * pageSize;

    const where: string[] = [
      `m.[IsDeleted] = 0`,
      `m.[Status] = 'Published'`,
      `b.[IsDeleted] = 0`,
      `b.[IsActive] = 1`,
    ];
    const params: SqlParams = {};

    if (f.q && f.q.trim()) {
      params.SearchTerm = `%${f.q.trim()}%`;
      where.push(`(m.[Name] LIKE @SearchTerm OR b.[Name] LIKE @SearchTerm OR (m.[Tagline] IS NOT NULL AND m.[Tagline] LIKE @SearchTerm))`);
    }
    if (f.brand && f.brand.trim()) {
      params.BrandSlug = f.brand.trim();
      where.push(`b.[Slug] = @BrandSlug`);
    }
    if (f.segment && f.segment.trim()) {
      params.SegmentSlug = f.segment.trim();
      where.push(`s.[Slug] = @SegmentSlug`);
    }
    if (f.bodyType && f.bodyType.trim()) {
      params.BodyTypeSlug = f.bodyType.trim();
      where.push(`bt.[Slug] = @BodyTypeSlug`);
    }
    if (f.year !== undefined) {
      params.LaunchYear = f.year;
      where.push(`m.[LaunchYear] = @LaunchYear`);
    }
    if (f.featured !== undefined) {
      params.Featured = f.featured ? 1 : 0;
      where.push(`m.[IsFeatured] = @Featured`);
    }
    if (f.newRelease !== undefined) {
      params.NewRelease = f.newRelease ? 1 : 0;
      where.push(`m.[IsNewRelease] = @NewRelease`);
    }

    const variantConds: string[] = [
      `v.[CarModelId] = m.[Id]`,
      `v.[IsDeleted] = 0`,
      `v.[Status] = 'Published'`,
    ];
    let hasVariantFilter = false;
    if (f.fuelType && f.fuelType.trim()) {
      hasVariantFilter = true;
      params.FuelSlug = f.fuelType.trim();
      variantConds.push(`ft.[Slug] = @FuelSlug`);
    }
    if (f.minPrice !== undefined) {
      hasVariantFilter = true;
      params.MinPrice = f.minPrice;
      variantConds.push(`v.[BasePrice] > 0 AND v.[BasePrice] >= @MinPrice`);
    }
    if (f.maxPrice !== undefined) {
      hasVariantFilter = true;
      params.MaxPrice = f.maxPrice;
      variantConds.push(`v.[BasePrice] > 0 AND v.[BasePrice] <= @MaxPrice`);
    }
    if (f.seats !== undefined) {
      hasVariantFilter = true;
      params.Seats = f.seats;
      variantConds.push(`v.[Seats] = @Seats`);
    }
    if (f.minHp !== undefined) {
      hasVariantFilter = true;
      params.MinHp = f.minHp;
      variantConds.push(`v.[Horsepower] >= @MinHp`);
    }

    if (hasVariantFilter) {
      where.push(
        `EXISTS (SELECT 1 FROM [CarVariants] v INNER JOIN [FuelTypes] ft ON ft.[Id] = v.[FuelTypeId] WHERE ${variantConds.join(' AND ')})`,
      );
    }

    const fromClause = `
      FROM [CarModels] m
      INNER JOIN [Brands] b ON b.[Id] = m.[BrandId]
      INNER JOIN [Segments] s ON s.[Id] = m.[SegmentId]
      INNER JOIN [BodyTypes] bt ON bt.[Id] = m.[BodyTypeId]
      WHERE ${where.join(' AND ')}
    `;

    const countRow = await this.db.queryOne<{ total: number }>(`SELECT COUNT(*) AS total ${fromClause}`, params);
    const total = Number(countRow?.total ?? 0);

    let orderBy: string;
    switch (f.sort) {
      case 'price_asc':
        orderBy = `COALESCE((SELECT MIN(CASE WHEN v.[BasePrice] > 0 THEN v.[BasePrice] END) FROM [CarVariants] v WHERE v.[CarModelId] = m.[Id] AND v.[IsDeleted] = 0 AND v.[Status] = 'Published'), 999999999999999.00) ASC`;
        break;
      case 'price_desc':
        orderBy = `COALESCE((SELECT MAX(v.[BasePrice]) FROM [CarVariants] v WHERE v.[CarModelId] = m.[Id] AND v.[IsDeleted] = 0 AND v.[Status] = 'Published'), 0.00) DESC`;
        break;
      case 'hp_desc':
        orderBy = `COALESCE((SELECT MAX(v.[Horsepower]) FROM [CarVariants] v WHERE v.[CarModelId] = m.[Id] AND v.[IsDeleted] = 0 AND v.[Status] = 'Published'), 0) DESC`;
        break;
      default:
        orderBy = `m.[IsFeatured] DESC, b.[DisplayOrder] ASC, m.[Name] ASC`;
        break;
    }

    const rows = await this.db.query<{
      Id: string;
      Name: string;
      Slug: string;
      Tagline: string | null;
      BrandName: string;
      BrandSlug: string;
      SegmentName: string;
      BodyTypeName: string;
      LaunchYear: number;
      IsFeatured: boolean;
      IsNewRelease: boolean;
      StartingPrice: number;
      MaxHorsepower: number;
      Has3DModel: number;
      ThumbnailUrl: string | null;
      VariantCount: number;
    }>(
      `SELECT
        m.[Id], m.[Name], m.[Slug], m.[Tagline],
        b.[Name] AS BrandName, b.[Slug] AS BrandSlug,
        s.[Name] AS SegmentName, bt.[Name] AS BodyTypeName,
        m.[LaunchYear], m.[IsFeatured], m.[IsNewRelease],
        COALESCE((SELECT MIN(v.[BasePrice]) FROM [CarVariants] v WHERE v.[CarModelId] = m.[Id] AND v.[IsDeleted] = 0 AND v.[Status] = 'Published'), 0) AS StartingPrice,
        COALESCE((SELECT MAX(v.[Horsepower]) FROM [CarVariants] v WHERE v.[CarModelId] = m.[Id] AND v.[IsDeleted] = 0 AND v.[Status] = 'Published'), 0) AS MaxHorsepower,
        CASE WHEN EXISTS (
          SELECT 1 FROM [CarVariants] v
          INNER JOIN [Car3DAssets] a ON a.[CarVariantId] = v.[Id]
          WHERE v.[CarModelId] = m.[Id] AND v.[IsDeleted] = 0 AND v.[Status] = 'Published'
            AND a.[IsDeleted] = 0 AND a.[IsActive] = 1
        ) THEN 1 ELSE 0 END AS Has3DModel,
        (SELECT TOP (1) i.[Url] FROM [CarImages] i WHERE i.[CarModelId] = m.[Id] ORDER BY i.[DisplayOrder] ASC) AS ThumbnailUrl,
        (SELECT COUNT(*) FROM [CarVariants] v WHERE v.[CarModelId] = m.[Id] AND v.[IsDeleted] = 0 AND v.[Status] = 'Published') AS VariantCount
      ${fromClause}
      ORDER BY ${orderBy}
      OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY`,
      { ...params, Offset: offset, PageSize: pageSize },
    );

    const items: CarCardDto[] = rows.map((r) => ({
      id: normalizeGuid(r.Id),
      name: r.Name,
      slug: r.Slug,
      tagline: r.Tagline ?? null,
      brandName: r.BrandName,
      brandSlug: r.BrandSlug,
      segmentName: r.SegmentName,
      bodyTypeName: r.BodyTypeName,
      launchYear: Number(r.LaunchYear),
      isFeatured: Boolean(r.IsFeatured),
      isNewRelease: Boolean(r.IsNewRelease),
      startingPrice: Number(r.StartingPrice),
      maxHorsepower: Number(r.MaxHorsepower),
      has3DModel: Boolean(r.Has3DModel),
      thumbnailUrl: r.ThumbnailUrl ?? null,
      variantCount: Number(r.VariantCount),
    }));

    return createPagedResult(items, page, pageSize, total);
  }

  async getCarBySlug(slug: string): Promise<CarDetailDto> {
    const model = await this.db.queryOne<{
      Id: string;
      Name: string;
      Slug: string;
      Tagline: string | null;
      Description: string | null;
      BrandName: string;
      BrandSlug: string;
      SegmentName: string;
      BodyTypeName: string;
      LaunchYear: number;
      IsIllustrativeData: boolean;
    }>(
      `SELECT
        m.[Id], m.[Name], m.[Slug], m.[Tagline], m.[Description],
        b.[Name] AS BrandName, b.[Slug] AS BrandSlug,
        s.[Name] AS SegmentName, bt.[Name] AS BodyTypeName,
        m.[LaunchYear], m.[IsIllustrativeData]
      FROM [CarModels] m
      INNER JOIN [Brands] b ON b.[Id] = m.[BrandId]
      INNER JOIN [Segments] s ON s.[Id] = m.[SegmentId]
      INNER JOIN [BodyTypes] bt ON bt.[Id] = m.[BodyTypeId]
      WHERE m.[Slug] = @Slug AND m.[IsDeleted] = 0 AND m.[Status] = 'Published'
        AND b.[IsDeleted] = 0 AND b.[IsActive] = 1`,
      { Slug: slug },
    );

    if (!model) {
      throw new NotFoundException('CarModel', slug);
    }

    const [variantRows, imageRows, specRows] = await Promise.all([
      this.db.query<{
        Id: string;
        Name: string;
        Slug: string;
        TrimCode: string;
        ModelYear: number;
        BasePrice: number;
        DepositAmount: number;
        FuelTypeName: string;
        FuelBadge: string;
        Seats: number;
        Doors: number;
        Horsepower: number;
        TorqueNm: number;
        AccelerationZeroToHundred: number | null;
        TopSpeedKmh: number | null;
        Drivetrain: string;
        Transmission: string;
        IsDefaultVariant: boolean;
        Has3DAsset: number;
      }>(
        `SELECT
          v.[Id], v.[Name], v.[Slug], v.[TrimCode], v.[ModelYear],
          v.[BasePrice], v.[DepositAmount],
          ft.[Name] AS FuelTypeName, ft.[BadgeLabel] AS FuelBadge,
          v.[Seats], v.[Doors], v.[Horsepower], v.[TorqueNm],
          v.[AccelerationZeroToHundred], v.[TopSpeedKmh],
          v.[Drivetrain], v.[Transmission], v.[IsDefaultVariant],
          CASE WHEN EXISTS (
            SELECT 1 FROM [Car3DAssets] a
            WHERE a.[CarVariantId] = v.[Id] AND a.[IsDeleted] = 0 AND a.[IsActive] = 1
          ) THEN 1 ELSE 0 END AS Has3DAsset
        FROM [CarVariants] v
        INNER JOIN [FuelTypes] ft ON ft.[Id] = v.[FuelTypeId]
        WHERE v.[CarModelId] = @ModelId AND v.[IsDeleted] = 0 AND v.[Status] = 'Published'
        ORDER BY v.[BasePrice] ASC`,
        { ModelId: model.Id },
      ),
      this.db.query<{ Url: string; AltText: string | null; ImageType: string }>(
        `SELECT [Url], [AltText], [ImageType] FROM [CarImages] WHERE [CarModelId] = @ModelId ORDER BY [DisplayOrder] ASC`,
        { ModelId: model.Id },
      ),
      this.db.query<{
        CarVariantId: string;
        Category: string;
        SpecKey: string;
        SpecLabel: string;
        SpecValue: string;
        Unit: string | null;
      }>(
        `SELECT s.[CarVariantId], s.[Category], s.[SpecKey], s.[SpecLabel], s.[SpecValue], s.[Unit]
        FROM [CarSpecifications] s
        INNER JOIN [CarVariants] v ON v.[Id] = s.[CarVariantId]
        WHERE v.[CarModelId] = @ModelId AND v.[IsDeleted] = 0 AND v.[Status] = 'Published'
        ORDER BY s.[DisplayOrder] ASC`,
        { ModelId: model.Id },
      ),
    ]);

    const specsByVariant = new Map<string, CarSpecificationDto[]>();
    for (const s of specRows) {
      const key = normalizeGuid(s.CarVariantId);
      const list = specsByVariant.get(key) ?? [];
      list.push({
        category: s.Category,
        specKey: s.SpecKey,
        specLabel: s.SpecLabel,
        specValue: s.SpecValue,
        unit: s.Unit ?? null,
      });
      specsByVariant.set(key, list);
    }

    const resolveThumbUrl = (rawUrl: string): string => {
      if (!rawUrl.startsWith('/storage/')) return rawUrl;
      const rel = rawUrl.slice('/storage/'.length);
      const dir = dirname(rel);
      const file = basename(rel);
      if (!file || dir.endsWith('/thumbs') || dir === 'thumbs') return rawUrl;
      const thumbRel = `${dir}/thumbs/${file}`;
      const thumbDisk = join(this.config.workspaceRoot, 'storage', ...thumbRel.split('/'));
      return existsSync(thumbDisk) ? `/storage/${thumbRel}` : rawUrl;
    };

    return {
      id: normalizeGuid(model.Id),
      name: model.Name,
      slug: model.Slug,
      tagline: model.Tagline ?? null,
      description: model.Description ?? null,
      brandName: model.BrandName,
      brandSlug: model.BrandSlug,
      segmentName: model.SegmentName,
      bodyTypeName: model.BodyTypeName,
      launchYear: Number(model.LaunchYear),
      isIllustrativeData: Boolean(model.IsIllustrativeData),
      variants: variantRows.map((v) => {
        const variantId = normalizeGuid(v.Id);
        const variantSpecs = specsByVariant.get(variantId);
        return {
          id: variantId,
          name: v.Name,
          slug: v.Slug,
          trimCode: v.TrimCode,
          modelYear: Number(v.ModelYear),
          basePrice: Number(v.BasePrice),
          depositAmount: Number(v.DepositAmount),
          fuelTypeName: v.FuelTypeName,
          fuelBadge: v.FuelBadge,
          seats: Number(v.Seats),
          doors: Number(v.Doors),
          horsepower: Number(v.Horsepower),
          torqueNm: Number(v.TorqueNm),
          accelerationZeroToHundred:
            v.AccelerationZeroToHundred !== null && v.AccelerationZeroToHundred !== undefined
              ? Number(v.AccelerationZeroToHundred)
              : null,
          topSpeedKmh:
            v.TopSpeedKmh !== null && v.TopSpeedKmh !== undefined ? Number(v.TopSpeedKmh) : null,
          drivetrain: v.Drivetrain,
          transmission: v.Transmission,
          isDefaultVariant: Boolean(v.IsDefaultVariant),
          has3DAsset: Boolean(v.Has3DAsset),
          ...(variantSpecs && variantSpecs.length > 0 ? { specifications: variantSpecs } : {}),
        };
      }),
      images: imageRows.map((i) => i.Url),
      gallery: imageRows.map((i) => ({
        url: i.Url,
        thumbnailUrl: resolveThumbUrl(i.Url),
        alt: i.AltText?.trim() || `${model.BrandName} ${model.Name}`,
        imageType: i.ImageType,
      })),
    };
  }

  async getVariantPricingLookup(variantId: string): Promise<VariantPricingLookupDto> {
    if (!isUuid(variantId)) {
      throw new NotFoundException('CarVariant', variantId);
    }

    const row = await this.db.queryOne<{
      Id: string;
      CarModelId: string;
      BrandName: string;
      ModelName: string;
      ModelSlug: string;
      VariantName: string;
      VariantSlug: string;
      BasePrice: number;
      DepositAmount: number;
      ThumbnailUrl: string | null;
    }>(
      `SELECT
        v.[Id], v.[CarModelId],
        b.[Name] AS BrandName,
        m.[Name] AS ModelName, m.[Slug] AS ModelSlug,
        v.[Name] AS VariantName, v.[Slug] AS VariantSlug,
        v.[BasePrice], v.[DepositAmount],
        (SELECT TOP (1) i.[Url] FROM [CarImages] i WHERE i.[CarModelId] = m.[Id] ORDER BY i.[DisplayOrder] ASC) AS ThumbnailUrl
      FROM [CarVariants] v
      INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
      INNER JOIN [Brands] b ON b.[Id] = m.[BrandId]
      WHERE v.[Id] = @VariantId AND v.[IsDeleted] = 0 AND v.[Status] = 'Published'
        AND m.[IsDeleted] = 0 AND m.[Status] = 'Published'
        AND b.[IsDeleted] = 0 AND b.[IsActive] = 1`,
      { VariantId: variantId },
    );

    if (!row) {
      throw new NotFoundException('CarVariant', variantId);
    }

    return {
      id: normalizeGuid(row.Id),
      carModelId: normalizeGuid(row.CarModelId),
      brandName: row.BrandName,
      modelName: row.ModelName,
      modelSlug: row.ModelSlug,
      variantName: row.VariantName,
      variantSlug: row.VariantSlug,
      basePrice: Number(row.BasePrice),
      depositAmount: Number(row.DepositAmount),
      thumbnailUrl: row.ThumbnailUrl ?? null,
    };
  }

  async updateVariantPrice(
    variantId: string,
    body: unknown,
    correlationId: string,
  ): Promise<CarVariantDetailDto> {
    if (!isUuid(variantId)) {
      throw new NotFoundException('CarVariant', variantId);
    }

    const parsed = updatePriceSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'request';
        (errs[key] ||= []).push(issue.message);
      }
      throw new ValidationServiceException(errs);
    }

    const req = parsed.data;
    return await this.db.withTransaction(async (tx) => {
      const existing = await tx.queryOne<{
        Id: string;
        CarModelId: string;
        Name: string;
        Slug: string;
        TrimCode: string;
        ModelYear: number;
        BasePrice: number;
        DepositAmount: number;
        FuelTypeName: string;
        FuelBadge: string;
        Seats: number;
        Doors: number;
        Horsepower: number;
        TorqueNm: number;
        AccelerationZeroToHundred: number | null;
        TopSpeedKmh: number | null;
        Drivetrain: string;
        Transmission: string;
        IsDefaultVariant: boolean;
        Has3DAsset: number;
      }>(
        `SELECT
          v.[Id], v.[CarModelId], v.[Name], v.[Slug], v.[TrimCode], v.[ModelYear],
          v.[BasePrice], v.[DepositAmount],
          ft.[Name] AS FuelTypeName, ft.[BadgeLabel] AS FuelBadge,
          v.[Seats], v.[Doors], v.[Horsepower], v.[TorqueNm],
          v.[AccelerationZeroToHundred], v.[TopSpeedKmh],
          v.[Drivetrain], v.[Transmission], v.[IsDefaultVariant],
          CASE WHEN EXISTS (
            SELECT 1 FROM [Car3DAssets] a
            WHERE a.[CarVariantId] = v.[Id] AND a.[IsDeleted] = 0 AND a.[IsActive] = 1
          ) THEN 1 ELSE 0 END AS Has3DAsset
        FROM [CarVariants] v
        INNER JOIN [FuelTypes] ft ON ft.[Id] = v.[FuelTypeId]
        WHERE v.[Id] = @VariantId AND v.[IsDeleted] = 0`,
        { VariantId: variantId },
      );

      if (!existing) {
        throw new NotFoundException('CarVariant', variantId);
      }

      const oldPrice = Number(existing.BasePrice);
      const newDeposit =
        req.newDepositAmount !== undefined && req.newDepositAmount !== null
          ? req.newDepositAmount
          : req.newBasePrice <= 0
            ? 0
            : Math.max(50_000_000, Math.round((req.newBasePrice * 0.05) / 10_000_000) * 10_000_000);

      await tx.execute(
        `UPDATE [CarVariants]
         SET [BasePrice] = @NewBasePrice, [DepositAmount] = @NewDepositAmount, [UpdatedAt] = @UpdatedAt
         WHERE [Id] = @VariantId AND [IsDeleted] = 0`,
        {
          NewBasePrice: req.newBasePrice,
          NewDepositAmount: newDeposit,
          UpdatedAt: new Date(),
          VariantId: variantId,
        },
      );

      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.CarPriceChangedV1,
        producer: 'AUTO360.Catalog.API',
        correlationId,
        carVariantId: normalizeGuid(existing.Id),
        carModelId: normalizeGuid(existing.CarModelId),
        variantSlug: existing.Slug,
        oldBasePrice: oldPrice,
        newBasePrice: req.newBasePrice,
        newDepositAmount: newDeposit,
      });

      return {
        id: normalizeGuid(existing.Id),
        name: existing.Name,
        slug: existing.Slug,
        trimCode: existing.TrimCode,
        modelYear: Number(existing.ModelYear),
        basePrice: req.newBasePrice,
        depositAmount: newDeposit,
        fuelTypeName: existing.FuelTypeName,
        fuelBadge: existing.FuelBadge,
        seats: Number(existing.Seats),
        doors: Number(existing.Doors),
        horsepower: Number(existing.Horsepower),
        torqueNm: Number(existing.TorqueNm),
        accelerationZeroToHundred:
          existing.AccelerationZeroToHundred !== null && existing.AccelerationZeroToHundred !== undefined
            ? Number(existing.AccelerationZeroToHundred)
            : null,
        topSpeedKmh:
          existing.TopSpeedKmh !== null && existing.TopSpeedKmh !== undefined
            ? Number(existing.TopSpeedKmh)
            : null,
        drivetrain: existing.Drivetrain,
        transmission: existing.Transmission,
        isDefaultVariant: Boolean(existing.IsDefaultVariant),
        has3DAsset: Boolean(existing.Has3DAsset),
      };
    });
  }

  async getActiveAsset3DByVariant(variantId: string): Promise<Asset3DDetailDto> {
    if (!isUuid(variantId)) {
      throw new NotFoundException('Car3DAsset', variantId);
    }

    const asset = await this.db.queryOne<{
      Id: string;
      CarVariantId: string;
      Version: number;
      AssetName: string;
      GlbPath: string;
      FileSizeBytes: number;
      Sha256Checksum: string;
      FallbackImageUrl: string;
      IsPlaceholder: boolean;
    }>(
      `SELECT TOP (1)
        a.[Id], a.[CarVariantId], a.[Version], a.[AssetName], a.[GlbPath],
        a.[FileSizeBytes], a.[Sha256Checksum], a.[FallbackImageUrl], a.[IsPlaceholder]
      FROM [Car3DAssets] a
      INNER JOIN [CarVariants] v ON v.[Id] = a.[CarVariantId]
      INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
      INNER JOIN [Brands] b ON b.[Id] = m.[BrandId]
      WHERE a.[CarVariantId] = @VariantId AND a.[IsDeleted] = 0 AND a.[IsActive] = 1
        AND v.[IsDeleted] = 0 AND v.[Status] = 'Published'
        AND m.[IsDeleted] = 0 AND m.[Status] = 'Published'
        AND b.[IsDeleted] = 0 AND b.[IsActive] = 1`,
      { VariantId: variantId },
    );

    if (!asset) {
      throw new NotFoundException('Car3DAsset', variantId);
    }

    const [materials, meshes, cameras] = await Promise.all([
      this.db.query<{
        SemanticRole: string;
        TargetMaterialPattern: string;
        UseRegex: boolean;
        DefaultHexColor: string | null;
      }>(
        `SELECT [SemanticRole], [TargetMaterialPattern], [UseRegex], [DefaultHexColor]
         FROM [MaterialMappings] WHERE [Car3DAssetId] = @AssetId`,
        { AssetId: asset.Id },
      ),
      this.db.query<{
        OptionCode: string;
        TargetMeshPattern: string;
        ActionType: string;
        DefaultVisible: boolean;
      }>(
        `SELECT [OptionCode], [TargetMeshPattern], [ActionType], [DefaultVisible]
         FROM [MeshMappings] WHERE [Car3DAssetId] = @AssetId`,
        { AssetId: asset.Id },
      ),
      this.db.query<{
        PresetCode: string;
        Label: string;
        PosX: number;
        PosY: number;
        PosZ: number;
        TargetX: number;
        TargetY: number;
        TargetZ: number;
        Fov: number;
      }>(
        `SELECT [PresetCode], [Label], [PosX], [PosY], [PosZ], [TargetX], [TargetY], [TargetZ], [Fov]
         FROM [CameraPresets] WHERE [Car3DAssetId] = @AssetId ORDER BY [DisplayOrder] ASC`,
        { AssetId: asset.Id },
      ),
    ]);

    return {
      id: normalizeGuid(asset.Id),
      carVariantId: normalizeGuid(asset.CarVariantId),
      version: Number(asset.Version),
      assetName: asset.AssetName,
      glbPath: asset.GlbPath,
      fileSizeBytes: Number(asset.FileSizeBytes),
      sha256Checksum: asset.Sha256Checksum,
      fallbackImageUrl: asset.FallbackImageUrl,
      isPlaceholder: Boolean(asset.IsPlaceholder),
      materialMappings: materials.map((m) => ({
        semanticRole: m.SemanticRole,
        targetMaterialPattern: m.TargetMaterialPattern,
        useRegex: Boolean(m.UseRegex),
        defaultHexColor: m.DefaultHexColor ?? null,
      })),
      meshMappings: meshes.map((m) => ({
        optionCode: m.OptionCode,
        targetMeshPattern: m.TargetMeshPattern,
        actionType: m.ActionType,
        defaultVisible: Boolean(m.DefaultVisible),
      })),
      cameraPresets: cameras.map((c) => ({
        code: c.PresetCode,
        label: c.Label,
        position: [Number(c.PosX), Number(c.PosY), Number(c.PosZ)],
        target: [Number(c.TargetX), Number(c.TargetY), Number(c.TargetZ)],
        fov: Number(c.Fov),
      })),
    };
  }

  // ==================== ADMIN CATALOG CRUD ====================
  async getAllBrandsAdmin(): Promise<BrandDto[]> {
    const rows = await this.db.query<{
      Id: string;
      Name: string;
      Slug: string;
      Country: string;
      Description: string | null;
      LogoUrl: string | null;
      DisplayOrder: number;
      IsActive: boolean;
      ModelCount: number;
    }>(`
      SELECT
        b.[Id], b.[Name], b.[Slug], b.[Country], b.[Description], b.[LogoUrl],
        b.[DisplayOrder], b.[IsActive],
        (SELECT COUNT(*) FROM [CarModels] m WHERE m.[BrandId] = b.[Id] AND m.[IsDeleted] = 0) AS ModelCount
      FROM [Brands] b
      WHERE b.[IsDeleted] = 0
      ORDER BY b.[DisplayOrder] ASC, b.[Name] ASC
    `);
    return rows.map((b) => ({
      id: normalizeGuid(b.Id),
      name: b.Name,
      slug: b.Slug,
      country: b.Country,
      description: b.Description ?? null,
      logoUrl: b.LogoUrl ?? null,
      displayOrder: Number(b.DisplayOrder),
      isActive: Boolean(b.IsActive),
      modelCount: Number(b.ModelCount),
    }));
  }

  async updateBrand(id: string, body: unknown): Promise<BrandDto> {
    if (!isUuid(id)) throw new NotFoundException('Brand', id);
    const parsed = updateBrandSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const i of parsed.error.issues) (errs[i.path.join('.') || 'request'] ||= []).push(i.message);
      throw new ValidationServiceException(errs);
    }
    const req = parsed.data;
    const existing = await this.db.queryOne<{ Id: string; Slug: string; LogoUrl: string | null }>(
      `SELECT [Id], [Slug], [LogoUrl] FROM [Brands] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: id },
    );
    if (!existing) throw new NotFoundException('Brand', id);

    const slug = toAsciiSlug(req.name) || existing.Slug;
    try {
      await this.db.execute(
        `UPDATE [Brands]
         SET [Name] = @Name, [Slug] = @Slug, [Country] = @Country, [Description] = @Description,
             [DisplayOrder] = @Order, [IsActive] = @Active, [UpdatedAt] = @Now
         WHERE [Id] = @Id`,
        {
          Id: id,
          Name: req.name,
          Slug: slug,
          Country: req.country,
          Description: req.description?.trim() || null,
          Order: req.displayOrder,
          Active: req.isActive ? 1 : 0,
          Now: new Date(),
        },
      );
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('BRAND_SLUG_EXISTS', `Slug thương hiệu '${slug}' đã tồn tại.`);
      }
      throw err;
    }

    const cnt = await this.db.queryOne<{ c: number }>(
      `SELECT COUNT(*) AS c FROM [CarModels] WHERE [BrandId] = @Id AND [IsDeleted] = 0`,
      { Id: id },
    );
    return {
      id: normalizeGuid(existing.Id),
      name: req.name,
      slug,
      country: req.country,
      description: req.description?.trim() || null,
      logoUrl: existing.LogoUrl ?? null,
      displayOrder: req.displayOrder,
      isActive: req.isActive,
      modelCount: Number(cnt?.c ?? 0),
    };
  }

  async deleteBrand(id: string): Promise<void> {
    if (!isUuid(id)) throw new NotFoundException('Brand', id);
    const activeModels = await this.db.queryOne<{ c: number }>(
      `SELECT COUNT(*) AS c FROM [CarModels] WHERE [BrandId] = @Id AND [IsDeleted] = 0`,
      { Id: id },
    );
    if (Number(activeModels?.c ?? 0) > 0) {
      throw new BusinessRuleException(
        'BRAND_HAS_MODELS',
        'Không thể xóa thương hiệu vẫn còn mẫu xe đang hoạt động. Vui lòng lưu trữ hoặc xóa mẫu xe trước.',
      );
    }
    const affected = await this.db.execute(
      `UPDATE [Brands] SET [IsDeleted] = 1, [IsActive] = 0, [DeletedAt] = @Now, [UpdatedAt] = @Now WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Now: new Date(), Id: id },
    );
    if (affected === 0) throw new NotFoundException('Brand', id);
  }

  async getAllCarsAdmin(): Promise<AdminCarModelDto[]> {
    const [models, variants] = await Promise.all([
      this.db.query<{
        Id: string;
        BrandId: string;
        BrandName: string;
        SegmentId: string;
        SegmentName: string;
        BodyTypeId: string;
        BodyTypeName: string;
        Name: string;
        Slug: string;
        Tagline: string | null;
        Description: string | null;
        LaunchYear: number;
        Status: string;
        IsFeatured: boolean;
        IsNewRelease: boolean;
      }>(`
        SELECT m.[Id], m.[BrandId], b.[Name] AS BrandName, m.[SegmentId], s.[Name] AS SegmentName,
               m.[BodyTypeId], bt.[Name] AS BodyTypeName, m.[Name], m.[Slug], m.[Tagline],
               m.[Description], m.[LaunchYear], m.[Status], m.[IsFeatured], m.[IsNewRelease]
        FROM [CarModels] m
        INNER JOIN [Brands] b ON b.[Id] = m.[BrandId]
        INNER JOIN [Segments] s ON s.[Id] = m.[SegmentId]
        INNER JOIN [BodyTypes] bt ON bt.[Id] = m.[BodyTypeId]
        WHERE m.[IsDeleted] = 0
        ORDER BY b.[DisplayOrder] ASC, m.[Name] ASC
      `),
      this.db.query<{
        Id: string;
        CarModelId: string;
        Name: string;
        Slug: string;
        TrimCode: string;
        ModelYear: number;
        BasePrice: number;
        DepositAmount: number;
        Horsepower: number;
        TorqueNm: number;
        Status: string;
        Has3DAsset: number;
      }>(`
        SELECT v.[Id], v.[CarModelId], v.[Name], v.[Slug], v.[TrimCode], v.[ModelYear],
               v.[BasePrice], v.[DepositAmount], v.[Horsepower], v.[TorqueNm], v.[Status],
               CASE WHEN EXISTS (SELECT 1 FROM [Car3DAssets] a WHERE a.[CarVariantId] = v.[Id] AND a.[IsDeleted] = 0 AND a.[IsActive] = 1) THEN 1 ELSE 0 END AS Has3DAsset
        FROM [CarVariants] v
        WHERE v.[IsDeleted] = 0
        ORDER BY v.[BasePrice] ASC
      `),
    ]);

    const varMap = new Map<string, AdminCarModelDto['variants']>();
    for (const v of variants) {
      const mid = normalizeGuid(v.CarModelId);
      const arr = varMap.get(mid) || [];
      arr.push({
        id: normalizeGuid(v.Id),
        name: v.Name,
        slug: v.Slug,
        trimCode: v.TrimCode,
        modelYear: Number(v.ModelYear),
        basePrice: Number(v.BasePrice),
        depositAmount: Number(v.DepositAmount),
        horsepower: Number(v.Horsepower),
        torqueNm: Number(v.TorqueNm),
        status: v.Status,
        has3DAsset: Boolean(v.Has3DAsset),
      });
      varMap.set(mid, arr);
    }

    return models.map((m) => {
      const mid = normalizeGuid(m.Id);
      return {
        id: mid,
        brandId: normalizeGuid(m.BrandId),
        brandName: m.BrandName,
        segmentId: normalizeGuid(m.SegmentId),
        segmentName: m.SegmentName,
        bodyTypeId: normalizeGuid(m.BodyTypeId),
        bodyTypeName: m.BodyTypeName,
        name: m.Name,
        slug: m.Slug,
        tagline: m.Tagline ?? null,
        description: m.Description ?? null,
        launchYear: Number(m.LaunchYear),
        status: m.Status,
        isFeatured: Boolean(m.IsFeatured),
        isNewRelease: Boolean(m.IsNewRelease),
        variants: varMap.get(mid) || [],
      };
    });
  }

  async createCarModel(body: unknown, correlationId: string): Promise<AdminCarModelDto> {
    const parsed = createCarModelSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const i of parsed.error.issues) (errs[i.path.join('.') || 'request'] ||= []).push(i.message);
      throw new ValidationServiceException(errs);
    }
    const req = parsed.data;
    const slug = toAsciiSlug(req.name);
    if (!slug) throw new BusinessRuleException('INVALID_SLUG', 'Tên mẫu xe không hợp lệ.');

    const modelId = createUuidV7();
    const variantId = createUuidV7();
    const variantSlug = `${slug}-${toAsciiSlug(req.defaultVariantName) || 'standard'}`;
    const deposit =
      req.depositAmount !== undefined
        ? req.depositAmount
        : Math.max(50_000_000, Math.round((req.basePrice * 0.05) / 10_000_000) * 10_000_000);
    const now = new Date();

    try {
      await this.db.withTransaction(async (tx) => {
        await tx.execute(
          `INSERT INTO [CarModels]
            ([Id], [BrandId], [SegmentId], [BodyTypeId], [Name], [Slug], [Tagline], [Description],
             [LaunchYear], [Status], [IsFeatured], [IsNewRelease], [ViewCount], [IsIllustrativeData],
             [SeoTitle], [SeoDescription], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt])
           VALUES
            (@Id, @BrandId, @SegmentId, @BodyTypeId, @Name, @Slug, @Tagline, @Description,
             @LaunchYear, @Status, @IsFeatured, @IsNewRelease, 0, 1,
             @Name, @Tagline, @Now, NULL, 0, NULL)`,
          {
            Id: modelId,
            BrandId: req.brandId,
            SegmentId: req.segmentId,
            BodyTypeId: req.bodyTypeId,
            Name: req.name,
            Slug: slug,
            Tagline: req.tagline || null,
            Description: req.description || null,
            LaunchYear: req.launchYear,
            Status: req.status,
            IsFeatured: req.isFeatured ? 1 : 0,
            IsNewRelease: req.isNewRelease ? 1 : 0,
            Now: now,
          },
        );

        await tx.execute(
          `INSERT INTO [CarVariants]
            ([Id], [CarModelId], [FuelTypeId], [Name], [Slug], [TrimCode], [ModelYear],
             [BasePrice], [DepositAmount], [Seats], [Doors], [Horsepower], [TorqueNm],
             [AccelerationZeroToHundred], [TopSpeedKmh], [Drivetrain], [Transmission],
             [Status], [IsDefaultVariant], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt])
           VALUES
            (@Id, @ModelId, @FuelTypeId, @Name, @Slug, @TrimCode, @Year,
             @BasePrice, @Deposit, @Seats, @Doors, @Hp, @Torque,
             NULL, NULL, @Drivetrain, @Transmission,
             @Status, 1, @Now, NULL, 0, NULL)`,
          {
            Id: variantId,
            ModelId: modelId,
            FuelTypeId: req.fuelTypeId,
            Name: req.defaultVariantName,
            Slug: variantSlug,
            TrimCode: req.trimCode,
            Year: req.launchYear,
            BasePrice: req.basePrice,
            Deposit: deposit,
            Seats: req.seats,
            Doors: req.doors,
            Hp: req.horsepower,
            Torque: req.torqueNm,
            Drivetrain: req.drivetrain,
            Transmission: req.transmission,
            Status: req.status,
            Now: now,
          },
        );

        await tx.execute(
          `INSERT INTO [CarImages] ([Id], [CarModelId], [CarVariantId], [Url], [AltText], [ImageType], [DisplayOrder], [IsPrimary])
           VALUES (@Id, @ModelId, @VariantId, @Url, @Alt, 'Gallery', 1, 1)`,
          {
            Id: createUuidV7(),
            ModelId: modelId,
            VariantId: variantId,
            Url: req.thumbnailUrl || '/storage/images/poc-coupe-fallback.svg',
            Alt: req.name,
          },
        );

        await tx.enqueueOutbox({
          eventType: EventRoutingKeys.CarModelCreatedV1,
          producer: 'AUTO360.Catalog.API',
          correlationId,
          carModelId: modelId,
          slug,
          name: req.name,
        });
      });
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('CAR_SLUG_EXISTS', `Mẫu xe '${slug}' đã tồn tại.`);
      }
      throw err;
    }

    const all = await this.getAllCarsAdmin();
    return all.find((m) => m.id === modelId)!;
  }

  async updateCarModel(id: string, body: unknown, correlationId: string): Promise<AdminCarModelDto> {
    if (!isUuid(id)) throw new NotFoundException('CarModel', id);
    const parsed = updateCarModelSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const i of parsed.error.issues) (errs[i.path.join('.') || 'request'] ||= []).push(i.message);
      throw new ValidationServiceException(errs);
    }
    const req = parsed.data;
    const existing = await this.db.queryOne<{ Id: string; Slug: string }>(
      `SELECT [Id], [Slug] FROM [CarModels] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: id },
    );
    if (!existing) throw new NotFoundException('CarModel', id);

    await this.db.withTransaction(async (tx) => {
      await tx.execute(
        `UPDATE [CarModels]
         SET [BrandId] = @BrandId, [SegmentId] = @SegmentId, [BodyTypeId] = @BodyTypeId,
             [Name] = @Name, [Tagline] = @Tagline, [Description] = @Description,
             [LaunchYear] = @LaunchYear, [IsFeatured] = @Featured, [IsNewRelease] = @NewRel,
             [UpdatedAt] = @Now
         WHERE [Id] = @Id`,
        {
          Id: id,
          BrandId: req.brandId,
          SegmentId: req.segmentId,
          BodyTypeId: req.bodyTypeId,
          Name: req.name,
          Tagline: req.tagline || null,
          Description: req.description || null,
          LaunchYear: req.launchYear,
          Featured: req.isFeatured ? 1 : 0,
          NewRel: req.isNewRelease ? 1 : 0,
          Now: new Date(),
        },
      );
      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.CarModelUpdatedV1,
        producer: 'AUTO360.Catalog.API',
        correlationId,
        carModelId: normalizeGuid(existing.Id),
        slug: existing.Slug,
        name: req.name,
      });
    });

    const all = await this.getAllCarsAdmin();
    return all.find((m) => m.id === normalizeGuid(id))!;
  }

  async updateCarStatus(id: string, body: unknown): Promise<{ id: string; status: string }> {
    if (!isUuid(id)) throw new NotFoundException('CarModel', id);
    const parsed = updateCarStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationServiceException({ status: ['Trạng thái xe phải là Draft, Published hoặc Archived.'] });
    }
    const now = new Date();
    const affected = await this.db.withTransaction(async (tx) => {
      const n = await tx.execute(
        `UPDATE [CarModels] SET [Status] = @Status, [UpdatedAt] = @Now WHERE [Id] = @Id AND [IsDeleted] = 0`,
        { Status: parsed.data.status, Now: now, Id: id },
      );
      if (n > 0) {
        await tx.execute(
          `UPDATE [CarVariants] SET [Status] = @Status, [UpdatedAt] = @Now WHERE [CarModelId] = @Id AND [IsDeleted] = 0`,
          { Status: parsed.data.status, Now: now, Id: id },
        );
      }
      return n;
    });
    if (affected === 0) throw new NotFoundException('CarModel', id);
    return { id: normalizeGuid(id), status: parsed.data.status };
  }

  async deleteCarModel(id: string): Promise<void> {
    if (!isUuid(id)) throw new NotFoundException('CarModel', id);
    const now = new Date();
    const affected = await this.db.execute(
      `UPDATE [CarModels] SET [IsDeleted] = 1, [DeletedAt] = @Now, [UpdatedAt] = @Now WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Now: now, Id: id },
    );
    if (affected === 0) throw new NotFoundException('CarModel', id);
  }

  async createVariant(modelId: string, body: unknown): Promise<{ id: string; slug: string; name: string }> {
    if (!isUuid(modelId)) throw new NotFoundException('CarModel', modelId);
    const parsed = createVariantSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const i of parsed.error.issues) (errs[i.path.join('.') || 'request'] ||= []).push(i.message);
      throw new ValidationServiceException(errs);
    }
    const req = parsed.data;
    const model = await this.db.queryOne<{ Id: string; Slug: string }>(
      `SELECT [Id], [Slug] FROM [CarModels] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: modelId },
    );
    if (!model) throw new NotFoundException('CarModel', modelId);

    const id = createUuidV7();
    const slug = `${model.Slug}-${toAsciiSlug(req.name) || 'variant'}-${id.slice(-4)}`;
    const deposit =
      req.depositAmount !== undefined
        ? req.depositAmount
        : Math.max(50_000_000, Math.round((req.basePrice * 0.05) / 10_000_000) * 10_000_000);

    await this.db.execute(
      `INSERT INTO [CarVariants]
        ([Id], [CarModelId], [FuelTypeId], [Name], [Slug], [TrimCode], [ModelYear],
         [BasePrice], [DepositAmount], [Seats], [Doors], [Horsepower], [TorqueNm],
         [AccelerationZeroToHundred], [TopSpeedKmh], [Drivetrain], [Transmission],
         [Status], [IsDefaultVariant], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt])
       VALUES
        (@Id, @ModelId, @FuelTypeId, @Name, @Slug, @TrimCode, @Year,
         @BasePrice, @Deposit, @Seats, @Doors, @Hp, @Torque,
         NULL, NULL, @Drivetrain, @Transmission,
         @Status, 0, @Now, NULL, 0, NULL)`,
      {
        Id: id,
        ModelId: modelId,
        FuelTypeId: req.fuelTypeId,
        Name: req.name,
        Slug: slug,
        TrimCode: req.trimCode,
        Year: req.modelYear,
        BasePrice: req.basePrice,
        Deposit: deposit,
        Seats: req.seats,
        Doors: req.doors,
        Hp: req.horsepower,
        Torque: req.torqueNm,
        Drivetrain: req.drivetrain,
        Transmission: req.transmission,
        Status: req.status,
        Now: new Date(),
      },
    );

    return { id, slug, name: req.name };
  }

  async getAllAssets3DAdmin(): Promise<AdminAsset3DSummaryDto[]> {
    const rows = await this.db.query<{
      Id: string;
      CarVariantId: string;
      BrandName: string;
      ModelName: string;
      VariantName: string;
      Version: number;
      AssetName: string;
      GlbPath: string;
      FileSizeBytes: number;
      FallbackImageUrl: string;
      IsPlaceholder: boolean;
      IsActive: boolean;
      MatCount: number;
      MeshCount: number;
      CamCount: number;
    }>(`
      SELECT a.[Id], a.[CarVariantId], b.[Name] AS BrandName, m.[Name] AS ModelName, v.[Name] AS VariantName,
             a.[Version], a.[AssetName], a.[GlbPath], a.[FileSizeBytes], a.[FallbackImageUrl],
             a.[IsPlaceholder], a.[IsActive],
             (SELECT COUNT(*) FROM [MaterialMappings] mm WHERE mm.[Car3DAssetId] = a.[Id]) AS MatCount,
             (SELECT COUNT(*) FROM [MeshMappings] ms WHERE ms.[Car3DAssetId] = a.[Id]) AS MeshCount,
             (SELECT COUNT(*) FROM [CameraPresets] cp WHERE cp.[Car3DAssetId] = a.[Id]) AS CamCount
      FROM [Car3DAssets] a
      INNER JOIN [CarVariants] v ON v.[Id] = a.[CarVariantId]
      INNER JOIN [CarModels] m ON m.[Id] = v.[CarModelId]
      INNER JOIN [Brands] b ON b.[Id] = m.[BrandId]
      WHERE a.[IsDeleted] = 0
      ORDER BY a.[IsPlaceholder] ASC, b.[DisplayOrder] ASC, m.[Name] ASC
    `);

    return rows.map((r) => ({
      id: normalizeGuid(r.Id),
      carVariantId: normalizeGuid(r.CarVariantId),
      brandName: r.BrandName,
      modelName: r.ModelName,
      variantName: r.VariantName,
      version: Number(r.Version),
      assetName: r.AssetName,
      glbPath: r.GlbPath,
      fileSizeBytes: Number(r.FileSizeBytes),
      fallbackImageUrl: r.FallbackImageUrl,
      isPlaceholder: Boolean(r.IsPlaceholder),
      isActive: Boolean(r.IsActive),
      materialMappingCount: Number(r.MatCount),
      meshMappingCount: Number(r.MeshCount),
      cameraPresetCount: Number(r.CamCount),
    }));
  }

  async updateAsset3D(id: string, body: unknown): Promise<AdminAsset3DSummaryDto> {
    if (!isUuid(id)) throw new NotFoundException('Car3DAsset', id);
    const parsed = updateAsset3DSchema.safeParse(body);
    if (!parsed.success) {
      const errs: Record<string, string[]> = {};
      for (const i of parsed.error.issues) (errs[i.path.join('.') || 'request'] ||= []).push(i.message);
      throw new ValidationServiceException(errs);
    }
    const req = parsed.data;
    const existing = await this.db.queryOne<{ Id: string; IsPlaceholder: boolean; IsActive: boolean }>(
      `SELECT [Id], [IsPlaceholder], [IsActive] FROM [Car3DAssets] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: id },
    );
    if (!existing) throw new NotFoundException('Car3DAsset', id);

    await this.db.execute(
      `UPDATE [Car3DAssets]
       SET [AssetName] = @Name, [GlbPath] = @GlbPath, [FallbackImageUrl] = @Fallback,
           [IsPlaceholder] = @Placeholder, [IsActive] = @Active, [Version] = [Version] + 1
       WHERE [Id] = @Id`,
      {
        Id: id,
        Name: req.assetName,
        GlbPath: req.glbPath,
        Fallback: req.fallbackImageUrl,
        Placeholder: (req.isPlaceholder ?? Boolean(existing.IsPlaceholder)) ? 1 : 0,
        Active: (req.isActive ?? Boolean(existing.IsActive)) ? 1 : 0,
      },
    );

    const all = await this.getAllAssets3DAdmin();
    return all.find((a) => a.id === normalizeGuid(id))!;
  }
}

export class UserRegisteredAuditHandler implements IntegrationEventHandler {
  readonly eventType = EventRoutingKeys.UserRegisteredV1;
  readonly consumerName = 'Catalog.UserRegisteredAuditHandler';

  async handle(
    tx: SqlExecutor,
    messageId: string,
    payloadJson: string,
    correlationId: string,
  ): Promise<void> {
    let email = 'unknown';
    try {
      const evt = JSON.parse(payloadJson) as { email?: string; Email?: string };
      email = evt.email || evt.Email || 'unknown';
    } catch {
      // keep fallback
    }
    await tx.execute(
      `INSERT INTO [CatalogIntegrationAudits] ([MessageId], [EventType], [CorrelationId], [Summary], [ReceivedAtUtc])
       VALUES (@MessageId, @EventType, @CorrelationId, @Summary, @ReceivedAtUtc)`,
      {
        MessageId: messageId,
        EventType: this.eventType,
        CorrelationId: correlationId,
        Summary: `Received UserRegisteredV1 for ${email}`,
        ReceivedAtUtc: new Date(),
      },
    );
  }
}
