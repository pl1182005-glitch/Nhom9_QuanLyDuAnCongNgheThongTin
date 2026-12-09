import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  BusinessRuleException,
  ConflictException,
  NotFoundException,
  ValidationServiceException,
} from '../../common/errors';
import { SQL_DB_TOKEN } from '../../common/http';
import { EventRoutingKeys } from '../../common/messaging';
import type { CurrentUser } from '../../common/security';
import { isSqlUniqueViolation, type SqlDbService, type SqlParams } from '../../common/sql';
import { createUuidV7, isUuid, normalizeGuid } from '../../common/uuid';
import { sanitizeCmsHtml, sanitizeSafeUrl } from './html-sanitizer';

export interface BannerDto {
  id: string;
  title: string;
  subtitle: string | null;
  badgeText: string | null;
  imageUrl: string;
  ctaLabel: string | null;
  ctaUrl: string | null;
  placement: string;
  displayOrder: number;
  isActive: boolean;
  startAtUtc: string | null;
  endAtUtc: string | null;
  createdAtUtc: string;
}

export interface ArticleDto {
  id: string;
  title: string;
  slug: string;
  category: string;
  summary: string;
  contentHtml: string;
  coverImageUrl: string | null;
  authorName: string;
  status: string;
  isFeatured: boolean;
  publishedAtUtc: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface PromotionDto {
  id: string;
  code: string;
  title: string;
  slug: string;
  summary: string;
  termsHtml: string | null;
  discountLabel: string;
  bannerImageUrl: string | null;
  applicableBrandSlug: string | null;
  status: string;
  startsAtUtc: string;
  endsAtUtc: string;
  createdAtUtc: string;
}

export interface StaticPageDto {
  id: string;
  slug: string;
  title: string;
  contentHtml: string;
  seoDescription: string | null;
  status: string;
  updatedAtUtc: string;
}

export interface SystemSettingDto {
  key: string;
  value: string;
  groupName: string;
  description: string | null;
  isPublic: boolean;
  updatedBy: string | null;
  updatedAtUtc: string;
}

const SECRET_SETTING_PATTERN = /(secret|password|token|apikey|api_key|connectionstring|privatekey|credential)/i;

function toSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 220);
}

function parseOrThrow<T extends z.ZodTypeAny>(schema: T, body: unknown): z.output<T> {
  const res = schema.safeParse(body);
  if (!res.success) {
    const errs: Record<string, string[]> = {};
    for (const i of res.error.issues) {
      const k = i.path.join('.') || 'request';
      (errs[k] ||= []).push(i.message);
    }
    throw new ValidationServiceException(errs);
  }
  return res.data;
}

const bannerSchema = z.object({
  title: z.string().trim().min(2).max(200),
  subtitle: z.string().trim().max(400).optional().nullable(),
  badgeText: z.string().trim().max(60).optional().nullable(),
  imageUrl: z.string().trim().min(1).max(500).optional().default('/storage/images/poc-coupe-fallback.svg'),
  ctaLabel: z.string().trim().max(80).optional().nullable(),
  ctaUrl: z.string().trim().max(300).optional().nullable(),
  placement: z.enum(['HomeHero', 'HomeSpotlight', 'CatalogTop']).optional().default('HomeSpotlight'),
  displayOrder: z.number().int().min(0).max(999).optional().default(10),
  isActive: z.boolean().optional().default(true),
});

const articleSchema = z.object({
  title: z.string().trim().min(3).max(240),
  slug: z.string().trim().max(240).optional().nullable(),
  category: z.enum(['News', 'Review', 'Event', 'Guide']).optional().default('News'),
  summary: z.string().trim().min(5).max(600),
  contentHtml: z.string().min(5).max(50000),
  coverImageUrl: z.string().trim().max(500).optional().nullable(),
  authorName: z.string().trim().max(150).optional().nullable(),
  status: z.enum(['Draft', 'Published', 'Archived']).optional().default('Draft'),
  isFeatured: z.boolean().optional().default(false),
});

const promotionSchema = z.object({
  code: z.string().trim().min(3).max(40),
  title: z.string().trim().min(3).max(220),
  slug: z.string().trim().max(220).optional().nullable(),
  summary: z.string().trim().min(5).max(600),
  termsHtml: z.string().max(20000).optional().nullable(),
  discountLabel: z.string().trim().min(2).max(100),
  bannerImageUrl: z.string().trim().max(500).optional().nullable(),
  applicableBrandSlug: z.string().trim().max(80).optional().nullable(),
  status: z.enum(['Draft', 'Published', 'Expired']).optional().default('Draft'),
  startsAtUtc: z.string().optional(),
  endsAtUtc: z.string().optional(),
});

const pageSchema = z.object({
  slug: z.string().trim().min(2).max(160),
  title: z.string().trim().min(2).max(220),
  contentHtml: z.string().min(5).max(50000),
  seoDescription: z.string().trim().max(320).optional().nullable(),
  status: z.enum(['Draft', 'Published']).optional().default('Published'),
});

const upsertSettingSchema = z.object({
  value: z.string().max(2000),
  groupName: z.enum(['General', 'Showroom', 'Seo', 'Notification']).optional().default('General'),
  description: z.string().trim().max(300).optional().nullable(),
  isPublic: z.boolean().optional().default(false),
});

@Injectable()
export class CmsService {
  constructor(@Inject(SQL_DB_TOKEN) private readonly db: SqlDbService) {}

  // ==================== BANNERS ====================
  async getBanners(includeInactive: boolean, placement?: string): Promise<BannerDto[]> {
    const where: string[] = [`[IsDeleted] = 0`];
    const params: SqlParams = {};
    if (!includeInactive) {
      where.push(`[IsActive] = 1`);
    }
    if (placement && placement.trim()) {
      params.Placement = placement.trim();
      where.push(`[Placement] = @Placement`);
    }

    const rows = await this.db.query<{
      Id: string;
      Title: string;
      Subtitle: string | null;
      BadgeText: string | null;
      ImageUrl: string;
      CtaLabel: string | null;
      CtaUrl: string | null;
      Placement: string;
      DisplayOrder: number;
      IsActive: boolean;
      StartAtUtc: Date | null;
      EndAtUtc: Date | null;
      CreatedAtUtc: Date;
    }>(
      `SELECT * FROM [Banners] WHERE ${where.join(' AND ')} ORDER BY [DisplayOrder] ASC, [CreatedAtUtc] DESC`,
      params,
    );

    return rows.map((b) => ({
      id: normalizeGuid(b.Id),
      title: b.Title,
      subtitle: b.Subtitle ?? null,
      badgeText: b.BadgeText ?? null,
      imageUrl: b.ImageUrl,
      ctaLabel: b.CtaLabel ?? null,
      ctaUrl: b.CtaUrl ?? null,
      placement: b.Placement,
      displayOrder: Number(b.DisplayOrder),
      isActive: Boolean(b.IsActive),
      startAtUtc: b.StartAtUtc ? new Date(b.StartAtUtc).toISOString() : null,
      endAtUtc: b.EndAtUtc ? new Date(b.EndAtUtc).toISOString() : null,
      createdAtUtc: new Date(b.CreatedAtUtc).toISOString(),
    }));
  }

  async createBanner(body: unknown): Promise<BannerDto> {
    const req = parseOrThrow(bannerSchema, body);
    const safeImg = sanitizeSafeUrl(req.imageUrl) || '/storage/images/poc-coupe-fallback.svg';
    const safeCta = req.ctaUrl ? sanitizeSafeUrl(req.ctaUrl) : null;
    const id = createUuidV7();
    const now = new Date();

    await this.db.execute(
      `INSERT INTO [Banners]
        ([Id], [Title], [Subtitle], [BadgeText], [ImageUrl], [CtaLabel], [CtaUrl], [Placement], [DisplayOrder], [IsActive], [StartAtUtc], [EndAtUtc], [IsDeleted], [CreatedAtUtc], [UpdatedAtUtc])
       VALUES
        (@Id, @Title, @Subtitle, @BadgeText, @ImageUrl, @CtaLabel, @CtaUrl, @Placement, @Order, @Active, NULL, NULL, 0, @Now, @Now)`,
      {
        Id: id,
        Title: req.title,
        Subtitle: req.subtitle || null,
        BadgeText: req.badgeText || null,
        ImageUrl: safeImg,
        CtaLabel: req.ctaLabel || null,
        CtaUrl: safeCta,
        Placement: req.placement,
        Order: req.displayOrder,
        Active: req.isActive ? 1 : 0,
        Now: now,
      },
    );

    return {
      id,
      title: req.title,
      subtitle: req.subtitle || null,
      badgeText: req.badgeText || null,
      imageUrl: safeImg,
      ctaLabel: req.ctaLabel || null,
      ctaUrl: safeCta,
      placement: req.placement,
      displayOrder: req.displayOrder,
      isActive: req.isActive,
      startAtUtc: null,
      endAtUtc: null,
      createdAtUtc: now.toISOString(),
    };
  }

  async updateBanner(id: string, body: unknown): Promise<BannerDto> {
    if (!isUuid(id)) throw new NotFoundException('Banner', id);
    const req = parseOrThrow(bannerSchema, body);
    const existing = await this.db.queryOne<{ Id: string; CreatedAtUtc: Date }>(
      `SELECT [Id], [CreatedAtUtc] FROM [Banners] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: id },
    );
    if (!existing) throw new NotFoundException('Banner', id);

    const safeImg = sanitizeSafeUrl(req.imageUrl) || '/storage/images/poc-coupe-fallback.svg';
    const safeCta = req.ctaUrl ? sanitizeSafeUrl(req.ctaUrl) : null;
    const now = new Date();

    await this.db.execute(
      `UPDATE [Banners]
       SET [Title] = @Title, [Subtitle] = @Subtitle, [BadgeText] = @BadgeText, [ImageUrl] = @ImageUrl,
           [CtaLabel] = @CtaLabel, [CtaUrl] = @CtaUrl, [Placement] = @Placement,
           [DisplayOrder] = @Order, [IsActive] = @Active, [UpdatedAtUtc] = @Now
       WHERE [Id] = @Id`,
      {
        Id: id,
        Title: req.title,
        Subtitle: req.subtitle || null,
        BadgeText: req.badgeText || null,
        ImageUrl: safeImg,
        CtaLabel: req.ctaLabel || null,
        CtaUrl: safeCta,
        Placement: req.placement,
        Order: req.displayOrder,
        Active: req.isActive ? 1 : 0,
        Now: now,
      },
    );

    return {
      id: normalizeGuid(existing.Id),
      title: req.title,
      subtitle: req.subtitle || null,
      badgeText: req.badgeText || null,
      imageUrl: safeImg,
      ctaLabel: req.ctaLabel || null,
      ctaUrl: safeCta,
      placement: req.placement,
      displayOrder: req.displayOrder,
      isActive: req.isActive,
      startAtUtc: null,
      endAtUtc: null,
      createdAtUtc: new Date(existing.CreatedAtUtc).toISOString(),
    };
  }

  async deleteBanner(id: string): Promise<void> {
    if (!isUuid(id)) throw new NotFoundException('Banner', id);
    const affected = await this.db.execute(
      `UPDATE [Banners] SET [IsDeleted] = 1, [IsActive] = 0, [UpdatedAtUtc] = @Now WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Now: new Date(), Id: id },
    );
    if (affected === 0) throw new NotFoundException('Banner', id);
  }

  // ==================== ARTICLES ====================
  async getArticles(includeDrafts: boolean, category?: string): Promise<ArticleDto[]> {
    const where: string[] = [`[IsDeleted] = 0`];
    const params: SqlParams = {};
    if (!includeDrafts) {
      where.push(`[Status] = 'Published'`);
    }
    if (category && category.trim()) {
      params.Category = category.trim();
      where.push(`[Category] = @Category`);
    }

    const rows = await this.db.query<ArticleRow>(
      `SELECT * FROM [Articles] WHERE ${where.join(' AND ')} ORDER BY [IsFeatured] DESC, COALESCE([PublishedAtUtc], [CreatedAtUtc]) DESC`,
      params,
    );
    return rows.map(mapArticle);
  }

  async getArticleBySlug(slug: string, includeDrafts: boolean): Promise<ArticleDto> {
    const where = includeDrafts
      ? `[Slug] = @Slug AND [IsDeleted] = 0`
      : `[Slug] = @Slug AND [IsDeleted] = 0 AND [Status] = 'Published'`;
    const row = await this.db.queryOne<ArticleRow>(`SELECT TOP (1) * FROM [Articles] WHERE ${where}`, {
      Slug: slug.trim(),
    });
    if (!row) throw new NotFoundException('Article', slug);
    return mapArticle(row);
  }

  async createArticle(body: unknown, actor: CurrentUser): Promise<ArticleDto> {
    const req = parseOrThrow(articleSchema, body);
    const slug = toSlug(req.slug || req.title);
    if (!slug) throw new BusinessRuleException('INVALID_SLUG', 'Tiêu đề bài viết không tạo được slug hợp lệ.');

    const sanitizedHtml = sanitizeCmsHtml(req.contentHtml);
    const safeCover = sanitizeSafeUrl(req.coverImageUrl) || '/storage/images/poc-coupe-fallback.svg';
    const author = req.authorName?.trim() || actor.fullName || actor.email || 'AUTO360 Editorial';
    const id = createUuidV7();
    const now = new Date();
    const publishedAt = req.status === 'Published' ? now : null;

    try {
      await this.db.execute(
        `INSERT INTO [Articles]
          ([Id], [Title], [Slug], [Category], [Summary], [ContentHtml], [CoverImageUrl], [AuthorName], [Status], [IsFeatured], [PublishedAtUtc], [IsDeleted], [CreatedAtUtc], [UpdatedAtUtc])
         VALUES
          (@Id, @Title, @Slug, @Category, @Summary, @ContentHtml, @Cover, @Author, @Status, @Featured, @PublishedAt, 0, @Now, @Now)`,
        {
          Id: id,
          Title: req.title,
          Slug: slug,
          Category: req.category,
          Summary: req.summary,
          ContentHtml: sanitizedHtml,
          Cover: safeCover,
          Author: author,
          Status: req.status,
          Featured: req.isFeatured ? 1 : 0,
          PublishedAt: publishedAt,
          Now: now,
        },
      );
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('ARTICLE_SLUG_EXISTS', `Bài viết với slug '${slug}' đã tồn tại.`);
      }
      throw err;
    }

    return {
      id,
      title: req.title,
      slug,
      category: req.category,
      summary: req.summary,
      contentHtml: sanitizedHtml,
      coverImageUrl: safeCover,
      authorName: author,
      status: req.status,
      isFeatured: req.isFeatured,
      publishedAtUtc: publishedAt ? publishedAt.toISOString() : null,
      createdAtUtc: now.toISOString(),
      updatedAtUtc: now.toISOString(),
    };
  }

  async updateArticle(id: string, body: unknown, actor: CurrentUser): Promise<ArticleDto> {
    if (!isUuid(id)) throw new NotFoundException('Article', id);
    const req = parseOrThrow(articleSchema, body);
    const existing = await this.db.queryOne<ArticleRow>(
      `SELECT * FROM [Articles] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: id },
    );
    if (!existing) throw new NotFoundException('Article', id);

    const slug = toSlug(req.slug || req.title) || existing.Slug;
    const sanitizedHtml = sanitizeCmsHtml(req.contentHtml);
    const safeCover = sanitizeSafeUrl(req.coverImageUrl) || existing.CoverImageUrl;
    const author = req.authorName?.trim() || existing.AuthorName || actor.fullName || 'AUTO360 Editorial';
    const now = new Date();
    const publishedAt =
      req.status === 'Published' ? (existing.PublishedAtUtc ?? now) : existing.PublishedAtUtc;

    try {
      await this.db.execute(
        `UPDATE [Articles]
         SET [Title] = @Title, [Slug] = @Slug, [Category] = @Category, [Summary] = @Summary,
             [ContentHtml] = @ContentHtml, [CoverImageUrl] = @Cover, [AuthorName] = @Author,
             [Status] = @Status, [IsFeatured] = @Featured, [PublishedAtUtc] = @PublishedAt, [UpdatedAtUtc] = @Now
         WHERE [Id] = @Id`,
        {
          Id: id,
          Title: req.title,
          Slug: slug,
          Category: req.category,
          Summary: req.summary,
          ContentHtml: sanitizedHtml,
          Cover: safeCover,
          Author: author,
          Status: req.status,
          Featured: req.isFeatured ? 1 : 0,
          PublishedAt: publishedAt,
          Now: now,
        },
      );
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('ARTICLE_SLUG_EXISTS', `Bài viết với slug '${slug}' đã tồn tại.`);
      }
      throw err;
    }

    return {
      id: normalizeGuid(existing.Id),
      title: req.title,
      slug,
      category: req.category,
      summary: req.summary,
      contentHtml: sanitizedHtml,
      coverImageUrl: safeCover,
      authorName: author,
      status: req.status,
      isFeatured: req.isFeatured,
      publishedAtUtc: publishedAt ? new Date(publishedAt).toISOString() : null,
      createdAtUtc: new Date(existing.CreatedAtUtc).toISOString(),
      updatedAtUtc: now.toISOString(),
    };
  }

  async deleteArticle(id: string): Promise<void> {
    if (!isUuid(id)) throw new NotFoundException('Article', id);
    const affected = await this.db.execute(
      `UPDATE [Articles] SET [IsDeleted] = 1, [UpdatedAtUtc] = @Now WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Now: new Date(), Id: id },
    );
    if (affected === 0) throw new NotFoundException('Article', id);
  }

  // ==================== PROMOTIONS ====================
  async getPromotions(includeDrafts: boolean, brandSlug?: string): Promise<PromotionDto[]> {
    const where: string[] = [`[IsDeleted] = 0`];
    const params: SqlParams = {};
    if (!includeDrafts) {
      where.push(`[Status] = 'Published'`);
    }
    if (brandSlug && brandSlug.trim()) {
      params.Brand = brandSlug.trim().toLowerCase();
      where.push(`([ApplicableBrandSlug] IS NULL OR LOWER([ApplicableBrandSlug]) = @Brand)`);
    }

    const rows = await this.db.query<PromotionRow>(
      `SELECT * FROM [Promotions] WHERE ${where.join(' AND ')} ORDER BY [CreatedAtUtc] DESC`,
      params,
    );
    return rows.map(mapPromotion);
  }

  async createPromotion(body: unknown, correlationId: string): Promise<PromotionDto> {
    const req = parseOrThrow(promotionSchema, body);
    const code = req.code.trim().toUpperCase();
    const slug = toSlug(req.slug || req.title);
    if (!slug) throw new BusinessRuleException('INVALID_SLUG', 'Tiêu đề khuyến mãi không hợp lệ.');

    const now = new Date();
    const startsAt = req.startsAtUtc ? new Date(req.startsAtUtc) : now;
    const endsAt = req.endsAtUtc ? new Date(req.endsAtUtc) : new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
    if (endsAt <= startsAt) {
      throw new BusinessRuleException('INVALID_DATE_RANGE', 'Ngày kết thúc khuyến mãi phải sau ngày bắt đầu.');
    }

    const termsHtml = req.termsHtml ? sanitizeCmsHtml(req.termsHtml) : null;
    const bannerImg = sanitizeSafeUrl(req.bannerImageUrl) || '/storage/images/poc-coupe-fallback.svg';
    const id = createUuidV7();

    try {
      await this.db.withTransaction(async (tx) => {
        await tx.execute(
          `INSERT INTO [Promotions]
            ([Id], [Code], [Title], [Slug], [Summary], [TermsHtml], [DiscountLabel], [BannerImageUrl], [ApplicableBrandSlug], [Status], [StartsAtUtc], [EndsAtUtc], [IsDeleted], [CreatedAtUtc], [UpdatedAtUtc])
           VALUES
            (@Id, @Code, @Title, @Slug, @Summary, @TermsHtml, @Discount, @Banner, @Brand, @Status, @StartsAt, @EndsAt, 0, @Now, @Now)`,
          {
            Id: id,
            Code: code,
            Title: req.title,
            Slug: slug,
            Summary: req.summary,
            TermsHtml: termsHtml,
            Discount: req.discountLabel,
            Banner: bannerImg,
            Brand: req.applicableBrandSlug?.trim() || null,
            Status: req.status,
            StartsAt: startsAt,
            EndsAt: endsAt,
            Now: now,
          },
        );

        if (req.status === 'Published') {
          await tx.enqueueOutbox({
            eventType: EventRoutingKeys.PromotionPublishedV1,
            producer: 'AUTO360.Cms.API',
            correlationId,
            promotionId: id,
            code,
            title: req.title,
            discountLabel: req.discountLabel,
          });
        }
      });
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('PROMOTION_EXISTS', `Mã hoặc slug khuyến mãi '${code}' đã tồn tại.`);
      }
      throw err;
    }

    return {
      id,
      code,
      title: req.title,
      slug,
      summary: req.summary,
      termsHtml,
      discountLabel: req.discountLabel,
      bannerImageUrl: bannerImg,
      applicableBrandSlug: req.applicableBrandSlug?.trim() || null,
      status: req.status,
      startsAtUtc: startsAt.toISOString(),
      endsAtUtc: endsAt.toISOString(),
      createdAtUtc: now.toISOString(),
    };
  }

  async updatePromotion(id: string, body: unknown, correlationId: string): Promise<PromotionDto> {
    if (!isUuid(id)) throw new NotFoundException('Promotion', id);
    const req = parseOrThrow(promotionSchema, body);
    const existing = await this.db.queryOne<PromotionRow>(
      `SELECT * FROM [Promotions] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: id },
    );
    if (!existing) throw new NotFoundException('Promotion', id);

    const code = req.code.trim().toUpperCase();
    const slug = toSlug(req.slug || req.title) || existing.Slug;
    const now = new Date();
    const startsAt = req.startsAtUtc ? new Date(req.startsAtUtc) : new Date(existing.StartsAtUtc);
    const endsAt = req.endsAtUtc ? new Date(req.endsAtUtc) : new Date(existing.EndsAtUtc);
    const termsHtml = req.termsHtml ? sanitizeCmsHtml(req.termsHtml) : null;
    const bannerImg = sanitizeSafeUrl(req.bannerImageUrl) || existing.BannerImageUrl;

    try {
      await this.db.withTransaction(async (tx) => {
        await tx.execute(
          `UPDATE [Promotions]
           SET [Code] = @Code, [Title] = @Title, [Slug] = @Slug, [Summary] = @Summary,
               [TermsHtml] = @TermsHtml, [DiscountLabel] = @Discount, [BannerImageUrl] = @Banner,
               [ApplicableBrandSlug] = @Brand, [Status] = @Status, [StartsAtUtc] = @StartsAt,
               [EndsAtUtc] = @EndsAt, [UpdatedAtUtc] = @Now
           WHERE [Id] = @Id`,
          {
            Id: id,
            Code: code,
            Title: req.title,
            Slug: slug,
            Summary: req.summary,
            TermsHtml: termsHtml,
            Discount: req.discountLabel,
            Banner: bannerImg,
            Brand: req.applicableBrandSlug?.trim() || null,
            Status: req.status,
            StartsAt: startsAt,
            EndsAt: endsAt,
            Now: now,
          },
        );

        if (existing.Status !== 'Published' && req.status === 'Published') {
          await tx.enqueueOutbox({
            eventType: EventRoutingKeys.PromotionPublishedV1,
            producer: 'AUTO360.Cms.API',
            correlationId,
            promotionId: normalizeGuid(existing.Id),
            code,
            title: req.title,
            discountLabel: req.discountLabel,
          });
        }
      });
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('PROMOTION_EXISTS', `Mã hoặc slug khuyến mãi '${code}' đã tồn tại.`);
      }
      throw err;
    }

    return {
      id: normalizeGuid(existing.Id),
      code,
      title: req.title,
      slug,
      summary: req.summary,
      termsHtml,
      discountLabel: req.discountLabel,
      bannerImageUrl: bannerImg,
      applicableBrandSlug: req.applicableBrandSlug?.trim() || null,
      status: req.status,
      startsAtUtc: startsAt.toISOString(),
      endsAtUtc: endsAt.toISOString(),
      createdAtUtc: new Date(existing.CreatedAtUtc).toISOString(),
    };
  }

  async deletePromotion(id: string): Promise<void> {
    if (!isUuid(id)) throw new NotFoundException('Promotion', id);
    const affected = await this.db.execute(
      `UPDATE [Promotions] SET [IsDeleted] = 1, [UpdatedAtUtc] = @Now WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Now: new Date(), Id: id },
    );
    if (affected === 0) throw new NotFoundException('Promotion', id);
  }

  // ==================== STATIC PAGES ====================
  async getPages(includeDrafts: boolean): Promise<StaticPageDto[]> {
    const where = includeDrafts ? `[IsDeleted] = 0` : `[IsDeleted] = 0 AND [Status] = 'Published'`;
    const rows = await this.db.query<PageRow>(`SELECT * FROM [Pages] WHERE ${where} ORDER BY [Slug] ASC`);
    return rows.map(mapPage);
  }

  async getPageBySlug(slug: string): Promise<StaticPageDto> {
    const row = await this.db.queryOne<PageRow>(
      `SELECT TOP (1) * FROM [Pages] WHERE [Slug] = @Slug AND [IsDeleted] = 0 AND [Status] = 'Published'`,
      { Slug: slug.trim().toLowerCase() },
    );
    if (!row) throw new NotFoundException('Page', slug);
    return mapPage(row);
  }

  async upsertPage(body: unknown): Promise<StaticPageDto> {
    const req = parseOrThrow(pageSchema, body);
    const slug = toSlug(req.slug);
    const sanitized = sanitizeCmsHtml(req.contentHtml);
    const now = new Date();

    const existing = await this.db.queryOne<{ Id: string }>(
      `SELECT [Id] FROM [Pages] WHERE [Slug] = @Slug AND [IsDeleted] = 0`,
      { Slug: slug },
    );
    if (existing) {
      await this.db.execute(
        `UPDATE [Pages] SET [Title] = @Title, [ContentHtml] = @ContentHtml, [SeoDescription] = @Seo, [Status] = @Status, [UpdatedAtUtc] = @Now WHERE [Id] = @Id`,
        {
          Id: existing.Id,
          Title: req.title,
          ContentHtml: sanitized,
          Seo: req.seoDescription || null,
          Status: req.status,
          Now: now,
        },
      );
      return {
        id: normalizeGuid(existing.Id),
        slug,
        title: req.title,
        contentHtml: sanitized,
        seoDescription: req.seoDescription || null,
        status: req.status,
        updatedAtUtc: now.toISOString(),
      };
    }

    const id = createUuidV7();
    await this.db.execute(
      `INSERT INTO [Pages] ([Id], [Slug], [Title], [ContentHtml], [SeoDescription], [Status], [IsDeleted], [CreatedAtUtc], [UpdatedAtUtc])
       VALUES (@Id, @Slug, @Title, @ContentHtml, @Seo, @Status, 0, @Now, @Now)`,
      {
        Id: id,
        Slug: slug,
        Title: req.title,
        ContentHtml: sanitized,
        Seo: req.seoDescription || null,
        Status: req.status,
        Now: now,
      },
    );
    return {
      id,
      slug,
      title: req.title,
      contentHtml: sanitized,
      seoDescription: req.seoDescription || null,
      status: req.status,
      updatedAtUtc: now.toISOString(),
    };
  }

  // ==================== SYSTEM SETTINGS ====================
  async getPublicSettings(): Promise<Record<string, string>> {
    const rows = await this.db.query<{ Key: string; Value: string }>(
      `SELECT [Key], [Value] FROM [SystemSettings] WHERE [IsPublic] = 1 ORDER BY [Key] ASC`,
    );
    const out: Record<string, string> = {};
    for (const r of rows) out[r.Key] = r.Value;
    return out;
  }

  async getAllSettings(): Promise<SystemSettingDto[]> {
    const rows = await this.db.query<{
      Key: string;
      Value: string;
      GroupName: string;
      Description: string | null;
      IsPublic: boolean;
      UpdatedBy: string | null;
      UpdatedAtUtc: Date;
    }>(`SELECT * FROM [SystemSettings] ORDER BY [GroupName] ASC, [Key] ASC`);

    return rows.map((r) => ({
      key: r.Key,
      value: r.Value,
      groupName: r.GroupName,
      description: r.Description ?? null,
      isPublic: Boolean(r.IsPublic),
      updatedBy: r.UpdatedBy ?? null,
      updatedAtUtc: new Date(r.UpdatedAtUtc).toISOString(),
    }));
  }

  async upsertSetting(key: string, body: unknown, actor: CurrentUser): Promise<SystemSettingDto> {
    const cleanKey = key.trim();
    if (!cleanKey || cleanKey.length > 100 || !/^[a-zA-Z0-9._-]+$/.test(cleanKey)) {
      throw new BusinessRuleException('INVALID_SETTING_KEY', 'Khóa cấu hình chỉ chứa chữ, số, dấu chấm, gạch ngang hoặc gạch dưới.');
    }
    if (SECRET_SETTING_PATTERN.test(cleanKey)) {
      throw new BusinessRuleException(
        'SECRET_NOT_ALLOWED_IN_SETTINGS',
        'Không được lưu bí mật, mật khẩu hoặc token trong SystemSettings; hãy dùng User Secrets hoặc biến môi trường.',
      );
    }

    const req = parseOrThrow(upsertSettingSchema, body);
    const now = new Date();
    const actorLabel = actor.email || actor.fullName || 'admin';

    await this.db.execute(
      `IF EXISTS (SELECT 1 FROM [SystemSettings] WHERE [Key] = @Key)
         UPDATE [SystemSettings]
         SET [Value] = @Value, [GroupName] = @Group, [Description] = COALESCE(@Desc, [Description]),
             [IsPublic] = @IsPublic, [UpdatedBy] = @UpdatedBy, [UpdatedAtUtc] = @Now
         WHERE [Key] = @Key
       ELSE
         INSERT INTO [SystemSettings] ([Key], [Value], [GroupName], [Description], [IsPublic], [UpdatedBy], [UpdatedAtUtc])
         VALUES (@Key, @Value, @Group, @Desc, @IsPublic, @UpdatedBy, @Now)`,
      {
        Key: cleanKey,
        Value: req.value,
        Group: req.groupName,
        Desc: req.description ?? null,
        IsPublic: req.isPublic ? 1 : 0,
        UpdatedBy: actorLabel,
        Now: now,
      },
    );

    return {
      key: cleanKey,
      value: req.value,
      groupName: req.groupName,
      description: req.description ?? null,
      isPublic: req.isPublic,
      updatedBy: actorLabel,
      updatedAtUtc: now.toISOString(),
    };
  }
}

interface ArticleRow {
  Id: string;
  Title: string;
  Slug: string;
  Category: string;
  Summary: string;
  ContentHtml: string;
  CoverImageUrl: string | null;
  AuthorName: string;
  Status: string;
  IsFeatured: boolean;
  PublishedAtUtc: Date | null;
  CreatedAtUtc: Date;
  UpdatedAtUtc: Date;
}

interface PromotionRow {
  Id: string;
  Code: string;
  Title: string;
  Slug: string;
  Summary: string;
  TermsHtml: string | null;
  DiscountLabel: string;
  BannerImageUrl: string | null;
  ApplicableBrandSlug: string | null;
  Status: string;
  StartsAtUtc: Date;
  EndsAtUtc: Date;
  CreatedAtUtc: Date;
}

interface PageRow {
  Id: string;
  Slug: string;
  Title: string;
  ContentHtml: string;
  SeoDescription: string | null;
  Status: string;
  UpdatedAtUtc: Date;
}

function mapArticle(a: ArticleRow): ArticleDto {
  return {
    id: normalizeGuid(a.Id),
    title: a.Title,
    slug: a.Slug,
    category: a.Category,
    summary: a.Summary,
    contentHtml: a.ContentHtml,
    coverImageUrl: a.CoverImageUrl ?? null,
    authorName: a.AuthorName,
    status: a.Status,
    isFeatured: Boolean(a.IsFeatured),
    publishedAtUtc: a.PublishedAtUtc ? new Date(a.PublishedAtUtc).toISOString() : null,
    createdAtUtc: new Date(a.CreatedAtUtc).toISOString(),
    updatedAtUtc: new Date(a.UpdatedAtUtc).toISOString(),
  };
}

function mapPromotion(p: PromotionRow): PromotionDto {
  return {
    id: normalizeGuid(p.Id),
    code: p.Code,
    title: p.Title,
    slug: p.Slug,
    summary: p.Summary,
    termsHtml: p.TermsHtml ?? null,
    discountLabel: p.DiscountLabel,
    bannerImageUrl: p.BannerImageUrl ?? null,
    applicableBrandSlug: p.ApplicableBrandSlug ?? null,
    status: p.Status,
    startsAtUtc: new Date(p.StartsAtUtc).toISOString(),
    endsAtUtc: new Date(p.EndsAtUtc).toISOString(),
    createdAtUtc: new Date(p.CreatedAtUtc).toISOString(),
  };
}

function mapPage(p: PageRow): StaticPageDto {
  return {
    id: normalizeGuid(p.Id),
    slug: p.Slug,
    title: p.Title,
    contentHtml: p.ContentHtml,
    seoDescription: p.SeoDescription ?? null,
    status: p.Status,
    updatedAtUtc: new Date(p.UpdatedAtUtc).toISOString(),
  };
}
