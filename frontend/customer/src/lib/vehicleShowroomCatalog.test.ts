import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MAYBACH_TWO_TONE_LOWER_COLORS,
  MAYBACH_TWO_TONE_UPPER_COLORS,
  getAllVehicleShowroomSlugs,
  getCatalogColorSwatches,
  getVehicleDetailHighlights,
  getVehicleShowroomProfile,
  sortBackendPaintOptions,
} from './vehicleShowroomCatalog';

const EXPECTED_CATALOG_SLUGS = [
  'porsche-911-carrera',
  'porsche-taycan',
  'porsche-cayenne-coupe',
  'bmw-m4-competition',
  'bmw-m5-g90',
  'bmw-m2',
  'mercedes-amg-sl63',
  'mercedes-maybach-s680',
  'mercedes-amg-g63',
  'audi-rs-etron-gt',
  'audi-rs7',
  'audi-r8',
  'ferrari-296-gtb',
  'ferrari-12cilindri-spider',
  'ferrari-purosangue',
  'lamborghini-revuelto',
  'lamborghini-temerario',
  'lamborghini-urus-se',
  'toyota-camry-hev',
  'toyota-gr-supra',
  'toyota-land-cruiser-300',
  'vinfast-vf7',
  'vinfast-vf8',
  'vinfast-vf9',
] as const;

const STORAGE_ROOT = path.resolve(__dirname, '../../../../storage');

function resolveStorageDiskPath(url: string): string {
  const rel = url.replace(/^\/+storage\//i, '').replace(/^\//, '');
  return path.join(STORAGE_ROOT, rel);
}

describe('vehicleShowroomCatalog', () => {
  it('covers all 24 active AUTO360 models with valid highlight and swatch bounds', () => {
    const slugs = getAllVehicleShowroomSlugs();
    expect(slugs).toHaveLength(24);
    for (const expected of EXPECTED_CATALOG_SLUGS) {
      expect(slugs).toContain(expected);
      const profile = getVehicleShowroomProfile(expected);
      expect(profile).not.toBeNull();
      const swatches = getCatalogColorSwatches(expected);
      expect(swatches.length).toBeGreaterThanOrEqual(0);
      expect(swatches.length).toBeLessThanOrEqual(3);
      const highlights = getVehicleDetailHighlights(expected);
      expect(highlights.length).toBeGreaterThanOrEqual(1);
      expect(highlights.length).toBeLessThanOrEqual(3);
      expect(profile!.signaturePaints.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('references only existing image assets on disk for swatches, highlights, and signature photos', () => {
    const missing: string[] = [];
    for (const slug of getAllVehicleShowroomSlugs()) {
      const profile = getVehicleShowroomProfile(slug)!;
      for (const sw of profile.catalogSwatches) {
        if (!fs.existsSync(resolveStorageDiskPath(sw.imageUrl))) {
          missing.push(`${slug}:swatch:${sw.imageUrl}`);
        }
      }
      for (const hl of profile.highlights) {
        if (hl.galleryImageUrl && !fs.existsSync(resolveStorageDiskPath(hl.galleryImageUrl))) {
          missing.push(`${slug}:highlight:${hl.galleryImageUrl}`);
        }
        if (hl.thumbnailUrl && !fs.existsSync(resolveStorageDiskPath(hl.thumbnailUrl))) {
          missing.push(`${slug}:thumb:${hl.thumbnailUrl}`);
        }
      }
      for (const sig of profile.signaturePaints) {
        if (sig.photoUrl && !fs.existsSync(resolveStorageDiskPath(sig.photoUrl))) {
          missing.push(`${slug}:sig:${sig.photoUrl}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('configures Mercedes-Maybach S680 with two-tone zone options and orders backend paints without dropping options', () => {
    const maybach = getVehicleShowroomProfile('mercedes-maybach-s680');
    expect(maybach?.supportsTwoTonePaint).toBe(true);
    expect(MAYBACH_TWO_TONE_UPPER_COLORS.length).toBeGreaterThanOrEqual(3);
    expect(MAYBACH_TWO_TONE_LOWER_COLORS.length).toBeGreaterThanOrEqual(3);

    const mockBackendPaints = [
      { code: 'PAINT_TITANIUM_MET', displayOrder: 1 },
      { code: 'PAINT_RACING_RED_MET', displayOrder: 2 },
      { code: 'PAINT_COBALT_MET', displayOrder: 3 },
      { code: 'PAINT_PLATINUM_PEARL', displayOrder: 4 },
    ];
    const sortedForBmw = sortBackendPaintOptions(mockBackendPaints, 'bmw-m4-competition');
    expect(sortedForBmw.map((p) => p.code)).toHaveLength(4);
    expect(sortedForBmw[0].code).toBe('PAINT_COBALT_MET');

    const sortedForTaycan = sortBackendPaintOptions(mockBackendPaints, 'porsche-taycan');
    expect(sortedForTaycan[0].code).toBe('PAINT_COBALT_MET');
  });
});
