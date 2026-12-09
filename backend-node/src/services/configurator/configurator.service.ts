import { Inject, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { ServiceConfig } from '../../common/config';
import {
  BusinessRuleException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ValidationServiceException,
} from '../../common/errors';
import { CORRELATION_HEADER, SERVICE_CONFIG_TOKEN, SQL_DB_TOKEN } from '../../common/http';
import { EventRoutingKeys, type IntegrationEventHandler } from '../../common/messaging';
import { type CurrentUser, RoleNames } from '../../common/security';
import { isSqlUniqueViolation, type SqlDbService, type SqlExecutor } from '../../common/sql';
import { createUuidV7, isUuid, normalizeGuid, normalizeNullableGuid } from '../../common/uuid';
import {
  type CompatibilityEvaluationResult,
  type EvaluatedOptionLineDto,
  evaluateOptionCompatibility,
  type OptionDefinition,
  type OptionRuleDefinition,
  type OptionRuleType,
  type OptionSelectionMode,
} from './option-compatibility.engine';

export interface OptionItemDto {
  id: string;
  code: string;
  groupCode: string;
  subCategory: string;
  name: string;
  description: string | null;
  hexColor: string | null;
  paintFinish: string | null;
  roughness: number | null;
  metalness: number | null;
  clearcoat: number | null;
  clearcoatRoughness: number | null;
  priceDelta: number;
  isDefault: boolean;
  displayOrder: number;
}

export interface OptionGroupDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  linkedCameraPresetCode: string | null;
  selectionMode: string;
  displayOrder: number;
  options: OptionItemDto[];
}

export interface OptionRuleDto {
  id: string;
  sourceOptionCode: string;
  targetOptionCode: string;
  ruleType: string;
  message: string;
}

export interface ConfiguratorCatalogResponse {
  groups: OptionGroupDto[];
  rules: OptionRuleDto[];
}

export interface SavedConfigurationDto {
  id: string;
  shareCode: string;
  userId: string | null;
  carVariantId: string;
  car3DAssetId: string | null;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  name: string;
  basePrice: number;
  optionsTotal: number;
  packageSavings: number;
  grandTotal: number;
  depositAmount: number;
  thumbnailUrl: string | null;
  isPublic: boolean;
  createdAtUtc: string;
  items: EvaluatedOptionLineDto[];
}

interface VariantSnapshotRow {
  CarVariantId: string;
  CarModelId: string;
  BrandName: string;
  ModelName: string;
  ModelSlug: string;
  VariantName: string;
  VariantSlug: string;
  BasePrice: number;
  DepositAmount: number;
  ThumbnailUrl: string | null;
  SyncedAtUtc: Date;
}

const SHARE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const evaluateSchema = z.object({
  carVariantId: z.string().uuid('carVariantId phải là GUID hợp lệ.'),
  selectedOptionCodes: z
    .array(z.string().max(80))
    .max(64, 'Số lượng mã tùy chọn không được vượt quá 64 mục.'),
  autoResolve: z.boolean().optional().default(false),
});

const saveSchema = z.object({
  carVariantId: z.string().uuid('carVariantId phải là GUID hợp lệ.'),
  car3DAssetId: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(2).max(160),
  selectedOptionCodes: z
    .array(z.string().max(80))
    .max(64, 'Số lượng mã tùy chọn không được vượt quá 64 mục.'),
  autoResolve: z.boolean().optional().default(true),
  isPublic: z.boolean().optional().default(true),
});

const createOptionSchema = z.object({
  optionGroupId: z.string().uuid(),
  code: z.string().trim().min(2).max(80),
  subCategory: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(500).optional().nullable(),
  hexColor: z.string().trim().max(9).optional().nullable(),
  paintFinish: z.enum(['Glossy', 'Metallic', 'Matte', 'Pearl']).optional().nullable(),
  roughness: z.number().min(0).max(1).optional().nullable(),
  metalness: z.number().min(0).max(1).optional().nullable(),
  clearcoat: z.number().min(0).max(1).optional().nullable(),
  clearcoatRoughness: z.number().min(0).max(1).optional().nullable(),
  defaultPriceDelta: z.number().min(0),
  isDefault: z.boolean().optional().default(false),
  displayOrder: z.number().int().min(0).max(999).optional().default(10),
  isActive: z.boolean().optional().default(true),
});

const updateOptionSchema = z.object({
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(500).optional().nullable(),
  hexColor: z.string().trim().max(9).optional().nullable(),
  paintFinish: z.enum(['Glossy', 'Metallic', 'Matte', 'Pearl']).optional().nullable(),
  roughness: z.number().min(0).max(1).optional().nullable(),
  metalness: z.number().min(0).max(1).optional().nullable(),
  clearcoat: z.number().min(0).max(1).optional().nullable(),
  clearcoatRoughness: z.number().min(0).max(1).optional().nullable(),
  defaultPriceDelta: z.number().min(0),
  isDefault: z.boolean().optional(),
  displayOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

const createOptionRuleSchema = z.object({
  sourceOptionId: z.string().uuid(),
  targetOptionId: z.string().uuid(),
  ruleType: z.enum(['Requires', 'Conflicts', 'Includes']),
  message: z.string().trim().min(4).max(350),
});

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

@Injectable()
export class ConfiguratorService {
  constructor(
    @Inject(SQL_DB_TOKEN) private readonly db: SqlDbService,
    @Inject(SERVICE_CONFIG_TOKEN) private readonly config: ServiceConfig,
  ) {}

  async getOptionCatalog(variantId?: string): Promise<ConfiguratorCatalogResponse> {
    const validVariantId = variantId && isUuid(variantId) ? variantId : null;

    const [groups, options, overrides, rules] = await Promise.all([
      this.db.query<{
        Id: string;
        Code: string;
        Name: string;
        Description: string | null;
        LinkedCameraPresetCode: string | null;
        SelectionMode: string;
        DisplayOrder: number;
      }>(
        `SELECT [Id], [Code], [Name], [Description], [LinkedCameraPresetCode], [SelectionMode], [DisplayOrder]
         FROM [OptionGroups] WHERE [IsActive] = 1 ORDER BY [DisplayOrder] ASC`,
      ),
      this.db.query<{
        Id: string;
        OptionGroupId: string;
        Code: string;
        SubCategory: string;
        Name: string;
        Description: string | null;
        HexColor: string | null;
        PaintFinish: string | null;
        Roughness: number | null;
        Metalness: number | null;
        Clearcoat: number | null;
        ClearcoatRoughness: number | null;
        DefaultPriceDelta: number;
        IsDefault: boolean;
        DisplayOrder: number;
      }>(
        `SELECT [Id], [OptionGroupId], [Code], [SubCategory], [Name], [Description],
                [HexColor], [PaintFinish], [Roughness], [Metalness], [Clearcoat], [ClearcoatRoughness],
                [DefaultPriceDelta], [IsDefault], [DisplayOrder]
         FROM [Options] WHERE [IsDeleted] = 0 AND [IsActive] = 1`,
      ),
      validVariantId
        ? this.db.query<{
            OptionId: string;
            PriceDeltaOverride: number | null;
            IsDefaultOverride: boolean | null;
            IsAvailable: boolean;
            DisplayOrder: number;
          }>(
            `SELECT [OptionId], [PriceDeltaOverride], [IsDefaultOverride], [IsAvailable], [DisplayOrder]
             FROM [VariantOptionOverrides] WHERE [CarVariantId] = @VariantId`,
            { VariantId: validVariantId },
          )
        : Promise.resolve([]),
      this.db.query<{
        Id: string;
        SourceCode: string;
        TargetCode: string;
        RuleType: string;
        Message: string;
      }>(
        `SELECT r.[Id], s.[Code] AS SourceCode, t.[Code] AS TargetCode, r.[RuleType], r.[Message]
         FROM [OptionRules] r
         INNER JOIN [Options] s ON s.[Id] = r.[SourceOptionId] AND s.[IsDeleted] = 0
         INNER JOIN [Options] t ON t.[Id] = r.[TargetOptionId] AND t.[IsDeleted] = 0
         WHERE r.[IsActive] = 1 AND (r.[CarVariantId] IS NULL OR (@VariantId IS NOT NULL AND r.[CarVariantId] = @VariantId))`,
        { VariantId: validVariantId },
      ),
    ]);

    const overrideMap = new Map(overrides.map((o) => [normalizeGuid(o.OptionId), o]));
    const optionsByGroup = new Map<string, typeof options>();
    for (const o of options) {
      const gid = normalizeGuid(o.OptionGroupId);
      const arr = optionsByGroup.get(gid) || [];
      arr.push(o);
      optionsByGroup.set(gid, arr);
    }

    const groupDtos: OptionGroupDto[] = groups.map((g) => {
      const gid = normalizeGuid(g.Id);
      const gOpts = (optionsByGroup.get(gid) || [])
        .filter((o) => {
          const ov = overrideMap.get(normalizeGuid(o.Id));
          return !ov || Boolean(ov.IsAvailable);
        })
        .sort((a, b) => {
          const oa = overrideMap.get(normalizeGuid(a.Id))?.DisplayOrder ?? a.DisplayOrder;
          const ob = overrideMap.get(normalizeGuid(b.Id))?.DisplayOrder ?? b.DisplayOrder;
          return Number(oa) - Number(ob);
        })
        .map((o) => {
          const ov = overrideMap.get(normalizeGuid(o.Id));
          return {
            id: normalizeGuid(o.Id),
            code: o.Code,
            groupCode: g.Code,
            subCategory: o.SubCategory,
            name: o.Name,
            description: o.Description ?? null,
            hexColor: o.HexColor ?? null,
            paintFinish: o.PaintFinish ?? null,
            roughness: o.Roughness !== null && o.Roughness !== undefined ? Number(o.Roughness) : null,
            metalness: o.Metalness !== null && o.Metalness !== undefined ? Number(o.Metalness) : null,
            clearcoat: o.Clearcoat !== null && o.Clearcoat !== undefined ? Number(o.Clearcoat) : null,
            clearcoatRoughness:
              o.ClearcoatRoughness !== null && o.ClearcoatRoughness !== undefined
                ? Number(o.ClearcoatRoughness)
                : null,
            priceDelta: Number(ov?.PriceDeltaOverride ?? o.DefaultPriceDelta),
            isDefault: Boolean(ov?.IsDefaultOverride ?? o.IsDefault),
            displayOrder: Number(ov?.DisplayOrder ?? o.DisplayOrder),
          };
        });

      return {
        id: gid,
        code: g.Code,
        name: g.Name,
        description: g.Description ?? null,
        linkedCameraPresetCode: g.LinkedCameraPresetCode ?? null,
        selectionMode: g.SelectionMode,
        displayOrder: Number(g.DisplayOrder),
        options: gOpts,
      };
    });

    return {
      groups: groupDtos,
      rules: rules.map((r) => ({
        id: normalizeGuid(r.Id),
        sourceOptionCode: r.SourceCode,
        targetOptionCode: r.TargetCode,
        ruleType: r.RuleType,
        message: r.Message,
      })),
    };
  }

  async evaluate(body: unknown, correlationId: string): Promise<CompatibilityEvaluationResult> {
    const req = parseOrThrow(evaluateSchema, body);
    const snapshot = await this.ensureVariantSnapshot(req.carVariantId, correlationId);
    const { catalog, rules } = await this.loadEngineInputs(req.carVariantId);

    return evaluateOptionCompatibility(
      Number(snapshot.BasePrice),
      Number(snapshot.DepositAmount),
      req.selectedOptionCodes,
      catalog,
      rules,
      req.autoResolve,
    );
  }

  async save(
    body: unknown,
    userId: string | null,
    correlationId: string,
  ): Promise<SavedConfigurationDto> {
    const req = parseOrThrow(saveSchema, body);
    const snapshot = await this.ensureVariantSnapshot(req.carVariantId, correlationId);
    const { catalog, rules } = await this.loadEngineInputs(req.carVariantId);

    const evaluated = evaluateOptionCompatibility(
      Number(snapshot.BasePrice),
      Number(snapshot.DepositAmount),
      req.selectedOptionCodes,
      catalog,
      rules,
      req.autoResolve,
    );

    if (!evaluated.isValid) {
      const reason = evaluated.conflicts.map((c) => c.message).join(' ');
      throw new BusinessRuleException('CONFIGURATION_CONFLICT', `Cấu hình xe không hợp lệ: ${reason}`);
    }

    return this.db.withTransaction(async (tx) => {
      const shareCode = await this.generateUniqueShareCode(tx);
      const id = createUuidV7();
      const now = new Date();
      const thumbnail = snapshot.ThumbnailUrl || '/storage/images/poc-coupe-fallback.svg';

      await tx.execute(
        `INSERT INTO [SavedConfigurations]
          ([Id], [ShareCode], [UserId], [CarVariantId], [Car3DAssetId],
           [BrandNameSnapshot], [ModelNameSnapshot], [ModelSlugSnapshot], [VariantNameSnapshot], [Name],
           [BasePriceSnapshot], [OptionsTotalSnapshot], [PackageSavingsSnapshot], [GrandTotalSnapshot], [DepositAmountSnapshot],
           [ThumbnailUrl], [IsPublic], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt])
         VALUES
          (@Id, @ShareCode, @UserId, @CarVariantId, @Car3DAssetId,
           @BrandName, @ModelName, @ModelSlug, @VariantName, @Name,
           @BasePrice, @OptionsTotal, @PackageSavings, @GrandTotal, @DepositAmount,
           @ThumbnailUrl, @IsPublic, @CreatedAt, NULL, 0, NULL)`,
        {
          Id: id,
          ShareCode: shareCode,
          UserId: userId,
          CarVariantId: snapshot.CarVariantId,
          Car3DAssetId: req.car3DAssetId ?? null,
          BrandName: snapshot.BrandName,
          ModelName: snapshot.ModelName,
          ModelSlug: snapshot.ModelSlug,
          VariantName: snapshot.VariantName,
          Name: req.name,
          BasePrice: evaluated.basePrice,
          OptionsTotal: evaluated.optionsTotal,
          PackageSavings: evaluated.packageSavings,
          GrandTotal: evaluated.grandTotal,
          DepositAmount: evaluated.depositAmount,
          ThumbnailUrl: thumbnail,
          IsPublic: req.isPublic ? 1 : 0,
          CreatedAt: now,
        },
      );

      for (const item of evaluated.items) {
        await tx.execute(
          `INSERT INTO [SavedConfigurationItems]
            ([Id], [ConfigurationId], [OptionId], [OptionCodeSnapshot], [OptionNameSnapshot],
             [OptionGroupCodeSnapshot], [SubCategorySnapshot], [RetailPriceDeltaAtSave],
             [PriceDeltaAtSave], [IsIncludedFree], [IncludedByPackageOptionId], [CreatedAt], [UpdatedAt])
           VALUES
            (@Id, @ConfigId, @OptionId, @Code, @Name,
             @GroupCode, @SubCategory, @RetailPrice,
             @PriceDelta, @IsFree, @IncludedByPkg, @CreatedAt, NULL)`,
          {
            Id: createUuidV7(),
            ConfigId: id,
            OptionId: item.optionId,
            Code: item.code,
            Name: item.name,
            GroupCode: item.groupCode,
            SubCategory: item.subCategory,
            RetailPrice: item.retailPriceDelta,
            PriceDelta: item.effectivePriceDelta,
            IsFree: item.isIncludedFree ? 1 : 0,
            IncludedByPkg: item.includedByPackageOptionId,
            CreatedAt: now,
          },
        );
      }

      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.ConfigurationSavedV1,
        producer: 'AUTO360.Configurator.API',
        correlationId,
        configurationId: id,
        shareCode,
        userId,
        carVariantId: normalizeGuid(snapshot.CarVariantId),
        grandTotal: evaluated.grandTotal,
      });

      return {
        id,
        shareCode,
        userId,
        carVariantId: normalizeGuid(snapshot.CarVariantId),
        car3DAssetId: req.car3DAssetId ?? null,
        brandName: snapshot.BrandName,
        modelName: snapshot.ModelName,
        modelSlug: snapshot.ModelSlug,
        variantName: snapshot.VariantName,
        name: req.name,
        basePrice: evaluated.basePrice,
        optionsTotal: evaluated.optionsTotal,
        packageSavings: evaluated.packageSavings,
        grandTotal: evaluated.grandTotal,
        depositAmount: evaluated.depositAmount,
        thumbnailUrl: thumbnail,
        isPublic: req.isPublic,
        createdAtUtc: now.toISOString(),
        items: evaluated.items,
      };
    });
  }

  async getByShareCode(shareCode: string, actorUserId: string | null): Promise<SavedConfigurationDto> {
    const normalized = shareCode.trim().toUpperCase();
    const row = await this.db.queryOne<SavedConfigRow>(
      `SELECT TOP (1) * FROM [SavedConfigurations]
       WHERE [ShareCode] = @Code AND [IsDeleted] = 0
         AND ([IsPublic] = 1 OR (@ActorId IS NOT NULL AND [UserId] = @ActorId))`,
      { Code: normalized, ActorId: actorUserId },
    );
    if (!row) throw new NotFoundException('Configuration', shareCode);

    const items = await this.loadSavedConfigItems(row.Id);
    const includeOwnerId =
      Boolean(actorUserId) && normalizeNullableGuid(row.UserId) === normalizeNullableGuid(actorUserId);
    return this.mapSavedConfig(row, items, includeOwnerId);
  }

  async getMyConfigurations(userId: string): Promise<SavedConfigurationDto[]> {
    const rows = await this.db.query<SavedConfigRow>(
      `SELECT TOP (50) * FROM [SavedConfigurations]
       WHERE [UserId] = @UserId AND [IsDeleted] = 0
       ORDER BY [CreatedAt] DESC`,
      { UserId: userId },
    );
    const result: SavedConfigurationDto[] = [];
    for (const r of rows) {
      const items = await this.loadSavedConfigItems(r.Id);
      result.push(this.mapSavedConfig(r, items, true));
    }
    return result;
  }

  async deleteConfiguration(configurationId: string, actor: CurrentUser): Promise<void> {
    if (!isUuid(configurationId)) throw new NotFoundException('Configuration', configurationId);
    const row = await this.db.queryOne<{ Id: string; UserId: string | null }>(
      `SELECT [Id], [UserId] FROM [SavedConfigurations] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: configurationId },
    );
    if (!row) throw new NotFoundException('Configuration', configurationId);

    const isOwner =
      Boolean(actor.userId) && normalizeNullableGuid(row.UserId) === normalizeNullableGuid(actor.userId);
    const isAdmin = actor.hasRole(RoleNames.SuperAdmin);
    if (!isOwner && !isAdmin) {
      throw new ForbiddenException('Bạn chỉ có thể xóa các cấu hình xe thuộc Garage của mình.');
    }

    await this.db.execute(
      `UPDATE [SavedConfigurations] SET [IsDeleted] = 1, [DeletedAt] = @Now WHERE [Id] = @Id`,
      { Now: new Date(), Id: configurationId },
    );
  }

  // ==================== ADMIN OPTIONS & RULES CRUD ====================
  async getOptionCatalogAdmin() {
    const [groups, options, rules] = await Promise.all([
      this.db.query<{
        Id: string;
        Code: string;
        Name: string;
        Description: string | null;
        LinkedCameraPresetCode: string | null;
        SelectionMode: string;
        DisplayOrder: number;
        IsActive: boolean;
      }>(`SELECT * FROM [OptionGroups] ORDER BY [DisplayOrder] ASC`),
      this.db.query<{
        Id: string;
        OptionGroupId: string;
        Code: string;
        SubCategory: string;
        Name: string;
        Description: string | null;
        HexColor: string | null;
        PaintFinish: string | null;
        Roughness: number | null;
        Metalness: number | null;
        Clearcoat: number | null;
        ClearcoatRoughness: number | null;
        DefaultPriceDelta: number;
        IsDefault: boolean;
        DisplayOrder: number;
        IsActive: boolean;
      }>(`SELECT * FROM [Options] WHERE [IsDeleted] = 0 ORDER BY [DisplayOrder] ASC, [Code] ASC`),
      this.db.query<{
        Id: string;
        SourceOptionId: string;
        SourceCode: string;
        SourceName: string;
        TargetOptionId: string;
        TargetCode: string;
        TargetName: string;
        RuleType: string;
        Message: string;
        IsActive: boolean;
      }>(`
        SELECT r.[Id], r.[SourceOptionId], s.[Code] AS SourceCode, s.[Name] AS SourceName,
               r.[TargetOptionId], t.[Code] AS TargetCode, t.[Name] AS TargetName,
               r.[RuleType], r.[Message], r.[IsActive]
        FROM [OptionRules] r
        INNER JOIN [Options] s ON s.[Id] = r.[SourceOptionId] AND s.[IsDeleted] = 0
        INNER JOIN [Options] t ON t.[Id] = r.[TargetOptionId] AND t.[IsDeleted] = 0
        WHERE r.[IsActive] = 1
        ORDER BY r.[RuleType] ASC, s.[Code] ASC
      `),
    ]);

    const groupById = new Map(groups.map((g) => [normalizeGuid(g.Id), g]));
    return {
      groups: groups.map((g) => ({
        id: normalizeGuid(g.Id),
        code: g.Code,
        name: g.Name,
        description: g.Description ?? null,
        linkedCameraPresetCode: g.LinkedCameraPresetCode ?? null,
        selectionMode: g.SelectionMode,
        displayOrder: Number(g.DisplayOrder),
        isActive: Boolean(g.IsActive),
      })),
      options: options.map((o) => {
        const gid = normalizeGuid(o.OptionGroupId);
        const grp = groupById.get(gid);
        return {
          id: normalizeGuid(o.Id),
          optionGroupId: gid,
          groupCode: grp?.Code || '',
          groupName: grp?.Name || '',
          code: o.Code,
          subCategory: o.SubCategory,
          name: o.Name,
          description: o.Description ?? null,
          hexColor: o.HexColor ?? null,
          paintFinish: o.PaintFinish ?? null,
          roughness: o.Roughness !== null && o.Roughness !== undefined ? Number(o.Roughness) : null,
          metalness: o.Metalness !== null && o.Metalness !== undefined ? Number(o.Metalness) : null,
          clearcoat: o.Clearcoat !== null && o.Clearcoat !== undefined ? Number(o.Clearcoat) : null,
          clearcoatRoughness:
            o.ClearcoatRoughness !== null && o.ClearcoatRoughness !== undefined
              ? Number(o.ClearcoatRoughness)
              : null,
          priceDelta: Number(o.DefaultPriceDelta),
          isDefault: Boolean(o.IsDefault),
          displayOrder: Number(o.DisplayOrder),
          isActive: Boolean(o.IsActive),
        };
      }),
      rules: rules.map((r) => ({
        id: normalizeGuid(r.Id),
        sourceOptionId: normalizeGuid(r.SourceOptionId),
        sourceOptionCode: r.SourceCode,
        sourceOptionName: r.SourceName,
        targetOptionId: normalizeGuid(r.TargetOptionId),
        targetOptionCode: r.TargetCode,
        targetOptionName: r.TargetName,
        ruleType: r.RuleType,
        message: r.Message,
        isActive: Boolean(r.IsActive),
      })),
    };
  }

  async createOption(body: unknown) {
    const req = parseOrThrow(createOptionSchema, body);
    const code = req.code.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_');
    const id = createUuidV7();
    const now = new Date();
    try {
      await this.db.execute(
        `INSERT INTO [Options]
          ([Id], [OptionGroupId], [Code], [SubCategory], [Name], [Description],
           [HexColor], [PaintFinish], [Roughness], [Metalness], [Clearcoat], [ClearcoatRoughness],
           [ThumbnailUrl], [DefaultPriceDelta], [IsDefault], [DisplayOrder], [IsActive], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt])
         VALUES
          (@Id, @GroupId, @Code, @SubCat, @Name, @Desc,
           @Hex, @Finish, @Rough, @Metal, @Clear, @ClearRough,
           NULL, @Price, @IsDef, @Order, @Active, @Now, NULL, 0, NULL)`,
        {
          Id: id,
          GroupId: req.optionGroupId,
          Code: code,
          SubCat: req.subCategory,
          Name: req.name,
          Desc: req.description || null,
          Hex: req.hexColor || null,
          Finish: req.paintFinish || null,
          Rough: req.roughness ?? null,
          Metal: req.metalness ?? null,
          Clear: req.clearcoat ?? null,
          ClearRough: req.clearcoatRoughness ?? null,
          Price: req.defaultPriceDelta,
          IsDef: req.isDefault ? 1 : 0,
          Order: req.displayOrder,
          Active: req.isActive ? 1 : 0,
          Now: now,
        },
      );
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('OPTION_CODE_EXISTS', `Mã tùy chọn '${code}' đã tồn tại.`);
      }
      throw err;
    }
    return { id, code, name: req.name, priceDelta: req.defaultPriceDelta };
  }

  async updateOption(id: string, body: unknown) {
    if (!isUuid(id)) throw new NotFoundException('Option', id);
    const req = parseOrThrow(updateOptionSchema, body);
    const existing = await this.db.queryOne<{ Id: string; Code: string; IsDefault: boolean; DisplayOrder: number; IsActive: boolean }>(
      `SELECT [Id], [Code], [IsDefault], [DisplayOrder], [IsActive] FROM [Options] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: id },
    );
    if (!existing) throw new NotFoundException('Option', id);

    await this.db.execute(
      `UPDATE [Options]
       SET [Name] = @Name, [Description] = @Desc, [HexColor] = @Hex, [PaintFinish] = @Finish,
           [Roughness] = @Rough, [Metalness] = @Metal, [Clearcoat] = @Clear, [ClearcoatRoughness] = @ClearRough,
           [DefaultPriceDelta] = @Price, [IsDefault] = @IsDef, [DisplayOrder] = @Order, [IsActive] = @Active, [UpdatedAt] = @Now
       WHERE [Id] = @Id`,
      {
        Id: id,
        Name: req.name,
        Desc: req.description ?? null,
        Hex: req.hexColor ?? null,
        Finish: req.paintFinish ?? null,
        Rough: req.roughness ?? null,
        Metal: req.metalness ?? null,
        Clear: req.clearcoat ?? null,
        ClearRough: req.clearcoatRoughness ?? null,
        Price: req.defaultPriceDelta,
        IsDef: (req.isDefault ?? Boolean(existing.IsDefault)) ? 1 : 0,
        Order: req.displayOrder ?? Number(existing.DisplayOrder),
        Active: (req.isActive ?? Boolean(existing.IsActive)) ? 1 : 0,
        Now: new Date(),
      },
    );
    return { id: normalizeGuid(existing.Id), code: existing.Code, name: req.name, priceDelta: req.defaultPriceDelta };
  }

  async deleteOption(id: string): Promise<void> {
    if (!isUuid(id)) throw new NotFoundException('Option', id);
    const now = new Date();
    const affected = await this.db.execute(
      `UPDATE [Options] SET [IsDeleted] = 1, [IsActive] = 0, [DeletedAt] = @Now, [UpdatedAt] = @Now WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Now: now, Id: id },
    );
    if (affected === 0) throw new NotFoundException('Option', id);
  }

  async createOptionRule(body: unknown) {
    const req = parseOrThrow(createOptionRuleSchema, body);
    if (normalizeGuid(req.sourceOptionId) === normalizeGuid(req.targetOptionId)) {
      throw new BusinessRuleException('SELF_RULE_NOT_ALLOWED', 'Tùy chọn nguồn và tùy chọn đích không thể trùng nhau.');
    }
    const id = createUuidV7();
    await this.db.execute(
      `INSERT INTO [OptionRules] ([Id], [CarVariantId], [SourceOptionId], [TargetOptionId], [RuleType], [Message], [IsActive], [CreatedAt], [UpdatedAt])
       VALUES (@Id, NULL, @Src, @Tgt, @RuleType, @Msg, 1, @Now, NULL)`,
      {
        Id: id,
        Src: req.sourceOptionId,
        Tgt: req.targetOptionId,
        RuleType: req.ruleType,
        Msg: req.message,
        Now: new Date(),
      },
    );
    return { id, ruleType: req.ruleType, message: req.message };
  }

  async deleteOptionRule(id: string): Promise<void> {
    if (!isUuid(id)) throw new NotFoundException('OptionRule', id);
    const affected = await this.db.execute(
      `UPDATE [OptionRules] SET [IsActive] = 0, [UpdatedAt] = @Now WHERE [Id] = @Id AND [IsActive] = 1`,
      { Now: new Date(), Id: id },
    );
    if (affected === 0) throw new NotFoundException('OptionRule', id);
  }

  private async ensureVariantSnapshot(
    variantId: string,
    correlationId: string,
  ): Promise<VariantSnapshotRow> {
    const existing = await this.db.queryOne<VariantSnapshotRow>(
      `SELECT * FROM [VariantPriceSnapshots] WHERE [CarVariantId] = @VariantId`,
      { VariantId: variantId },
    );

    const fifteenMinAgo = Date.now() - 15 * 60 * 1000;
    if (existing && new Date(existing.SyncedAtUtc).getTime() > fifteenMinAgo) {
      return existing;
    }

    type RemoteVariantDto = {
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
    };
    let remote: RemoteVariantDto | null = null;

    try {
      const resp = await fetch(`${this.config.services.catalogApi}/api/v1/variants/${variantId}`, {
        headers: { [CORRELATION_HEADER]: correlationId },
        signal: AbortSignal.timeout(8000),
      });
      if (resp.status === 404) {
        remote = null;
      } else if (!resp.ok) {
        if (existing) return existing;
        throw new Error(`Catalog lookup failed (${resp.status})`);
      } else {
        remote = (await resp.json()) as RemoteVariantDto;
      }
    } catch (err) {
      if (existing) return existing;
      throw err;
    }

    if (!remote) {
      if (existing) {
        await this.db.execute(`DELETE FROM [VariantPriceSnapshots] WHERE [CarVariantId] = @VariantId`, {
          VariantId: variantId,
        });
      }
      throw new NotFoundException('CarVariant', variantId);
    }

    const now = new Date();
    try {
      await this.db.execute(
        `IF EXISTS (SELECT 1 FROM [VariantPriceSnapshots] WHERE [CarVariantId] = @CarVariantId)
           UPDATE [VariantPriceSnapshots]
           SET [CarModelId] = @CarModelId, [BrandName] = @BrandName, [ModelName] = @ModelName,
               [ModelSlug] = @ModelSlug, [VariantName] = @VariantName, [VariantSlug] = @VariantSlug,
               [BasePrice] = @BasePrice, [DepositAmount] = @DepositAmount, [ThumbnailUrl] = @ThumbnailUrl,
               [SyncedAtUtc] = @SyncedAtUtc
           WHERE [CarVariantId] = @CarVariantId
         ELSE
           INSERT INTO [VariantPriceSnapshots]
             ([CarVariantId], [CarModelId], [BrandName], [ModelName], [ModelSlug], [VariantName],
              [VariantSlug], [BasePrice], [DepositAmount], [ThumbnailUrl], [SyncedAtUtc], [LastPriceChangedAtUtc])
           VALUES
             (@CarVariantId, @CarModelId, @BrandName, @ModelName, @ModelSlug, @VariantName,
              @VariantSlug, @BasePrice, @DepositAmount, @ThumbnailUrl, @SyncedAtUtc, NULL)`,
        {
          CarVariantId: remote.id,
          CarModelId: remote.carModelId,
          BrandName: remote.brandName,
          ModelName: remote.modelName,
          ModelSlug: remote.modelSlug,
          VariantName: remote.variantName,
          VariantSlug: remote.variantSlug,
          BasePrice: remote.basePrice,
          DepositAmount: remote.depositAmount,
          ThumbnailUrl: remote.thumbnailUrl,
          SyncedAtUtc: now,
        },
      );
    } catch (err) {
      if (!isSqlUniqueViolation(err)) throw err;
    }

    return {
      CarVariantId: remote.id,
      CarModelId: remote.carModelId,
      BrandName: remote.brandName,
      ModelName: remote.modelName,
      ModelSlug: remote.modelSlug,
      VariantName: remote.variantName,
      VariantSlug: remote.variantSlug,
      BasePrice: remote.basePrice,
      DepositAmount: remote.depositAmount,
      ThumbnailUrl: remote.thumbnailUrl,
      SyncedAtUtc: now,
    };
  }

  private async loadEngineInputs(
    variantId: string,
  ): Promise<{ catalog: OptionDefinition[]; rules: OptionRuleDefinition[] }> {
    const [options, overrides, rules] = await Promise.all([
      this.db.query<{
        Id: string;
        Code: string;
        GroupCode: string;
        SelectionMode: string;
        SubCategory: string;
        Name: string;
        DefaultPriceDelta: number;
        IsDefault: boolean;
      }>(
        `SELECT o.[Id], o.[Code], g.[Code] AS GroupCode, g.[SelectionMode], o.[SubCategory],
                o.[Name], o.[DefaultPriceDelta], o.[IsDefault]
         FROM [Options] o
         INNER JOIN [OptionGroups] g ON g.[Id] = o.[OptionGroupId]
         WHERE o.[IsDeleted] = 0 AND o.[IsActive] = 1 AND g.[IsActive] = 1`,
      ),
      this.db.query<{
        OptionId: string;
        PriceDeltaOverride: number | null;
        IsDefaultOverride: boolean | null;
        IsAvailable: boolean;
      }>(
        `SELECT [OptionId], [PriceDeltaOverride], [IsDefaultOverride], [IsAvailable]
         FROM [VariantOptionOverrides] WHERE [CarVariantId] = @VariantId`,
        { VariantId: variantId },
      ),
      this.db.query<{
        SourceOptionId: string;
        SourceCode: string;
        TargetOptionId: string;
        TargetCode: string;
        RuleType: string;
        Message: string;
      }>(
        `SELECT r.[SourceOptionId], s.[Code] AS SourceCode, r.[TargetOptionId], t.[Code] AS TargetCode,
                r.[RuleType], r.[Message]
         FROM [OptionRules] r
         INNER JOIN [Options] s ON s.[Id] = r.[SourceOptionId] AND s.[IsDeleted] = 0
         INNER JOIN [Options] t ON t.[Id] = r.[TargetOptionId] AND t.[IsDeleted] = 0
         WHERE r.[IsActive] = 1 AND (r.[CarVariantId] IS NULL OR r.[CarVariantId] = @VariantId)`,
        { VariantId: variantId },
      ),
    ]);

    const ovMap = new Map(overrides.map((o) => [normalizeGuid(o.OptionId), o]));
    const catalog: OptionDefinition[] = [];
    for (const o of options) {
      const ov = ovMap.get(normalizeGuid(o.Id));
      if (ov && !ov.IsAvailable) continue;
      catalog.push({
        id: normalizeGuid(o.Id),
        code: o.Code,
        groupCode: o.GroupCode,
        groupSelectionMode: o.SelectionMode as OptionSelectionMode,
        subCategory: o.SubCategory,
        name: o.Name,
        effectivePriceDelta: Number(ov?.PriceDeltaOverride ?? o.DefaultPriceDelta),
        isDefault: Boolean(ov?.IsDefaultOverride ?? o.IsDefault),
      });
    }

    const mappedRules: OptionRuleDefinition[] = rules.map((r) => ({
      sourceOptionId: normalizeGuid(r.SourceOptionId),
      sourceCode: r.SourceCode,
      targetOptionId: normalizeGuid(r.TargetOptionId),
      targetCode: r.TargetCode,
      ruleType: r.RuleType as OptionRuleType,
      message: r.Message,
    }));

    return { catalog, rules: mappedRules };
  }

  private async generateUniqueShareCode(tx: SqlExecutor): Promise<string> {
    for (let attempt = 0; attempt < 12; attempt++) {
      const bytes = randomBytes(8);
      let suffix = '';
      for (let i = 0; i < 8; i++) suffix += SHARE_ALPHABET[bytes[i] % SHARE_ALPHABET.length];
      const code = `A360-${suffix}`;
      const dup = await tx.queryOne<{ found: number }>(
        `SELECT 1 AS found FROM [SavedConfigurations] WHERE [ShareCode] = @Code`,
        { Code: code },
      );
      if (!dup) return code;
    }
    throw new ConflictException(
      'SHARECODE_GENERATION_FAILED',
      'Không thể sinh mã chia sẻ cấu hình duy nhất. Vui lòng thử lại.',
    );
  }

  private async loadSavedConfigItems(configId: string): Promise<SavedConfigItemRow[]> {
    return this.db.query<SavedConfigItemRow>(
      `SELECT [OptionId], [OptionCodeSnapshot], [OptionNameSnapshot], [OptionGroupCodeSnapshot],
              [SubCategorySnapshot], [RetailPriceDeltaAtSave], [PriceDeltaAtSave],
              [IsIncludedFree], [IncludedByPackageOptionId]
       FROM [SavedConfigurationItems]
       WHERE [ConfigurationId] = @ConfigId
       ORDER BY [OptionGroupCodeSnapshot] ASC, [OptionCodeSnapshot] ASC`,
      { ConfigId: configId },
    );
  }

  private mapSavedConfig(
    c: SavedConfigRow,
    rawItems: SavedConfigItemRow[],
    includeOwnerId: boolean,
  ): SavedConfigurationDto {
    const codeById = new Map(rawItems.map((i) => [normalizeGuid(i.OptionId), i.OptionCodeSnapshot]));
    const items: EvaluatedOptionLineDto[] = rawItems.map((i) => {
      const pkgId = normalizeNullableGuid(i.IncludedByPackageOptionId);
      return {
        optionId: normalizeGuid(i.OptionId),
        code: i.OptionCodeSnapshot,
        groupCode: i.OptionGroupCodeSnapshot,
        subCategory: i.SubCategorySnapshot,
        name: i.OptionNameSnapshot,
        retailPriceDelta: Number(i.RetailPriceDeltaAtSave),
        effectivePriceDelta: Number(i.PriceDeltaAtSave),
        isIncludedFree: Boolean(i.IsIncludedFree),
        includedByPackageCode: pkgId ? codeById.get(pkgId) ?? null : null,
        includedByPackageOptionId: pkgId,
      };
    });

    return {
      id: normalizeGuid(c.Id),
      shareCode: c.ShareCode,
      userId: includeOwnerId ? normalizeNullableGuid(c.UserId) : null,
      carVariantId: normalizeGuid(c.CarVariantId),
      car3DAssetId: normalizeNullableGuid(c.Car3DAssetId),
      brandName: c.BrandNameSnapshot,
      modelName: c.ModelNameSnapshot,
      modelSlug: c.ModelSlugSnapshot,
      variantName: c.VariantNameSnapshot,
      name: c.Name,
      basePrice: Number(c.BasePriceSnapshot),
      optionsTotal: Number(c.OptionsTotalSnapshot),
      packageSavings: Number(c.PackageSavingsSnapshot),
      grandTotal: Number(c.GrandTotalSnapshot),
      depositAmount: Number(c.DepositAmountSnapshot),
      thumbnailUrl: c.ThumbnailUrl ?? null,
      isPublic: Boolean(c.IsPublic),
      createdAtUtc: new Date(c.CreatedAt).toISOString(),
      items,
    };
  }
}

interface SavedConfigRow {
  Id: string;
  ShareCode: string;
  UserId: string | null;
  CarVariantId: string;
  Car3DAssetId: string | null;
  BrandNameSnapshot: string;
  ModelNameSnapshot: string;
  ModelSlugSnapshot: string;
  VariantNameSnapshot: string;
  Name: string;
  BasePriceSnapshot: number;
  OptionsTotalSnapshot: number;
  PackageSavingsSnapshot: number;
  GrandTotalSnapshot: number;
  DepositAmountSnapshot: number;
  ThumbnailUrl: string | null;
  IsPublic: boolean;
  CreatedAt: Date;
}

interface SavedConfigItemRow {
  OptionId: string;
  OptionCodeSnapshot: string;
  OptionNameSnapshot: string;
  OptionGroupCodeSnapshot: string;
  SubCategorySnapshot: string;
  RetailPriceDeltaAtSave: number;
  PriceDeltaAtSave: number;
  IsIncludedFree: boolean;
  IncludedByPackageOptionId: string | null;
}

export class CarPriceChangedConsumerHandler implements IntegrationEventHandler {
  readonly eventType = EventRoutingKeys.CarPriceChangedV1;
  readonly consumerName = 'Configurator.CarPriceChangedConsumerHandler';

  async handle(tx: SqlExecutor, _messageId: string, payloadJson: string): Promise<void> {
    const evt = JSON.parse(payloadJson) as {
      carVariantId?: string;
      CarVariantId?: string;
      newBasePrice?: number;
      NewBasePrice?: number;
      newDepositAmount?: number;
      NewDepositAmount?: number;
      occurredAtUtc?: string;
      OccurredAtUtc?: string;
    };

    const variantId = evt.carVariantId || evt.CarVariantId;
    if (!variantId || !isUuid(variantId)) return;

    const existing = await tx.queryOne<{ LastPriceChangedAtUtc: Date | null }>(
      `SELECT [LastPriceChangedAtUtc] FROM [VariantPriceSnapshots] WHERE [CarVariantId] = @Id`,
      { Id: variantId },
    );
    if (!existing) return;

    const occurredAt = new Date(evt.occurredAtUtc || evt.OccurredAtUtc || Date.now());
    if (
      existing.LastPriceChangedAtUtc &&
      occurredAt.getTime() < new Date(existing.LastPriceChangedAtUtc).getTime()
    ) {
      return;
    }

    await tx.execute(
      `UPDATE [VariantPriceSnapshots]
       SET [BasePrice] = @BasePrice, [DepositAmount] = @DepositAmount,
           [SyncedAtUtc] = @Now, [LastPriceChangedAtUtc] = @OccurredAt
       WHERE [CarVariantId] = @Id`,
      {
        BasePrice: Number(evt.newBasePrice ?? evt.NewBasePrice ?? 0),
        DepositAmount: Number(evt.newDepositAmount ?? evt.NewDepositAmount ?? 0),
        Now: new Date(),
        OccurredAt: occurredAt,
        Id: variantId,
      },
    );
  }
}
