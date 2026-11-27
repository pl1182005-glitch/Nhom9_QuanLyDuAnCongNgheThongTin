import type { MaterialMappingRule, MeshMappingRule, PaintFinishType } from '../engine/paintEngine';

export interface PaintSwatchOption {
  code: string;
  name: string;
  hexColor: string;
  finish: PaintFinishType;
  priceDeltaVnd: number;
}

export interface AccentSwatchOption {
  code: string;
  name: string;
  hexColor: string;
  priceDeltaVnd: number;
}

export interface CameraPresetConfig {
  code: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface Asset3DMetadata {
  assetId: string;
  version: number;
  isPlaceholder: boolean;
  licenseNote: string;
  glbUrl: string;
  fallbackImageUrl: string;
  fileSizeBytes: number;
  sha256Checksum: string;
  materialMappings: MaterialMappingRule[];
  meshMappings: MeshMappingRule[];
  cameraPresets: CameraPresetConfig[];
}

export const POC_PAINT_OPTIONS: PaintSwatchOption[] = [
  {
    code: 'PAINT_RACING_RED_MET',
    name: 'Đỏ Đua Ánh Kim (Racing Red)',
    hexColor: '#D71920',
    finish: 'Metallic',
    priceDeltaVnd: 0,
  },
  {
    code: 'PAINT_OBSIDIAN_GLOSS',
    name: 'Đen Obsidian Bóng',
    hexColor: '#111317',
    finish: 'Glossy',
    priceDeltaVnd: 0,
  },
  {
    code: 'PAINT_PLATINUM_PEARL',
    name: 'Trắng Platinum Ngọc Trai',
    hexColor: '#ECEEF1',
    finish: 'Pearl',
    priceDeltaVnd: 85_000_000,
  },
  {
    code: 'PAINT_TITANIUM_MET',
    name: 'Bạc Titanium Ánh Kim',
    hexColor: '#9EA5AE',
    finish: 'Metallic',
    priceDeltaVnd: 65_000_000,
  },
  {
    code: 'PAINT_STEALTH_MATTE',
    name: 'Xám Carbon Nhám (Satin Matte)',
    hexColor: '#2D3138',
    finish: 'Matte',
    priceDeltaVnd: 145_000_000,
  },
  {
    code: 'PAINT_COBALT_MET',
    name: 'Xanh Cobalt Thể Thao',
    hexColor: '#15428B',
    finish: 'Metallic',
    priceDeltaVnd: 92_000_000,
  },
  {
    code: 'PAINT_EMERALD_PEARL',
    name: 'Xanh Lục Bảo Hoàng Gia',
    hexColor: '#0E4D3A',
    finish: 'Pearl',
    priceDeltaVnd: 120_000_000,
  },
  {
    code: 'PAINT_CHAMPAGNE_MATTE',
    name: 'Vàng Đồng Satin Nhám',
    hexColor: '#9A8458',
    finish: 'Matte',
    priceDeltaVnd: 165_000_000,
  },
];

export const POC_CALIPER_OPTIONS: AccentSwatchOption[] = [
  { code: 'CALIPER_RED', name: 'Kẹp phanh Đỏ Thể Thao', hexColor: '#D71920', priceDeltaVnd: 0 },
  { code: 'CALIPER_YELLOW', name: 'Kẹp phanh Gốm Vàng PCCB', hexColor: '#E5B80B', priceDeltaVnd: 45_000_000 },
  { code: 'CALIPER_BLACK', name: 'Kẹp phanh Đen Bóng', hexColor: '#181A1F', priceDeltaVnd: 22_000_000 },
  { code: 'CALIPER_SILVER', name: 'Kẹp phanh Bạc Titanium', hexColor: '#BFC3C9', priceDeltaVnd: 18_000_000 },
];

export const POC_RIM_OPTIONS: AccentSwatchOption[] = [
  { code: 'RIM_TITANIUM', name: 'Mâm Bạc Titanium 20"', hexColor: '#C2C6CD', priceDeltaVnd: 0 },
  { code: 'RIM_SATIN_BLACK', name: 'Mâm Đen Satin 21"', hexColor: '#1E2025', priceDeltaVnd: 75_000_000 },
  { code: 'RIM_AURUM', name: 'Mâm Vàng Aurum 21"', hexColor: '#9E8555', priceDeltaVnd: 95_000_000 },
];

export const POC_INTERIOR_OPTIONS: AccentSwatchOption[] = [
  { code: 'INT_OBSIDIAN', name: 'Da Đen Obsidian', hexColor: '#232428', priceDeltaVnd: 0 },
  { code: 'INT_BORDEAUX', name: 'Da Đỏ Bordeaux', hexColor: '#691B22', priceDeltaVnd: 88_000_000 },
  { code: 'INT_COGNAC', name: 'Da Nâu Cognac Cổ Điển', hexColor: '#7A4A2A', priceDeltaVnd: 96_000_000 },
];

export function formatVnd(value: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value);
}
