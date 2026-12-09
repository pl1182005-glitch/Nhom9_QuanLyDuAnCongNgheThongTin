import { describe, expect, it } from 'vitest';
import type { CarDetailResponse, CarVariantDetail } from '../services/apiClient';
import {
  COMPARE_SPEC_ROWS,
  filterCompareRows,
  getCompareRowCell,
  getRowWinnerSlugs,
  hasRowDifference,
  MISSING_SPEC_LABEL,
  type ComparisonCarEntry,
} from './compareLogic';

function makeEntry(
  slug: string,
  overrides: Partial<CarVariantDetail> = {},
  carOverrides: Partial<CarDetailResponse> = {},
): ComparisonCarEntry {
  const variant: CarVariantDetail = {
    id: `${slug}-v1`,
    name: 'Standard',
    slug: `${slug}-std`,
    trimCode: 'STD-2026',
    modelYear: 2026,
    basePrice: 5_000_000_000,
    depositAmount: 250_000_000,
    fuelTypeName: 'Xăng',
    fuelBadge: 'Gasoline',
    seats: 4,
    doors: 2,
    horsepower: 500,
    torqueNm: 600,
    accelerationZeroToHundred: 3.5,
    topSpeedKmh: 300,
    drivetrain: 'AWD',
    transmission: '8 cấp',
    isDefaultVariant: true,
    has3DAsset: true,
    ...overrides,
  };
  const car: CarDetailResponse = {
    id: slug,
    name: slug,
    slug,
    tagline: null,
    description: null,
    brandName: 'AUTO360',
    brandSlug: 'auto360',
    segmentName: 'Sports',
    bodyTypeName: 'Coupe',
    launchYear: 2026,
    isIllustrativeData: false,
    variants: [variant],
    images: [],
    ...carOverrides,
  };
  return { car, variant };
}

describe('compareLogic', () => {
  it('marks null/zero acceleration and top speed explicitly as missing instead of 0', () => {
    const accelRow = COMPARE_SPEC_ROWS.find((r) => r.id === 'acceleration')!;
    const speedRow = COMPARE_SPEC_ROWS.find((r) => r.id === 'topSpeedKmh')!;

    const carA = makeEntry('car-a', { accelerationZeroToHundred: null, topSpeedKmh: 0 });
    const carB = makeEntry('car-b', { accelerationZeroToHundred: 3.4, topSpeedKmh: 310 });

    const cellA = getCompareRowCell(carA, accelRow);
    expect(cellA).toEqual({ text: MISSING_SPEC_LABEL, missing: true });
    expect(getCompareRowCell(carA, speedRow)).toEqual({ text: MISSING_SPEC_LABEL, missing: true });

    // Only carB has valid numeric data -> neither gets a "winner" against a missing opponent
    expect(getRowWinnerSlugs([carA, carB], accelRow).size).toBe(0);
    expect(getRowWinnerSlugs([carA, carB], speedRow).size).toBe(0);
  });

  it('picks winner strictly from non-missing cars when at least 2 have valid differing numbers', () => {
    const accelRow = COMPARE_SPEC_ROWS.find((r) => r.id === 'acceleration')!;
    const hpRow = COMPARE_SPEC_ROWS.find((r) => r.id === 'horsepower')!;

    const carA = makeEntry('car-a', { accelerationZeroToHundred: null, horsepower: 540 });
    const carB = makeEntry('car-b', { accelerationZeroToHundred: 3.4, horsepower: 610 });
    const carC = makeEntry('car-c', { accelerationZeroToHundred: 2.9, horsepower: 610 });

    // Accel (lower is better): carC beats carB, carA missing does not win
    expect([...getRowWinnerSlugs([carA, carB, carC], accelRow)]).toEqual(['car-c']);
    // Horsepower: carB & carC tie for highest -> both highlighted
    expect(getRowWinnerSlugs([carA, carB, carC], hpRow)).toEqual(new Set(['car-b', 'car-c']));
  });

  it('does not highlight winners when all valid values are identical', () => {
    const priceRow = COMPARE_SPEC_ROWS.find((r) => r.id === 'basePrice')!;
    const carA = makeEntry('car-a', { basePrice: 5_000_000_000 });
    const carB = makeEntry('car-b', { basePrice: 5_000_000_000 });
    expect(getRowWinnerSlugs([carA, carB], priceRow).size).toBe(0);
  });

  it('filters identical specs when onlyDifferences is true and yields empty when all specs match', () => {
    const carA = makeEntry('car-a');
    const carB = makeEntry('car-b');

    expect(filterCompareRows([carA, carB], false).length).toBe(COMPARE_SPEC_ROWS.length);
    expect(filterCompareRows([carA, carB], true)).toEqual([]);

    const carC = makeEntry('car-c', { horsepower: 650, accelerationZeroToHundred: null });
    const diffIds = filterCompareRows([carA, carC], true).map((r) => r.id);
    expect(diffIds).toContain('horsepower');
    expect(diffIds).toContain('acceleration');
    expect(diffIds).not.toContain('basePrice');
  });

  it('treats two missing values as equal and missing vs present as different', () => {
    const accelRow = COMPARE_SPEC_ROWS.find((r) => r.id === 'acceleration')!;
    const m1 = makeEntry('m1', { accelerationZeroToHundred: null });
    const m2 = makeEntry('m2', { accelerationZeroToHundred: null });
    const p1 = makeEntry('p1', { accelerationZeroToHundred: 3.2 });

    expect(hasRowDifference([m1, m2], accelRow)).toBe(false);
    expect(hasRowDifference([m1, p1], accelRow)).toBe(true);
  });

  it('shows contact label for unpriced cars and never awards lowest-price trophy', () => {
    const priceRow = COMPARE_SPEC_ROWS.find((r) => r.id === 'basePrice')!;
    const unpriced = makeEntry('audi-rs7', { basePrice: 0, depositAmount: 0 });
    const priced = makeEntry('audi-rs-etron-gt', { basePrice: 5_990_000_000 });

    expect(getCompareRowCell(unpriced, priceRow)).toEqual({
      text: 'Liên hệ',
      missing: true,
    });
    expect(getRowWinnerSlugs([unpriced, priced], priceRow).size).toBe(0);
    expect(hasRowDifference([unpriced, priced], priceRow)).toBe(true);
  });
});
