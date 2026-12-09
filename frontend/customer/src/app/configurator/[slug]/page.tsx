import type { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { ClientSuspenseBoundary } from '../../../components/layout/ClientSuspenseBoundary';
import { ConfiguratorPage } from '../../../views/ConfiguratorPage';

const RETIRED_CONFIGURATOR_REDIRECTS: Record<string, string> = {
  'audi-a8l': '/configurator/audi-rs7',
  'audi-rs-q8': '/configurator/audi-r8',
  'bmw-i7': '/configurator/bmw-m2',
  'bmw-xm': '/configurator/bmw-m5-g90',
  'mercedes-g580-eq': '/configurator/mercedes-amg-g63',
  'mercedes-amg-gt-coupe': '/configurator/mercedes-amg-sl63',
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
  const targetSlug = RETIRED_SLUG_ALIASES[slug.toLowerCase()] ?? slug;

  try {
    const res = await fetch(
      `${GATEWAY_INTERNAL_BASE}/api/v1/cars/${encodeURIComponent(targetSlug)}`,
      { cache: 'no-store', signal: AbortSignal.timeout(2500) },
    );
    if (res.ok) {
      const car = (await res.json()) as { brandName?: string; name?: string };
      if (car?.brandName && car?.name) {
        return {
          title: `Cấu hình 3D ${car.brandName} ${car.name} – AUTO360`,
          description: `Tùy biến màu sơn, kẹp phanh và trang bị 3D cho ${car.brandName} ${car.name} trong Studio AUTO360.`,
        };
      }
    }
  } catch {
    // Graceful fallback when Catalog Gateway is offline during static build
  }

  return {
    title: 'Cấu hình xe 3D – AUTO360',
    description: 'Cấu hình màu sơn, nội thất và trang bị trong Studio 3D AUTO360.',
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const redirectTarget = RETIRED_CONFIGURATOR_REDIRECTS[slug.toLowerCase()];
  if (redirectTarget) {
    permanentRedirect(redirectTarget);
  }
  return (
    <ClientSuspenseBoundary fallbackText="Đang tải AUTO360 3D Studio...">
      <ConfiguratorPage routeSlug={slug} />
    </ClientSuspenseBoundary>
  );
}
