import type { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { CarDetailPage } from '../../../views/CarDetailPage';

const RETIRED_CAR_REDIRECTS: Record<string, string> = {
  'audi-a8l': '/cars/audi-rs7',
  'audi-rs-q8': '/cars/audi-r8',
  'bmw-i7': '/cars/bmw-m2',
  'bmw-xm': '/cars/bmw-m5-g90',
  'mercedes-g580-eq': '/cars/mercedes-amg-g63',
  'mercedes-amg-gt-coupe': '/cars/mercedes-amg-sl63',
};

const RETIRED_SLUG_ALIASES: Record<string, string> = {
  'audi-a8l': 'audi-rs7',
  'audi-rs-q8': 'audi-r8',
  'bmw-i7': 'bmw-m2',
  'bmw-xm': 'bmw-m5-g90',
  'mercedes-g580-eq': 'mercedes-amg-g63',
  'mercedes-amg-gt-coupe': 'mercedes-amg-sl63',
};

const GATEWAY_INTERNAL_BASE =
  process.env.GATEWAY_URL?.replace(/\/$/, '') || 'http://127.0.0.1:5000';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const normalized = slug.toLowerCase();
  const targetSlug = RETIRED_SLUG_ALIASES[normalized] ?? slug;

  try {
    const res = await fetch(
      `${GATEWAY_INTERNAL_BASE}/api/v1/cars/${encodeURIComponent(targetSlug)}`,
      { cache: 'no-store', signal: AbortSignal.timeout(2500) },
    );
    if (res.ok) {
      const car = (await res.json()) as {
        brandName?: string;
        name?: string;
        tagline?: string | null;
        description?: string | null;
      };
      if (car?.brandName && car?.name) {
        const title = `${car.brandName} ${car.name} – Showroom & Thông số | AUTO360`;
        const description =
          car.tagline?.trim() ||
          car.description?.trim().slice(0, 160) ||
          `Khám phá ${car.brandName} ${car.name} tại AUTO360.`;
        return { title, description };
      }
    }
  } catch {
    // Graceful fallback when Catalog Gateway is offline during static build
  }

  return {
    title: 'Chi tiết mẫu xe – AUTO360',
    description: 'Khám phá thông số kỹ thuật, thư viện ảnh và Showroom 3D tương tác tại AUTO360.',
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const redirectTarget = RETIRED_CAR_REDIRECTS[slug.toLowerCase()];
  if (redirectTarget) {
    permanentRedirect(redirectTarget);
  }
  return <CarDetailPage slug={slug} />;
}
