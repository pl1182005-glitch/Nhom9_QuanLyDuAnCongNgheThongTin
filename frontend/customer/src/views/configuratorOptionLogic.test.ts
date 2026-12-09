import { describe, expect, it } from 'vitest';
import {
  applyOptionSelection,
  describeOption3DImpact,
  extractUserOwnedOptionCodes,
  getOptionExclusivitySlot,
  reconcileSelectionWithCatalog,
} from './configuratorOptionLogic';
import type {
  Asset3DMaterialMapping,
  Asset3DMeshMapping,
  OptionGroupDto,
  OptionItemDto,
  OptionRuleDto,
} from '../services/apiClient';
import type { Car3DRuntimeCapabilities } from '../components/three/CarModelRig';

function makeOpt(partial: Partial<OptionItemDto> & Pick<OptionItemDto, 'code' | 'groupCode' | 'subCategory' | 'name'>): OptionItemDto {
  return {
    id: partial.code,
    code: partial.code,
    groupCode: partial.groupCode,
    subCategory: partial.subCategory,
    name: partial.name,
    description: partial.description ?? null,
    hexColor: partial.hexColor ?? null,
    paintFinish: partial.paintFinish ?? null,
    roughness: partial.roughness ?? null,
    metalness: partial.metalness ?? null,
    clearcoat: partial.clearcoat ?? null,
    clearcoatRoughness: partial.clearcoatRoughness ?? null,
    priceDelta: partial.priceDelta ?? 0,
    isDefault: partial.isDefault ?? false,
    displayOrder: partial.displayOrder ?? 1,
  };
}

const PAINT_RED = makeOpt({ code: 'PAINT_RACING_RED_MET', groupCode: 'EXTERIOR', subCategory: 'Paint', name: 'Đỏ Đua', hexColor: '#D71920', paintFinish: 'Metallic', isDefault: true });
const PAINT_COBALT = makeOpt({ code: 'PAINT_COBALT_MET', groupCode: 'EXTERIOR', subCategory: 'Paint', name: 'Xanh Cobalt', hexColor: '#15428B', paintFinish: 'Metallic', priceDelta: 92_000_000 });
const CALIPER_RED = makeOpt({ code: 'CALIPER_RED', groupCode: 'EXTERIOR', subCategory: 'BrakeCaliper', name: 'Kẹp phanh Đỏ', hexColor: '#D71920', isDefault: true });
const CALIPER_YELLOW = makeOpt({ code: 'CALIPER_YELLOW_PCCB', groupCode: 'EXTERIOR', subCategory: 'BrakeCaliper', name: 'Kẹp phanh Vàng PCCB', hexColor: '#E5B80B', priceDelta: 45_000_000 });
const SPOILER = makeOpt({ code: 'EXT_REAR_WING_CARBON', groupCode: 'EXTERIOR', subCategory: 'Spoiler', name: 'Cánh gió sau Carbon GT', description: 'Tăng lực ép khí động học cầu sau ở tốc độ cao (hiển thị trực tiếp 3D)', priceDelta: 135_000_000 });
const WHEEL_20 = makeOpt({ code: 'WHEEL_20_TITANIUM', groupCode: 'WHEELS', subCategory: 'RimDesign', name: 'Mâm đúc 20 inch Bạc Titanium', hexColor: '#C2C6CD', isDefault: true });
const WHEEL_21_AURUM = makeOpt({ code: 'WHEEL_21_FORGED_AURUM', groupCode: 'WHEELS', subCategory: 'RimDesign', name: 'Mâm rèn 21 inch Vàng Aurum', hexColor: '#9E8555', priceDelta: 148_000_000 });
const SEAT_BLACK = makeOpt({ code: 'INT_OBSIDIAN_LEATHER', groupCode: 'INTERIOR', subCategory: 'SeatColor', name: 'Da Nappa Đen', hexColor: '#232428', isDefault: true });
const SEAT_BORDEAUX = makeOpt({ code: 'INT_BORDEAUX_LEATHER', groupCode: 'INTERIOR', subCategory: 'SeatColor', name: 'Da Nappa Đỏ Bordeaux', hexColor: '#691B22', priceDelta: 88_000_000 });
const TRIM_CARBON = makeOpt({ code: 'INT_TRIM_CARBON', groupCode: 'INTERIOR', subCategory: 'Trim', name: 'Ốp nội thất Carbon', priceDelta: 72_000_000 });
const PERF_PCCB = makeOpt({ code: 'PERF_CERAMIC_BRAKES', groupCode: 'PERFORMANCE', subCategory: 'Brakes', name: 'Phanh Gốm PCCB', priceDelta: 420_000_000 });
const PKG_CARBON = makeOpt({ code: 'PKG_CARBON_SPORT', groupCode: 'PACKAGES', subCategory: 'Package', name: 'Gói Carbon Sport', priceDelta: 180_000_000 });

const GROUPS: OptionGroupDto[] = [
  { id: 'g1', code: 'EXTERIOR', name: 'Ngoại thất', description: null, linkedCameraPresetCode: 'CINEMATIC', selectionMode: 'Multiple', displayOrder: 1, options: [PAINT_RED, PAINT_COBALT, SPOILER, CALIPER_RED, CALIPER_YELLOW] },
  { id: 'g2', code: 'WHEELS', name: 'Mâm & Lốp xe', description: null, linkedCameraPresetCode: 'WHEELS', selectionMode: 'Single', displayOrder: 2, options: [WHEEL_20, WHEEL_21_AURUM] },
  { id: 'g3', code: 'INTERIOR', name: 'Nội thất', description: null, linkedCameraPresetCode: 'INTERIOR', selectionMode: 'Multiple', displayOrder: 3, options: [SEAT_BLACK, SEAT_BORDEAUX, TRIM_CARBON] },
  { id: 'g4', code: 'PERFORMANCE', name: 'Vận hành', description: null, linkedCameraPresetCode: 'CINEMATIC', selectionMode: 'Multiple', displayOrder: 4, options: [PERF_PCCB] },
  { id: 'g5', code: 'PACKAGES', name: 'Gói trang bị', description: null, linkedCameraPresetCode: 'CINEMATIC', selectionMode: 'Multiple', displayOrder: 5, options: [PKG_CARBON] },
];

const RULES: OptionRuleDto[] = [
  { id: 'r1', sourceOptionCode: 'PKG_CARBON_SPORT', targetOptionCode: 'INT_TRIM_CARBON', ruleType: 'Includes', message: '' },
  { id: 'r2', sourceOptionCode: 'PKG_CARBON_SPORT', targetOptionCode: 'EXT_REAR_WING_CARBON', ruleType: 'Includes', message: '' },
  { id: 'r3', sourceOptionCode: 'PKG_CARBON_SPORT', targetOptionCode: 'WHEEL_20_TITANIUM', ruleType: 'Conflicts', message: '' },
  { id: 'r4', sourceOptionCode: 'PERF_CERAMIC_BRAKES', targetOptionCode: 'CALIPER_YELLOW_PCCB', ruleType: 'Requires', message: '' },
];

describe('configuratorOptionLogic', () => {
  it('computes distinct exclusivity slots for Single groups vs exclusive subCategories', () => {
    expect(getOptionExclusivitySlot(WHEEL_20, 'Single')).toBe('GROUP:wheels');
    expect(getOptionExclusivitySlot(CALIPER_RED, 'Multiple')).toBe('SUB:brakecaliper');
    expect(getOptionExclusivitySlot(SPOILER, 'Multiple')).toBeNull();
  });

  it('keeps consecutive wheel and brake caliper clicks independent and treats clicking active radio as noop', () => {
    let codes = ['PAINT_RACING_RED_MET', 'CALIPER_RED', 'WHEEL_20_TITANIUM', 'INT_OBSIDIAN_LEATHER'];
    const r1 = applyOptionSelection(codes, WHEEL_21_AURUM, GROUPS, RULES, new Set());
    expect(r1.changed).toBe(true);
    codes = r1.nextCodes;

    const r2 = applyOptionSelection(codes, CALIPER_YELLOW, GROUPS, RULES, new Set());
    expect(r2.changed).toBe(true);
    codes = r2.nextCodes;

    expect(codes).toContain('WHEEL_21_FORGED_AURUM');
    expect(codes).toContain('CALIPER_YELLOW_PCCB');
    expect(codes).not.toContain('WHEEL_20_TITANIUM');
    expect(codes).not.toContain('CALIPER_RED');

    // Re-clicking active exclusive option is a noop
    const r3 = applyOptionSelection(codes, CALIPER_YELLOW, GROUPS, RULES, new Set());
    expect(r3.changed).toBe(false);
    expect(r3.action).toBe('noop');
  });

  it('extracts only user-owned codes from share links and cascades package deselect cleanly', () => {
    const shareOwned = extractUserOwnedOptionCodes([
      { code: 'PKG_CARBON_SPORT', isIncludedFree: false },
      { code: 'EXT_REAR_WING_CARBON', isIncludedFree: true },
      { code: 'INT_TRIM_CARBON', isIncludedFree: true },
      { code: 'WHEEL_21_FORGED_AURUM', isIncludedFree: false },
    ]);
    expect(shareOwned).toEqual(['PKG_CARBON_SPORT', 'WHEEL_21_FORGED_AURUM']);

    // Even if bundled children were somehow present in legacy state, deselecting package strips them
    const legacyWithBundled = ['PKG_CARBON_SPORT', 'EXT_REAR_WING_CARBON', 'INT_TRIM_CARBON', 'WHEEL_21_FORGED_AURUM'];
    const deselected = applyOptionSelection(legacyWithBundled, PKG_CARBON, GROUPS, RULES, new Set(['EXT_REAR_WING_CARBON', 'INT_TRIM_CARBON']));
    expect(deselected.action).toBe('deselected');
    expect(deselected.nextCodes).toEqual(['WHEEL_21_FORGED_AURUM']);
  });

  it('reconciles variant switches by preserving valid options, removing unavailable ones, and filling defaults', () => {
    const restrictedGroups = GROUPS.map((g) =>
      g.code === 'EXTERIOR' ? { ...g, options: g.options.filter((o) => o.code !== 'PAINT_COBALT_MET') } : g,
    );
    const reconciled = reconcileSelectionWithCatalog(['PAINT_COBALT_MET', 'WHEEL_21_FORGED_AURUM'], restrictedGroups);
    expect(reconciled).toContain('WHEEL_21_FORGED_AURUM');
    expect(reconciled).not.toContain('PAINT_COBALT_MET');
    expect(reconciled).toContain('PAINT_RACING_RED_MET');
    expect(reconciled).toContain('CALIPER_RED');
    expect(reconciled).toContain('INT_OBSIDIAN_LEATHER');
  });

  it('reports honest 3D capability badges distinguishing rim paint vs rim geometry and asset limits', () => {
    const bmwCaps: Car3DRuntimeCapabilities = {
      supportsDoors: true,
      matchedRoles: ['BODY_PAINT', 'BRAKE_CALIPER', 'WHEEL_RIM', 'HEADLIGHT'],
      matchedMeshOptionCodes: ['EXT_REAR_WING_CARBON'],
      matchedSwapOptionCodes: [],
    };
    const porscheCaps: Car3DRuntimeCapabilities = {
      supportsDoors: true,
      matchedRoles: ['BODY_PAINT', 'BRAKE_CALIPER', 'WHEEL_RIM', 'SEAT_LEATHER', 'HEADLIGHT', 'TAILLIGHT'],
      matchedMeshOptionCodes: [],
      matchedSwapOptionCodes: [],
    };
    const mats: Asset3DMaterialMapping[] = [];
    const meshes: Asset3DMeshMapping[] = [];

    expect(describeOption3DImpact({ option: WHEEL_21_AURUM, capabilities: bmwCaps, materialMappings: mats, meshMappings: meshes, rules: RULES, hasReal3DAsset: true }).kind).toBe('live-rim-color');
    expect(describeOption3DImpact({ option: WHEEL_21_AURUM, capabilities: bmwCaps, materialMappings: mats, meshMappings: meshes, rules: RULES, hasReal3DAsset: true }).badge).toContain('giữ kiểu nan gốc');

    expect(describeOption3DImpact({ option: SPOILER, capabilities: bmwCaps, materialMappings: mats, meshMappings: meshes, rules: RULES, hasReal3DAsset: true }).kind).toBe('live-mesh');

    const porscheSpoiler = describeOption3DImpact({ option: SPOILER, capabilities: porscheCaps, materialMappings: mats, meshMappings: meshes, rules: RULES, hasReal3DAsset: true });
    expect(porscheSpoiler.kind).toBe('asset-limited');
    expect(porscheSpoiler.cleanDescription).not.toContain('hiển thị trực tiếp 3D');

    const bmwSeat = describeOption3DImpact({ option: SEAT_BORDEAUX, capabilities: bmwCaps, materialMappings: mats, meshMappings: meshes, rules: RULES, hasReal3DAsset: true });
    expect(bmwSeat.kind).toBe('asset-limited');

    const porscheSeat = describeOption3DImpact({ option: SEAT_BORDEAUX, capabilities: porscheCaps, materialMappings: mats, meshMappings: meshes, rules: RULES, hasReal3DAsset: true });
    expect(porscheSeat.kind).toBe('live-material');

    const pccbImpact = describeOption3DImpact({ option: PERF_PCCB, capabilities: porscheCaps, materialMappings: mats, meshMappings: meshes, rules: RULES, hasReal3DAsset: true });
    expect(pccbImpact.kind).toBe('rule-linked');

    const trimImpact = describeOption3DImpact({ option: TRIM_CARBON, capabilities: porscheCaps, materialMappings: mats, meshMappings: meshes, rules: RULES, hasReal3DAsset: true });
    expect(trimImpact.kind).toBe('business-only');

    // Image-only cars (!hasReal3DAsset) must strictly gate visual paint/caliper/wheel/seat/spoiler options
    const fallbackMats: Asset3DMaterialMapping[] = [
      { semanticRole: 'BodyPaint', targetMaterialPattern: 'Mat_BodyPaint', useRegex: false, defaultHexColor: '#D71920' },
      { semanticRole: 'BrakeCaliper', targetMaterialPattern: 'Mat_BrakeCaliper', useRegex: false, defaultHexColor: '#D71920' },
      { semanticRole: 'WheelRim', targetMaterialPattern: 'Mat_RimMetal', useRegex: false, defaultHexColor: '#C2C6CD' },
      { semanticRole: 'SeatLeather', targetMaterialPattern: 'Mat_InteriorLeather', useRegex: false, defaultHexColor: '#232428' },
    ];
    const fallbackMeshes: Asset3DMeshMapping[] = [
      { optionCode: 'EXT_REAR_WING_CARBON', targetMeshPattern: 'Rear_Wing', actionType: 'ToggleVisibility', defaultVisible: false },
    ];
    for (const opt of [PAINT_RED, CALIPER_RED, WHEEL_20, SEAT_BORDEAUX, SPOILER]) {
      const gated = describeOption3DImpact({
        option: opt,
        capabilities: null,
        materialMappings: fallbackMats,
        meshMappings: fallbackMeshes,
        rules: RULES,
        hasReal3DAsset: false,
      });
      expect(gated.kind).toBe('asset-limited');
      expect(gated.badge).toContain('Chưa có mô hình 3D');
    }
  });
});
