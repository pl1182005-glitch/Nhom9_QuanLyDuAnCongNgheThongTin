import { describe, expect, it } from 'vitest';
import type { CarDetailResponse, CarVariantDetail } from '../../../services/apiClient';
import {
  extractAssetFilename,
  getVerifiedHotspotCoordinates,
  resolveShowroomHotspots,
} from './showroomHotspots';

const sampleVariant: CarVariantDetail = {
  id: 'var-1',
  name: 'Carrera GTS',
  slug: 'carrera-gts',
  trimCode: 'POR-2026',
  modelYear: 2026,
  basePrice: 9_450_000_000,
  depositAmount: 470_000_000,
  fuelTypeName: 'Xăng hiệu năng cao',
  fuelBadge: 'Gasoline',
  seats: 4,
  doors: 2,
  horsepower: 541,
  torqueNm: 610,
  accelerationZeroToHundred: 3.0,
  topSpeedKmh: 312,
  drivetrain: 'RWD',
  transmission: 'PDK 8 cấp',
  isDefaultVariant: true,
  has3DAsset: true,
};

const sampleCar: CarDetailResponse = {
  id: 'car-1',
  name: '911 Carrera',
  slug: 'porsche-911-carrera',
  tagline: 'Iconic coupe',
  description: 'Desc',
  brandName: 'Porsche',
  brandSlug: 'porsche',
  segmentName: 'Sports',
  bodyTypeName: 'Coupe',
  launchYear: 2026,
  isIllustrativeData: false,
  variants: [sampleVariant],
  images: ['/storage/images/porsche/911-carrera/front-three-quarter.webp'],
  gallery: [
    {
      url: '/storage/images/poc-coupe-fallback.svg',
      thumbnailUrl: '/storage/images/poc-coupe-fallback.svg',
      alt: 'Fallback',
      imageType: 'Hero',
    },
    {
      url: '/storage/images/porsche/911-carrera/wheels.webp',
      thumbnailUrl: '/storage/images/porsche/911-carrera/thumbs/wheels.webp',
      alt: 'Porsche 911 Carrera – mâm và phanh',
      imageType: 'Exterior',
    },
    {
      url: '/storage/images/porsche/911-carrera/cockpit.webp',
      thumbnailUrl: '/storage/images/porsche/911-carrera/thumbs/cockpit.webp',
      alt: 'Porsche 911 Carrera – khoang lái',
      imageType: 'Interior',
    },
  ],
};

const ALL_VERIFIED_ASSETS = [
  'porsche-911-turbo-s.usdz',
  'bmw-m4-competition.usdz',
  'lamborghini-revuelto.usdz',
  'lamborghini-temerario.usdz',
  'lamborghini-urus-se.usdz',
  'audi-rs-etron-gt.usdz',
  'mercedes-maybach-s680.usdz',
  'ferrari-296-gtb.usdz',
  'ferrari-12cilindri-spider.usdz',
  'ferrari-purosangue.usdz',
  'toyota-camry-hev.usdz',
  'toyota-gr-supra.usdz',
  'toyota-land-cruiser-300.usdz',
  'porsche-taycan.usdz',
  'audi-rs7.usdz',
  'audi-r8.usdz',
  'bmw-m2.usdz',
  'bmw-m5-g90.usdz',
  'mercedes-amg-g63.usdz',
  'mercedes-amg-sl63.usdz',
];

describe('showroomHotspots', () => {
  it('extracts lowercase asset filenames ignoring query strings', () => {
    expect(extractAssetFilename('/storage/models/BMW-M4-Competition.usdz?v=2')).toBe(
      'bmw-m4-competition.usdz',
    );
    expect(extractAssetFilename('')).toBe('');
  });

  it('provides 4 verified finite hotspots for all 20 real USDZ models', () => {
    for (const file of ALL_VERIFIED_ASSETS) {
      const coords = getVerifiedHotspotCoordinates(`/storage/models/${file}`);
      expect(coords).toHaveLength(4);
      for (const spot of coords) {
        expect(spot.anchor.every((n) => Number.isFinite(n))).toBe(true);
        expect(spot.cameraPosition.every((n) => Number.isFinite(n))).toBe(true);
        expect(spot.cameraTarget.every((n) => Number.isFinite(n))).toBe(true);
        expect(spot.cameraFov).toBeGreaterThanOrEqual(25);
      }
    }
  });

  it('returns empty list for unverified or placeholder assets', () => {
    expect(getVerifiedHotspotCoordinates('/storage/models/poc-coupe.glb')).toEqual([]);
    expect(
      resolveShowroomHotspots({
        modelUrl: '/storage/models/future-hypercar.usdz',
        car: sampleCar,
        variant: sampleVariant,
        gallery: sampleCar.gallery,
      }),
    ).toEqual([]);
  });

  it('resolves real photos and variant specs while omitting missing nullable metrics and SVG placeholders', () => {
    const partialVariant: CarVariantDetail = {
      ...sampleVariant,
      accelerationZeroToHundred: null,
      topSpeedKmh: null,
    };
    const hotspots = resolveShowroomHotspots({
      modelUrl: '/storage/models/porsche-911-turbo-s.usdz',
      car: sampleCar,
      variant: partialVariant,
      gallery: sampleCar.gallery,
    });

    const wheels = hotspots.find((h) => h.id === 'wheels')!;
    const cockpit = hotspots.find((h) => h.id === 'cockpit')!;
    const rear = hotspots.find((h) => h.id === 'rear')!;
    const headlights = hotspots.find((h) => h.id === 'headlights')!;

    expect(wheels.imageUrl).toContain('wheels.webp');
    expect(wheels.description).toContain('mâm và phanh');
    expect(cockpit.imageUrl).toContain('cockpit.webp');
    expect(headlights.imageUrl).toBeUndefined();
    expect(rear.specs.some((s) => s.label === '0–100 km/h')).toBe(false);
    expect(rear.specs.some((s) => s.label === 'Vận tốc tối đa')).toBe(false);
    expect(rear.specs.find((s) => s.label === 'Công suất')?.value).toBe('541 HP');
  });
});
