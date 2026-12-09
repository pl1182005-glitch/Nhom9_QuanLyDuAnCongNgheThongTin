import { describe, expect, it } from 'vitest';
import {
  evaluateOptionCompatibility,
  type OptionDefinition,
  type OptionRuleDefinition,
} from './option-compatibility.engine';

const FULL_CATALOG: OptionDefinition[] = [
  { id: 'p1', code: 'PAINT_RACING_RED_MET', groupCode: 'EXTERIOR', groupSelectionMode: 'Multiple', subCategory: 'Paint', name: 'Đỏ Đua', effectivePriceDelta: 0, isDefault: true },
  { id: 'p2', code: 'PAINT_COBALT_MET', groupCode: 'EXTERIOR', groupSelectionMode: 'Multiple', subCategory: 'Paint', name: 'Xanh Cobalt', effectivePriceDelta: 92_000_000, isDefault: false },
  { id: 'c1', code: 'CALIPER_RED', groupCode: 'EXTERIOR', groupSelectionMode: 'Multiple', subCategory: 'BrakeCaliper', name: 'Kẹp phanh Đỏ', effectivePriceDelta: 0, isDefault: true },
  { id: 'c2', code: 'CALIPER_YELLOW_PCCB', groupCode: 'EXTERIOR', groupSelectionMode: 'Multiple', subCategory: 'BrakeCaliper', name: 'Kẹp phanh Vàng PCCB', effectivePriceDelta: 45_000_000, isDefault: false },
  { id: 's1', code: 'EXT_REAR_WING_CARBON', groupCode: 'EXTERIOR', groupSelectionMode: 'Multiple', subCategory: 'Spoiler', name: 'Cánh gió sau Carbon GT', effectivePriceDelta: 135_000_000, isDefault: false },
  { id: 'w1', code: 'WHEEL_20_TITANIUM', groupCode: 'WHEELS', groupSelectionMode: 'Single', subCategory: 'RimDesign', name: 'Mâm 20 Titanium', effectivePriceDelta: 0, isDefault: true },
  { id: 'w2', code: 'WHEEL_21_SATIN_BLACK', groupCode: 'WHEELS', groupSelectionMode: 'Single', subCategory: 'RimDesign', name: 'Mâm 21 Đen Satin', effectivePriceDelta: 95_000_000, isDefault: false },
  { id: 'w3', code: 'WHEEL_21_FORGED_AURUM', groupCode: 'WHEELS', groupSelectionMode: 'Single', subCategory: 'RimDesign', name: 'Mâm 21 Vàng Aurum', effectivePriceDelta: 148_000_000, isDefault: false },
  { id: 'i1', code: 'INT_OBSIDIAN_LEATHER', groupCode: 'INTERIOR', groupSelectionMode: 'Multiple', subCategory: 'SeatColor', name: 'Da Đen', effectivePriceDelta: 0, isDefault: true },
  { id: 'i2', code: 'INT_BORDEAUX_LEATHER', groupCode: 'INTERIOR', groupSelectionMode: 'Multiple', subCategory: 'SeatColor', name: 'Da Bordeaux', effectivePriceDelta: 88_000_000, isDefault: false },
  { id: 't1', code: 'INT_TRIM_CARBON', groupCode: 'INTERIOR', groupSelectionMode: 'Multiple', subCategory: 'Trim', name: 'Ốp Carbon', effectivePriceDelta: 72_000_000, isDefault: false },
  { id: 'b1', code: 'PERF_CERAMIC_BRAKES', groupCode: 'PERFORMANCE', groupSelectionMode: 'Multiple', subCategory: 'Brakes', name: 'Phanh gốm PCCB', effectivePriceDelta: 420_000_000, isDefault: false },
  { id: 'k1', code: 'PKG_CARBON_SPORT', groupCode: 'PACKAGES', groupSelectionMode: 'Multiple', subCategory: 'Package', name: 'Gói Carbon Sport', effectivePriceDelta: 180_000_000, isDefault: false },
];

const RULES: OptionRuleDefinition[] = [
  { sourceOptionId: 'k1', sourceCode: 'PKG_CARBON_SPORT', targetOptionId: 'w1', targetCode: 'WHEEL_20_TITANIUM', ruleType: 'Conflicts', message: 'Xung đột mâm 20 inch.' },
  { sourceOptionId: 'k1', sourceCode: 'PKG_CARBON_SPORT', targetOptionId: 't1', targetCode: 'INT_TRIM_CARBON', ruleType: 'Includes', message: 'Bao gồm ốp Carbon.' },
  { sourceOptionId: 'k1', sourceCode: 'PKG_CARBON_SPORT', targetOptionId: 's1', targetCode: 'EXT_REAR_WING_CARBON', ruleType: 'Includes', message: 'Bao gồm cánh gió Carbon.' },
  { sourceOptionId: 'b1', sourceCode: 'PERF_CERAMIC_BRAKES', targetOptionId: 'c2', targetCode: 'CALIPER_YELLOW_PCCB', ruleType: 'Requires', message: 'Yêu cầu kẹp phanh vàng PCCB.' },
];

describe('OptionCompatibilityEngine — configurator option synchronization', () => {
  it('prices consecutive wheel + caliper switches independently without conflict', () => {
    const res = evaluateOptionCompatibility(
      5_690_000_000,
      280_000_000,
      ['PAINT_COBALT_MET', 'WHEEL_21_FORGED_AURUM', 'CALIPER_YELLOW_PCCB', 'INT_BORDEAUX_LEATHER'],
      FULL_CATALOG,
      RULES,
      false,
    );
    expect(res.isValid).toBe(true);
    expect(res.optionsTotal).toBe(92_000_000 + 148_000_000 + 45_000_000 + 88_000_000);
    expect(res.grandTotal).toBe(5_690_000_000 + 373_000_000);
  });

  it('detects PKG_CARBON_SPORT + WHEEL_20_TITANIUM conflict then auto-resolves with 27M savings', () => {
    const conflictRes = evaluateOptionCompatibility(
      43_990_000_000,
      2_200_000_000,
      ['WHEEL_20_TITANIUM', 'PKG_CARBON_SPORT'],
      FULL_CATALOG,
      RULES,
      false,
    );
    expect(conflictRes.isValid).toBe(false);
    expect(conflictRes.conflicts.some((c) => c.ruleType === 'Conflicts')).toBe(true);

    const resolvedRes = evaluateOptionCompatibility(
      43_990_000_000,
      2_200_000_000,
      ['WHEEL_20_TITANIUM', 'PKG_CARBON_SPORT'],
      FULL_CATALOG,
      RULES,
      true,
    );
    expect(resolvedRes.isValid).toBe(true);
    expect(resolvedRes.resolvedOptionCodes).toContain('WHEEL_21_SATIN_BLACK');
    expect(resolvedRes.resolvedOptionCodes).toContain('EXT_REAR_WING_CARBON');
    expect(resolvedRes.resolvedOptionCodes).toContain('INT_TRIM_CARBON');
    expect(resolvedRes.packageSavings).toBe(27_000_000);
    expect(resolvedRes.optionsTotal).toBe(180_000_000 + 95_000_000);
    expect(resolvedRes.items.find((i) => i.code === 'EXT_REAR_WING_CARBON')?.isIncludedFree).toBe(true);
  });

  it('requires CALIPER_YELLOW_PCCB for PERF_CERAMIC_BRAKES and auto-switches when autoResolve=true', () => {
    const bad = evaluateOptionCompatibility(9_450_000_000, 470_000_000, ['CALIPER_RED', 'PERF_CERAMIC_BRAKES'], FULL_CATALOG, RULES, false);
    expect(bad.isValid).toBe(false);
    expect(bad.conflicts[0]?.ruleType).toBe('Requires');

    const fixed = evaluateOptionCompatibility(9_450_000_000, 470_000_000, ['CALIPER_RED', 'PERF_CERAMIC_BRAKES'], FULL_CATALOG, RULES, true);
    expect(fixed.isValid).toBe(true);
    expect(fixed.resolvedOptionCodes).toContain('CALIPER_YELLOW_PCCB');
    expect(fixed.resolvedOptionCodes).not.toContain('CALIPER_RED');
    expect(fixed.optionsTotal).toBe(465_000_000);
  });

  it('drops packageSavings to 0 and cleanly removes included items when package is absent', () => {
    const res = evaluateOptionCompatibility(
      43_990_000_000,
      2_200_000_000,
      ['WHEEL_21_SATIN_BLACK', 'INT_BORDEAUX_LEATHER'],
      FULL_CATALOG,
      RULES,
      false,
    );
    expect(res.isValid).toBe(true);
    expect(res.packageSavings).toBe(0);
    expect(res.optionsTotal).toBe(95_000_000 + 88_000_000);
    expect(res.resolvedOptionCodes).not.toContain('EXT_REAR_WING_CARBON');
    expect(res.resolvedOptionCodes).not.toContain('INT_TRIM_CARBON');
  });

  it('rejects unknown or variant-unavailable option codes with UnknownOption conflict', () => {
    const res = evaluateOptionCompatibility(5_690_000_000, 280_000_000, ['NON_EXISTENT_OPT'], FULL_CATALOG, RULES, false);
    expect(res.isValid).toBe(false);
    expect(res.conflicts.some((c) => c.ruleType === 'UnknownOption')).toBe(true);
  });
});
