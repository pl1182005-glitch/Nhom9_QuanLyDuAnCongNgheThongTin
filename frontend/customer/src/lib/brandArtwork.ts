const ARTWORK_PREFIX = '/duong-dua/';

const BRAND_ARTWORK_SLUGS = new Set([
  'bmw',
  'porsche',
  'mercedes-amg',
  'audi',
  'lexus',
  'ford',
  'ferrari',
  'lamborghini',
  'vinfast',
  'tesla',
  'toyota',
  'hyundai',
  'kia',
  'honda',
  'mazda',
  'land-rover',
  'bentley',
  'aston-martin',
  'mclaren',
  'rolls-royce',
]);

export function resolveBrandLogoUrl(slug: string, fallbackUrl?: string | null): string | null {
  const assetSlug = slug === 'mercedes-benz' ? 'mercedes-amg' : slug;
  if (BRAND_ARTWORK_SLUGS.has(assetSlug)) {
    return `${ARTWORK_PREFIX}brands/${assetSlug}.png`;
  }
  return fallbackUrl ?? null;
}
