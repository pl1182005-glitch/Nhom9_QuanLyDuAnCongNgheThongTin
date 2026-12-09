import type {
  CarDetailResponse,
  CarGalleryItem,
  CarVariantDetail,
} from '../../../services/apiClient';

export type ShowroomHotspotCategory = 'wheels' | 'headlights' | 'cockpit' | 'rear';

export interface ShowroomHotspotSpecItem {
  label: string;
  value: string;
}

export interface HotspotCoordinatePreset {
  category: ShowroomHotspotCategory;
  label: string;
  shortLabel: string;
  anchor: readonly [number, number, number];
  cameraPosition: readonly [number, number, number];
  cameraTarget: readonly [number, number, number];
  cameraFov: number;
}

export interface ResolvedShowroomHotspot {
  id: string;
  category: ShowroomHotspotCategory;
  label: string;
  shortLabel: string;
  anchor: [number, number, number];
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  cameraFov: number;
  title: string;
  description: string;
  imageUrl?: string;
  imageAlt?: string;
  specs: ShowroomHotspotSpecItem[];
}

const VERIFIED_ASSET_HOTSPOTS: Record<string, readonly HotspotCoordinatePreset[]> = {
  'porsche-911-turbo-s.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.91, 0.36, 1.24],
      cameraPosition: [2.45, 0.62, 2.02],
      cameraTarget: [0.85, 0.36, 1.24],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.64, 0.62, 1.84],
      cameraPosition: [1.65, 0.92, 3.35],
      cameraTarget: [0.42, 0.56, 1.78],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.53, 0.98, -0.18],
      cameraPosition: [1.95, 1.48, 0.72],
      cameraTarget: [0.12, 0.84, -0.15],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.16, 0.68, -2.14],
      cameraPosition: [1.55, 1.08, -3.65],
      cameraTarget: [0, 0.62, -1.95],
      cameraFov: 33,
    },
  ],
  'bmw-m4-competition.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.88, 0.37, 1.44],
      cameraPosition: [2.42, 0.64, 2.22],
      cameraTarget: [0.82, 0.37, 1.44],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.62, 0.6, 1.98],
      cameraPosition: [1.65, 0.92, 3.5],
      cameraTarget: [0.42, 0.56, 1.92],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.55, 1.0, -0.18],
      cameraPosition: [1.95, 1.52, 0.72],
      cameraTarget: [0.12, 0.88, -0.15],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.19, 0.88, -2.1],
      cameraPosition: [1.55, 1.15, -3.65],
      cameraTarget: [0, 0.72, -1.92],
      cameraFov: 33,
    },
  ],
  'lamborghini-revuelto.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.9, 0.32, 1.16],
      cameraPosition: [2.42, 0.58, 1.95],
      cameraTarget: [0.84, 0.32, 1.16],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.62, 0.48, 1.92],
      cameraPosition: [1.68, 0.82, 3.45],
      cameraTarget: [0.42, 0.48, 1.85],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.58, 0.84, -0.08],
      cameraPosition: [1.98, 1.38, 0.82],
      cameraTarget: [0.12, 0.72, -0.08],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.19, 0.8, -2.12],
      cameraPosition: [1.62, 1.12, -3.65],
      cameraTarget: [0, 0.68, -1.92],
      cameraFov: 33,
    },
  ],
  'lamborghini-temerario.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.91, 0.33, 1.13],
      cameraPosition: [2.42, 0.58, 1.92],
      cameraTarget: [0.84, 0.33, 1.13],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.69, 0.54, 1.89],
      cameraPosition: [1.68, 0.86, 3.45],
      cameraTarget: [0.42, 0.5, 1.82],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.53, 0.92, 0.09],
      cameraPosition: [1.96, 1.44, 0.92],
      cameraTarget: [0.12, 0.78, 0.08],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.17, 0.69, -2.14],
      cameraPosition: [1.58, 1.1, -3.65],
      cameraTarget: [0, 0.64, -1.94],
      cameraFov: 33,
    },
  ],
  'audi-rs-etron-gt.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.89, 0.35, 1.31],
      cameraPosition: [2.42, 0.62, 2.08],
      cameraTarget: [0.82, 0.35, 1.31],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.64, 0.58, 2.02],
      cameraPosition: [1.65, 0.9, 3.52],
      cameraTarget: [0.42, 0.54, 1.94],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.55, 0.96, -0.18],
      cameraPosition: [1.95, 1.48, 0.7],
      cameraTarget: [0.12, 0.84, -0.16],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Truyền động & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.18, 0.77, -2.15],
      cameraPosition: [1.55, 1.08, -3.68],
      cameraTarget: [0, 0.68, -1.95],
      cameraFov: 33,
    },
  ],
  'mercedes-maybach-s680.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.78, 0.36, 1.52],
      cameraPosition: [2.32, 0.62, 2.28],
      cameraTarget: [0.74, 0.36, 1.52],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.58, 0.6, 2.04],
      cameraPosition: [1.62, 0.92, 3.55],
      cameraTarget: [0.38, 0.56, 1.96],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.49, 0.98, -0.2],
      cameraPosition: [1.92, 1.5, 0.68],
      cameraTarget: [0.1, 0.86, -0.18],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.2, 0.78, -2.14],
      cameraPosition: [1.52, 1.1, -3.66],
      cameraTarget: [0, 0.7, -1.95],
      cameraFov: 33,
    },
  ],
  'ferrari-296-gtb.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.96, 0.34, 1.12],
      cameraPosition: [2.48, 0.6, 1.92],
      cameraTarget: [0.88, 0.34, 1.12],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.71, 0.54, 1.94],
      cameraPosition: [1.72, 0.86, 3.44],
      cameraTarget: [0.46, 0.52, 1.88],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.64, 0.92, 0.04],
      cameraPosition: [2.04, 1.44, 0.94],
      cameraTarget: [0.14, 0.78, 0.02],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.25, 0.85, -2.12],
      cameraPosition: [1.62, 1.14, -3.65],
      cameraTarget: [0, 0.72, -1.92],
      cameraFov: 33,
    },
  ],
  'ferrari-12cilindri-spider.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.95, 0.34, 1.34],
      cameraPosition: [2.48, 0.6, 2.12],
      cameraTarget: [0.88, 0.34, 1.34],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.64, 0.52, 2.06],
      cameraPosition: [1.68, 0.86, 3.56],
      cameraTarget: [0.42, 0.5, 1.98],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.58, 0.92, -0.16],
      cameraPosition: [1.98, 1.44, 0.72],
      cameraTarget: [0.12, 0.78, -0.14],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.29, 0.88, -2.12],
      cameraPosition: [1.62, 1.16, -3.64],
      cameraTarget: [0, 0.74, -1.92],
      cameraFov: 33,
    },
  ],
  'ferrari-purosangue.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.92, 0.4, 1.37],
      cameraPosition: [2.48, 0.68, 2.16],
      cameraTarget: [0.86, 0.4, 1.37],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.62, 0.68, 2.02],
      cameraPosition: [1.68, 0.98, 3.55],
      cameraTarget: [0.42, 0.64, 1.95],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.55, 1.08, -0.03],
      cameraPosition: [2.04, 1.62, 0.88],
      cameraTarget: [0.12, 0.94, -0.02],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.24, 0.96, -2.15],
      cameraPosition: [1.62, 1.24, -3.68],
      cameraTarget: [0, 0.82, -1.96],
      cameraFov: 33,
    },
  ],
  'toyota-camry-hev.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.95, 0.32, 1.33],
      cameraPosition: [2.52, 0.62, 2.08],
      cameraTarget: [0.81, 0.31, 1.33],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.68, 0.68, 1.98],
      cameraPosition: [1.76, 0.96, 3.55],
      cameraTarget: [0.42, 0.66, 1.86],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.58, 1.06, 0.22],
      cameraPosition: [2.12, 1.58, 1.08],
      cameraTarget: [0.05, 0.86, 0.12],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.32, 0.86, -2.12],
      cameraPosition: [1.72, 1.24, -3.72],
      cameraTarget: [0, 0.78, -1.92],
      cameraFov: 33,
    },
  ],
  'toyota-gr-supra.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.94, 0.34, 1.26],
      cameraPosition: [2.48, 0.62, 2.02],
      cameraTarget: [0.81, 0.34, 1.26],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.68, 0.59, 1.98],
      cameraPosition: [1.74, 0.9, 3.52],
      cameraTarget: [0.42, 0.58, 1.88],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.54, 1.02, 0.05],
      cameraPosition: [2.02, 1.54, 0.96],
      cameraTarget: [0.06, 0.84, 0.08],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.28, 0.84, -2.08],
      cameraPosition: [1.68, 1.18, -3.65],
      cameraTarget: [0, 0.74, -1.96],
      cameraFov: 33,
    },
  ],
  'lamborghini-urus-se.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.92, 0.36, 1.32],
      cameraPosition: [2.46, 0.66, 2.08],
      cameraTarget: [0.74, 0.35, 1.32],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.64, 0.78, 1.96],
      cameraPosition: [1.72, 1.08, 3.55],
      cameraTarget: [0.42, 0.74, 1.86],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.56, 1.16, 0.12],
      cameraPosition: [2.06, 1.66, 1.02],
      cameraTarget: [0.06, 0.96, 0.14],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.28, 0.98, -2.1],
      cameraPosition: [1.68, 1.3, -3.72],
      cameraTarget: [0, 0.88, -1.94],
      cameraFov: 33,
    },
  ],
  'toyota-land-cruiser-300.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.95, 0.38, 1.41],
      cameraPosition: [2.56, 0.7, 2.18],
      cameraTarget: [0.76, 0.38, 1.41],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.68, 0.9, 2.02],
      cameraPosition: [1.8, 1.22, 3.68],
      cameraTarget: [0.44, 0.84, 1.94],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.58, 1.32, 0.34],
      cameraPosition: [2.18, 1.88, 1.26],
      cameraTarget: [0.06, 1.12, 0.28],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.3, 1.14, -2.08],
      cameraPosition: [1.78, 1.46, -3.78],
      cameraTarget: [0, 1.04, -1.92],
      cameraFov: 33,
    },
  ],
  'porsche-taycan.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.91, 0.34, 1.34],
      cameraPosition: [2.42, 0.58, 2.08],
      cameraTarget: [0.77, 0.33, 1.34],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.64, 0.61, 1.88],
      cameraPosition: [1.66, 0.9, 3.4],
      cameraTarget: [0.42, 0.56, 1.8],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.52, 0.94, 0.14],
      cameraPosition: [1.96, 1.44, 0.96],
      cameraTarget: [0.06, 0.78, 0.22],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.22, 0.78, -2.12],
      cameraPosition: [1.58, 1.08, -3.62],
      cameraTarget: [0, 0.66, -1.94],
      cameraFov: 33,
    },
  ],
  'audi-rs7.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.88, 0.34, 1.36],
      cameraPosition: [2.4, 0.58, 2.08],
      cameraTarget: [0.74, 0.34, 1.35],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.64, 0.64, 1.94],
      cameraPosition: [1.66, 0.92, 3.45],
      cameraTarget: [0.42, 0.6, 1.86],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.52, 0.98, 0.16],
      cameraPosition: [1.96, 1.48, 0.98],
      cameraTarget: [0.06, 0.8, 0.22],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.22, 0.78, -2.14],
      cameraPosition: [1.58, 1.12, -3.65],
      cameraTarget: [0, 0.68, -1.96],
      cameraFov: 33,
    },
  ],
  'audi-r8.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.94, 0.34, 1.21],
      cameraPosition: [2.88, 0.62, 1.98],
      cameraTarget: [0.82, 0.33, 1.14],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Cụm đèn',
      shortLabel: 'Cụm đèn',
      anchor: [0.68, 0.56, 1.88],
      cameraPosition: [1.72, 0.88, 3.45],
      cameraTarget: [0.42, 0.54, 1.78],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.54, 0.94, 0.14],
      cameraPosition: [1.98, 1.44, 0.96],
      cameraTarget: [0.06, 0.76, 0.18],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Động cơ & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.26, 0.84, -2.1],
      cameraPosition: [1.62, 1.16, -3.68],
      cameraTarget: [0, 0.7, -1.92],
      cameraFov: 33,
    },
  ],
  'bmw-m2.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh',
      shortLabel: 'Mâm xe',
      anchor: [0.95, 0.34, 1.45],
      cameraPosition: [2.92, 0.64, 2.18],
      cameraTarget: [0.79, 0.34, 1.38],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Đầu xe & đèn LED',
      shortLabel: 'Đầu xe',
      anchor: [0.68, 0.68, 2.02],
      cameraPosition: [1.74, 0.94, 3.68],
      cameraTarget: [0.36, 0.6, 1.88],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái',
      shortLabel: 'Khoang lái',
      anchor: [0.56, 1.02, 0.1],
      cameraPosition: [2.05, 1.44, 0.88],
      cameraTarget: [0.02, 0.78, 0.16],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Đuôi xe & ống xả M',
      shortLabel: 'Đuôi xe',
      anchor: [0.24, 0.72, -2.18],
      cameraPosition: [1.65, 1.18, -3.72],
      cameraTarget: [0, 0.64, -1.95],
      cameraFov: 33,
    },
  ],
  'bmw-m5-g90.usdz': [
    {
      category: 'wheels',
      label: 'Mâm & phanh M Carbon',
      shortLabel: 'Mâm xe',
      anchor: [0.9, 0.34, 1.46],
      cameraPosition: [2.92, 0.62, 2.2],
      cameraTarget: [0.75, 0.33, 1.39],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Đầu xe & Iconic Glow',
      shortLabel: 'Đầu xe',
      anchor: [0.64, 0.66, 2.08],
      cameraPosition: [1.76, 0.96, 3.75],
      cameraTarget: [0.34, 0.6, 1.92],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái M HYBRID',
      shortLabel: 'Khoang lái',
      anchor: [0.56, 1.04, 0.14],
      cameraPosition: [2.1, 1.46, 0.92],
      cameraTarget: [0.02, 0.8, 0.18],
      cameraFov: 34,
    },
    {
      category: 'rear',
      label: 'Đuôi xe M5 & 4 ống xả',
      shortLabel: 'Đuôi xe',
      anchor: [0.24, 0.74, -2.18],
      cameraPosition: [1.68, 1.2, -3.76],
      cameraTarget: [0, 0.66, -1.94],
      cameraFov: 33,
    },
  ],
  'mercedes-amg-g63.usdz': [
    {
      category: 'wheels',
      label: 'Mâm 22" & phanh AMG',
      shortLabel: 'Mâm xe',
      anchor: [0.93, 0.38, 1.43],
      cameraPosition: [2.72, 0.72, 2.22],
      cameraTarget: [0.79, 0.38, 1.43],
      cameraFov: 32,
    },
    {
      category: 'headlights',
      label: 'Lưới tản nhiệt & đèn LED',
      shortLabel: 'Đầu xe',
      anchor: [0.65, 0.9, 2.02],
      cameraPosition: [1.85, 1.24, 3.82],
      cameraTarget: [0.42, 0.86, 1.94],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái AMG & MBUX',
      shortLabel: 'Khoang lái',
      anchor: [0.68, 1.24, 0.32],
      cameraPosition: [2.22, 1.72, 1.05],
      cameraTarget: [0.1, 1.08, 0.3],
      cameraFov: 35,
    },
    {
      category: 'rear',
      label: 'Bánh dự phòng & đuôi xe',
      shortLabel: 'Đuôi xe',
      anchor: [0.16, 1.08, -2.26],
      cameraPosition: [1.75, 1.38, -3.95],
      cameraTarget: [0, 0.96, -2.02],
      cameraFov: 34,
    },
  ],
  'mercedes-amg-sl63.usdz': [
    {
      category: 'wheels',
      label: 'Mâm đa chấu & Lốp hiệu năng cao',
      shortLabel: 'Mâm xe',
      anchor: [0.92, 0.34, 1.32],
      cameraPosition: [2.65, 0.62, 2.08],
      cameraTarget: [0.76, 0.34, 1.32],
      cameraFov: 31,
    },
    {
      category: 'headlights',
      label: 'Lưới tản nhiệt Panamericana & Digital Light',
      shortLabel: 'Đầu xe',
      anchor: [0.64, 0.56, 2.02],
      cameraPosition: [1.82, 1.02, 3.68],
      cameraTarget: [0.32, 0.56, 1.88],
      cameraFov: 32,
    },
    {
      category: 'cockpit',
      label: 'Khoang lái Roadster & MBUX',
      shortLabel: 'Khoang lái',
      anchor: [0.58, 0.92, 0.14],
      cameraPosition: [1.72, 1.55, -0.45],
      cameraTarget: [0, 0.72, 0.12],
      cameraFov: 36,
    },
    {
      category: 'rear',
      label: 'Cánh gió chủ động & 4 ống xả AMG',
      shortLabel: 'Đuôi xe',
      anchor: [0.22, 0.68, -2.14],
      cameraPosition: [1.65, 1.15, -3.72],
      cameraTarget: [0, 0.62, -1.9],
      cameraFov: 33,
    },
  ],
};

export function extractAssetFilename(modelUrl: string | null | undefined): string {
  if (!modelUrl) return '';
  const withoutQuery = modelUrl.split(/[?#]/)[0] ?? '';
  const parts = withoutQuery.split('/').filter(Boolean);
  return (parts[parts.length - 1] ?? '').toLowerCase();
}

export function getVerifiedHotspotCoordinates(
  modelUrl: string | null | undefined,
): readonly HotspotCoordinatePreset[] {
  const filename = extractAssetFilename(modelUrl);
  return filename ? (VERIFIED_ASSET_HOTSPOTS[filename] ?? []) : [];
}

function isUsablePhoto(item: CarGalleryItem): boolean {
  const url = item.url?.trim() ?? '';
  return Boolean(url) && !url.toLowerCase().endsWith('.svg');
}

const CATEGORY_MATCHERS: Record<ShowroomHotspotCategory, RegExp> = {
  wheels: /wheel|mam|phanh|brake|side-profile|side\.webp/i,
  headlights: /headlight|matrix|front-studio|front\.webp|alpine-snow-front|grille|den/i,
  cockpit: /cockpit|interior|steering|console|seat|digital-cluster|khoang/i,
  rear: /rear|track-dusk|track-apex|track-top|duoi|exterior-angle-2/i,
};

function findCategoryPhoto(
  category: ShowroomHotspotCategory,
  gallery: readonly CarGalleryItem[],
): CarGalleryItem | undefined {
  const usable = gallery.filter(isUsablePhoto);
  if (usable.length === 0) return undefined;
  const matcher = CATEGORY_MATCHERS[category];

  if (category === 'cockpit') {
    const interiorFirst = usable.find(
      (img) => img.imageType.toLowerCase() === 'interior' || matcher.test(`${img.url} ${img.alt}`),
    );
    if (interiorFirst) return interiorFirst;
  }

  return usable.find((img) => matcher.test(`${img.url} ${img.alt}`));
}

function buildSpecsForCategory(
  category: ShowroomHotspotCategory,
  car: CarDetailResponse,
  variant: CarVariantDetail,
): ShowroomHotspotSpecItem[] {
  switch (category) {
    case 'wheels':
      return [
        { label: 'Dẫn động', value: variant.drivetrain },
        { label: 'Kiểu dáng', value: car.bodyTypeName },
        { label: 'Mã phiên bản', value: variant.trimCode },
      ].filter((item) => Boolean(item.value));
    case 'headlights':
      return [
        { label: 'Phiên bản', value: variant.name },
        { label: 'Đời xe', value: String(variant.modelYear) },
        { label: 'Phân khúc', value: car.segmentName },
      ].filter((item) => Boolean(item.value));
    case 'cockpit':
      return [
        { label: 'Cấu hình', value: `${variant.seats} chỗ · ${variant.doors} cửa` },
        { label: 'Hộp số', value: variant.transmission },
        { label: 'Nhiên liệu', value: variant.fuelTypeName },
      ].filter((item) => Boolean(item.value));
    case 'rear': {
      const specs: ShowroomHotspotSpecItem[] = [
        { label: 'Công suất', value: `${variant.horsepower} HP` },
        { label: 'Mô-men xoắn', value: `${variant.torqueNm} Nm` },
      ];
      if (variant.accelerationZeroToHundred !== null && variant.accelerationZeroToHundred > 0) {
        specs.push({ label: '0–100 km/h', value: `${variant.accelerationZeroToHundred} giây` });
      }
      if (variant.topSpeedKmh !== null && variant.topSpeedKmh > 0) {
        specs.push({ label: 'Vận tốc tối đa', value: `${variant.topSpeedKmh} km/h` });
      }
      return specs;
    }
  }
}

function buildFallbackDescription(
  category: ShowroomHotspotCategory,
  car: CarDetailResponse,
  variant: CarVariantDetail,
): string {
  const fullName = `${car.brandName} ${car.name}`;
  switch (category) {
    case 'wheels':
      return `Cụm mâm và hệ thống truyền động ${variant.drivetrain} trên ${fullName} (${variant.name}).`;
    case 'headlights':
      return `Thiết kế phần đầu và cụm chiếu sáng đặc trưng của ${fullName} đời ${variant.modelYear}.`;
    case 'cockpit':
      return `Khoang cabin ${variant.seats} chỗ với hộp số ${variant.transmission} trên ${fullName} (${variant.name}).`;
    case 'rear':
      return `Hệ truyền động ${variant.fuelTypeName} công suất ${variant.horsepower} HP, mô-men xoắn ${variant.torqueNm} Nm.`;
  }
}

export function resolveShowroomHotspots({
  modelUrl,
  car,
  variant,
  gallery = [],
}: {
  modelUrl: string | null | undefined;
  car?: CarDetailResponse | null;
  variant?: CarVariantDetail | null;
  gallery?: readonly CarGalleryItem[];
}): ResolvedShowroomHotspot[] {
  if (!car || !variant) return [];
  const verified = getVerifiedHotspotCoordinates(modelUrl);
  if (verified.length === 0) return [];

  return verified.map((preset) => {
    const matchedPhoto = findCategoryPhoto(preset.category, gallery);
    const specs = buildSpecsForCategory(preset.category, car, variant);
    const description =
      matchedPhoto?.alt?.trim() || buildFallbackDescription(preset.category, car, variant);

    return {
      id: preset.category,
      category: preset.category,
      label: preset.label,
      shortLabel: preset.shortLabel,
      anchor: [...preset.anchor] as [number, number, number],
      cameraPosition: [...preset.cameraPosition] as [number, number, number],
      cameraTarget: [...preset.cameraTarget] as [number, number, number],
      cameraFov: preset.cameraFov,
      title: `${preset.label} · ${car.name}`,
      description,
      imageUrl: matchedPhoto?.thumbnailUrl || matchedPhoto?.url,
      imageAlt: matchedPhoto?.alt,
      specs,
    };
  });
}
