import type { CarDetailResponse, CarVariantDetail } from '../services/apiClient';
import { CONTACT_PRICE_LABEL, formatVnd } from '../utils/formatters';

export const MISSING_SPEC_LABEL = 'Chưa có dữ liệu';

export interface ComparisonCarEntry {
  car: CarDetailResponse;
  variant?: CarVariantDetail;
}

export interface CompareSpecRow {
  id: string;
  label: string;
  unit?: string;
  scoreDirection?: 'higher' | 'lower';
  rawValue: (entry: ComparisonCarEntry) => number | string | null;
  formatValue: (entry: ComparisonCarEntry) => string;
}

function positiveNumberOrNull(val: number | null | undefined): number | null {
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : null;
}

function nonEmptyStringOrNull(val: string | null | undefined): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed ? trimmed : null;
}

export const COMPARE_SPEC_ROWS: readonly CompareSpecRow[] = [
  {
    id: 'basePrice',
    label: 'Giá cơ bản',
    unit: 'VNĐ',
    scoreDirection: 'lower',
    rawValue: ({ variant }) => positiveNumberOrNull(variant?.basePrice),
    formatValue: ({ variant }) => {
      const n = positiveNumberOrNull(variant?.basePrice);
      return n !== null ? formatVnd(n) : CONTACT_PRICE_LABEL;
    },
  },
  {
    id: 'variantName',
    label: 'Phiên bản đang xem',
    rawValue: ({ variant }) => nonEmptyStringOrNull(variant?.name),
    formatValue: ({ variant }) => nonEmptyStringOrNull(variant?.name) ?? MISSING_SPEC_LABEL,
  },
  {
    id: 'modelYear',
    label: 'Đời xe',
    rawValue: ({ car, variant }) => positiveNumberOrNull(variant?.modelYear ?? car.launchYear),
    formatValue: ({ car, variant }) => {
      const y = positiveNumberOrNull(variant?.modelYear ?? car.launchYear);
      return y !== null ? String(y) : MISSING_SPEC_LABEL;
    },
  },
  {
    id: 'bodySegment',
    label: 'Dáng xe & phân khúc',
    rawValue: ({ car }) =>
      nonEmptyStringOrNull([car.bodyTypeName, car.segmentName].filter(Boolean).join(' · ')),
    formatValue: ({ car }) =>
      nonEmptyStringOrNull([car.bodyTypeName, car.segmentName].filter(Boolean).join(' · ')) ??
      MISSING_SPEC_LABEL,
  },
  {
    id: 'fuelType',
    label: 'Nhiên liệu',
    rawValue: ({ variant }) => nonEmptyStringOrNull(variant?.fuelTypeName),
    formatValue: ({ variant }) =>
      nonEmptyStringOrNull(variant?.fuelTypeName) ?? MISSING_SPEC_LABEL,
  },
  {
    id: 'horsepower',
    label: 'Công suất',
    unit: 'HP',
    scoreDirection: 'higher',
    rawValue: ({ variant }) => positiveNumberOrNull(variant?.horsepower),
    formatValue: ({ variant }) => {
      const hp = positiveNumberOrNull(variant?.horsepower);
      return hp !== null ? `${hp} HP` : MISSING_SPEC_LABEL;
    },
  },
  {
    id: 'acceleration',
    label: 'Tăng tốc 0–100 km/h',
    unit: 'giây',
    scoreDirection: 'lower',
    rawValue: ({ variant }) => positiveNumberOrNull(variant?.accelerationZeroToHundred),
    formatValue: ({ variant }) => {
      const sec = positiveNumberOrNull(variant?.accelerationZeroToHundred);
      return sec !== null ? `${sec} giây` : MISSING_SPEC_LABEL;
    },
  },
  {
    id: 'torqueNm',
    label: 'Mô-men xoắn',
    unit: 'Nm',
    scoreDirection: 'higher',
    rawValue: ({ variant }) => positiveNumberOrNull(variant?.torqueNm),
    formatValue: ({ variant }) => {
      const nm = positiveNumberOrNull(variant?.torqueNm);
      return nm !== null ? `${nm} Nm` : MISSING_SPEC_LABEL;
    },
  },
  {
    id: 'topSpeedKmh',
    label: 'Tốc độ tối đa',
    unit: 'km/h',
    scoreDirection: 'higher',
    rawValue: ({ variant }) => positiveNumberOrNull(variant?.topSpeedKmh),
    formatValue: ({ variant }) => {
      const spd = positiveNumberOrNull(variant?.topSpeedKmh);
      return spd !== null ? `${spd} km/h` : MISSING_SPEC_LABEL;
    },
  },
  {
    id: 'drivetrain',
    label: 'Dẫn động',
    rawValue: ({ variant }) => nonEmptyStringOrNull(variant?.drivetrain),
    formatValue: ({ variant }) =>
      nonEmptyStringOrNull(variant?.drivetrain) ?? MISSING_SPEC_LABEL,
  },
  {
    id: 'transmission',
    label: 'Hộp số',
    rawValue: ({ variant }) => nonEmptyStringOrNull(variant?.transmission),
    formatValue: ({ variant }) =>
      nonEmptyStringOrNull(variant?.transmission) ?? MISSING_SPEC_LABEL,
  },
  {
    id: 'seatsDoors',
    label: 'Chỗ ngồi / cửa',
    rawValue: ({ variant }) => {
      const seats = positiveNumberOrNull(variant?.seats);
      const doors = positiveNumberOrNull(variant?.doors);
      return seats !== null && doors !== null ? `${seats} chỗ · ${doors} cửa` : null;
    },
    formatValue: ({ variant }) => {
      const seats = positiveNumberOrNull(variant?.seats);
      const doors = positiveNumberOrNull(variant?.doors);
      return seats !== null && doors !== null
        ? `${seats} chỗ · ${doors} cửa`
        : MISSING_SPEC_LABEL;
    },
  },
];

function serializeComparableValue(val: number | string | null): string {
  if (val === null) return '__MISSING__';
  if (typeof val === 'number') return `N:${val}`;
  return `S:${val.trim().toLowerCase()}`;
}

export function hasRowDifference(
  entries: readonly ComparisonCarEntry[],
  row: CompareSpecRow,
): boolean {
  if (entries.length < 2) return true;
  const unique = new Set(entries.map((entry) => serializeComparableValue(row.rawValue(entry))));
  return unique.size > 1;
}

export function filterCompareRows(
  entries: readonly ComparisonCarEntry[],
  onlyDifferences: boolean,
  rows: readonly CompareSpecRow[] = COMPARE_SPEC_ROWS,
): readonly CompareSpecRow[] {
  if (!onlyDifferences || entries.length < 2) return rows;
  return rows.filter((row) => hasRowDifference(entries, row));
}

export function getCompareRowCell(
  entry: ComparisonCarEntry,
  row: CompareSpecRow,
): { text: string; missing: boolean } {
  const raw = row.rawValue(entry);
  return {
    text: row.formatValue(entry),
    missing: raw === null,
  };
}

export function getRowWinnerSlugs(
  entries: readonly ComparisonCarEntry[],
  row: CompareSpecRow,
): Set<string> {
  const winners = new Set<string>();
  if (!row.scoreDirection || entries.length < 2) return winners;

  const numericValues = entries
    .map((entry) => ({
      slug: entry.car.slug,
      value: row.rawValue(entry),
    }))
    .filter(
      (item): item is { slug: string; value: number } =>
        typeof item.value === 'number' && Number.isFinite(item.value) && item.value > 0,
    );

  // Never crown a winner when < 2 cars have real data (missing != 0) or when all values tie
  if (numericValues.length < 2) return winners;

  const values = numericValues.map((item) => item.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  if (minVal === maxVal) return winners;

  const target = row.scoreDirection === 'lower' ? minVal : maxVal;
  for (const item of numericValues) {
    if (item.value === target) winners.add(item.slug);
  }
  return winners;
}
