'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { Calendar, Check, GitCompareArrows, Layers, RefreshCw } from 'lucide-react';
import { EASE_FAST, EASE_OUT_LUXURY, TAP_BUTTON, TRANSITION_MODERATE } from '../../lib/motionTokens';
import type { CarCardItem } from '../../services/apiClient';
import { formatPowerSpec, formatVnd } from '../../utils/formatters';

export function isRasterPhoto(url: string | null | undefined): boolean {
  if (!url) return false;
  return !url.toLowerCase().endsWith('.svg');
}

/**
 * Architectural studio visual: renders real photography when available,
 * or a crisp technical wireframe silhouette (replacing legacy error-text SVG fallbacks).
 */
export function VehicleStudioVisual({
  thumbnailUrl,
  brandName,
  name,
  bodyTypeName,
  horsepower,
  priority = false,
  className = '',
}: {
  thumbnailUrl?: string | null;
  brandName: string;
  name: string;
  bodyTypeName?: string;
  horsepower?: number;
  priority?: boolean;
  className?: string;
}) {
  if (isRasterPhoto(thumbnailUrl)) {
    return (
      <img
        src={thumbnailUrl!}
        alt={`${brandName} ${name}`}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        className={`h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-[1.035] ${className}`}
      />
    );
  }

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden bg-[radial-gradient(80%_75%_at_50%_100%,rgba(244,245,247,0.11)_0%,rgba(20,21,24,0.92)_62%,#0A0C10_100%)] p-5 ${className}`}
    >
      {/* Subtle architectural blueprint grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #F5F5F5 1px, transparent 1px), linear-gradient(to bottom, #F5F5F5 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-4 bottom-3 font-display text-4xl font-bold tracking-[0.14em] text-white/[0.04] uppercase select-none"
      >
        {brandName}
      </div>

      <div className="relative z-10 flex flex-1 items-center justify-center py-2">
        <svg
          viewBox="0 0 360 128"
          aria-hidden="true"
          className="w-[82%] max-w-[290px] text-[#E6E9EF] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-[1.035]"
          fill="none"
        >
          {/* Horizon baseline */}
          <line x1="16" y1="104" x2="344" y2="104" stroke="rgba(245,245,245,0.14)" strokeWidth="1" />
          {/* Sculpted GT coupe silhouette */}
          <path
            d="M36 88 C42 71 64 62 104 56 C135 36 176 26 226 30 C264 33 292 50 318 66 C329 73 334 80 332 90 L306 92 C304 75 289 65 273 65 C257 65 243 75 241 92 L123 92 C121 75 107 65 91 65 C75 65 61 75 59 92 L36 88 Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Greenhouse window curve */}
          <path
            d="M126 56 C152 39 188 34 226 37 C248 39 266 47 280 57 L126 56 Z"
            stroke="rgba(191,195,201,0.45)"
            strokeWidth="1.2"
          />
          {/* Aerodynamic shoulder crease */}
          <path
            d="M68 69 C130 63 224 62 308 71"
            stroke="#D71920"
            strokeWidth="1.4"
            strokeOpacity="0.82"
            strokeLinecap="round"
          />
          {/* Front & rear alloy wheel rings */}
          <circle cx="91" cy="91" r="16" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="91" cy="91" r="7" stroke="#D71920" strokeWidth="1.4" />
          <circle cx="273" cy="91" r="16" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="273" cy="91" r="7" stroke="#D71920" strokeWidth="1.4" />
        </svg>
      </div>

      <div className="relative z-10 flex items-center justify-between text-[10px] font-medium tracking-[0.12em] text-[#8D929C] uppercase">
        <span>{bodyTypeName ?? 'Studio Blueprint'}</span>
        {horsepower ? <span className="font-mono-tabular text-[#BFC3C9]">{horsepower} HP</span> : null}
      </div>
    </div>
  );
}

function CompareToggleIcon({ active, sizeClass }: { active: boolean; sizeClass: string }) {
  return (
    <span className="relative inline-flex items-center justify-center">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={active ? 'in-compare' : 'add-compare'}
          initial={{ opacity: 0, scale: 0.65, filter: 'blur(2px)' }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transition: { duration: 0.16, ease: EASE_OUT_LUXURY } }}
          exit={{ opacity: 0, scale: 0.65, filter: 'blur(2px)', transition: { duration: 0.11, ease: EASE_FAST } }}
          className="inline-flex"
        >
          {active ? (
            <Check className={sizeClass} aria-hidden="true" />
          ) : (
            <GitCompareArrows className={sizeClass} aria-hidden="true" />
          )}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * Unified Showroom Vehicle Card (supports standard grid card & wide flagship spotlight).
 */
export function VehicleCard({
  car,
  inCompare,
  onToggleCompare,
  variant = 'grid',
  priority = false,
}: {
  car: CarCardItem;
  inCompare: boolean;
  onToggleCompare: (slug: string) => void;
  variant?: 'grid' | 'spotlight';
  priority?: boolean;
}) {
  if (variant === 'spotlight') {
    return (
      <article className="group grid grid-cols-1 overflow-hidden rounded-[6px] border border-[#3b3c3f] bg-[#151617] transition-[border-color] duration-200 [@media(hover:hover)_and_(pointer:fine)]:hover:border-[#ff384e] lg:grid-cols-12">
        <div className="relative aspect-[16/10] overflow-hidden bg-[#101112] lg:col-span-7 lg:aspect-auto lg:min-h-[380px]">
          <VehicleStudioVisual
            thumbnailUrl={car.thumbnailUrl}
            brandName={car.brandName}
            name={car.name}
            bodyTypeName={car.bodyTypeName}
            horsepower={car.maxHorsepower}
            priority={priority}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101112]/70 via-transparent to-transparent" />
          <div className="absolute top-4 right-4 left-4 flex items-center justify-between gap-2">
            <span className="rounded-[4px] border border-[#3b3c3f] bg-[#101112]/88 px-3 py-1 text-[11px] font-semibold tracking-[0.1em] text-[#f7f7f7] uppercase backdrop-blur-md">
              {car.brandName} · Tiêu điểm
            </span>
            <div className="flex items-center gap-1.5">
              {car.has3DModel && (
                <span className="rounded-[4px] bg-[linear-gradient(158deg,#dc122b,#bc0d23_68%,#aa0a1d)] px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-white">
                  Studio 3D
                </span>
              )}
              <motion.button
                type="button"
                whileTap={TAP_BUTTON}
                onClick={() => onToggleCompare(car.slug)}
                aria-label={inCompare ? `Bỏ ${car.name} khỏi so sánh` : `Thêm ${car.name} vào so sánh`}
                aria-pressed={inCompare}
                title={inCompare ? 'Đã thêm vào so sánh (Nhấn để bỏ)' : 'So sánh xe này'}
                className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[4px] border backdrop-blur-md transition-colors ${
                  inCompare
                    ? 'border-[#ff384e] bg-[#35191e] text-[#ff818d]'
                    : 'border-[#3b3c3f] bg-[#151617]/88 text-[#f7f7f7] hover:border-[#ff384e] hover:text-[#ff818d]'
                }`}
              >
                <CompareToggleIcon active={inCompare} sizeClass="h-4 w-4" />
              </motion.button>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-5">
          <div>
            <p className="text-xs font-medium text-[#c6c6c8]">
              {car.segmentName} · {car.bodyTypeName} · {car.launchYear}
            </p>
            <h3 className="font-display mt-2 text-2xl font-semibold tracking-[-0.02em] text-[#f7f7f7] sm:text-3xl">
              {car.brandName} {car.name}
            </h3>
            {car.tagline && (
              <p className="mt-3 text-sm leading-relaxed text-[#c6c6c8]">{car.tagline}</p>
            )}

            <dl className="mt-6 grid grid-cols-3 gap-3 border-y border-[#3b3c3f] py-4">
              <div>
                <dt className="text-[11px] text-[#c6c6c8]">Giá khởi điểm</dt>
                <dd className="font-mono-tabular mt-1 text-base font-semibold text-[#f7f7f7]">
                  {formatVnd(car.startingPrice)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#c6c6c8]">Công suất tối đa</dt>
                <dd className="font-mono-tabular mt-1 text-base font-semibold text-[#f7f7f7]">
                  {formatPowerSpec(car.maxHorsepower)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#c6c6c8]">Phiên bản</dt>
                <dd className="font-mono-tabular mt-1 text-base font-semibold text-[#f7f7f7]">
                  {car.variantCount} bản
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              href={`/configurator/${car.slug}`}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[4px] border border-[#e5263d] bg-[linear-gradient(158deg,#dc122b,#bc0d23_68%,#aa0a1d)] px-5 text-xs font-semibold tracking-[0.12em] text-white uppercase transition-colors hover:border-[#ff818d]"
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              Cấu hình 3D trực tiếp
            </Link>
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href={`/cars/${car.slug}`}
                className="inline-flex min-h-11 items-center justify-center rounded-[4px] border border-[#3b3c3f] bg-[#222325] px-4 text-xs font-semibold text-[#f7f7f7] transition-colors hover:border-[#ff384e] hover:text-[#ff818d]"
              >
                Xem chi tiết
              </Link>
              <Link
                href={`/test-drive?model=${encodeURIComponent(car.slug)}`}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[4px] border border-[#3b3c3f] bg-[#222325] px-4 text-xs font-semibold text-[#f7f7f7] transition-colors hover:border-[#ff384e] hover:text-[#ff818d]"
              >
                <Calendar className="h-3.5 w-3.5 text-[#ff384e]" aria-hidden="true" />
                Đặt lái thử
              </Link>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex h-full flex-col justify-between overflow-hidden rounded-[6px] border border-[#3b3c3f] bg-[#151617] transition-[transform,border-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-0.5 [@media(hover:hover)_and_(pointer:fine)]:hover:border-[#ff384e]">
      <div>
        <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#3b3c3f] bg-[#101112]">
          <VehicleStudioVisual
            thumbnailUrl={car.thumbnailUrl}
            brandName={car.brandName}
            name={car.name}
            bodyTypeName={car.bodyTypeName}
            horsepower={car.maxHorsepower}
            priority={priority}
          />
          <div className="absolute top-3 right-3 left-3 flex items-center justify-between gap-2">
            <span className="rounded-[4px] border border-[#3b3c3f] bg-[#101112]/88 px-2.5 py-1 text-[10px] font-semibold tracking-[0.1em] text-[#f7f7f7] uppercase backdrop-blur-md">
              {car.brandName}
            </span>
            <div className="flex items-center gap-1.5">
              {car.has3DModel && (
                <span className="rounded-[4px] bg-[linear-gradient(158deg,#dc122b,#bc0d23_68%,#aa0a1d)] px-2 py-1 font-mono-tabular text-[10px] font-semibold text-white">
                  3D
                </span>
              )}
              <motion.button
                type="button"
                whileTap={TAP_BUTTON}
                onClick={() => onToggleCompare(car.slug)}
                aria-label={inCompare ? `Bỏ ${car.name} khỏi so sánh` : `Thêm ${car.name} vào so sánh`}
                aria-pressed={inCompare}
                title={inCompare ? 'Đã thêm vào so sánh (Nhấn để bỏ)' : 'So sánh xe này'}
                className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[4px] border backdrop-blur-md transition-colors ${
                  inCompare
                    ? 'border-[#ff384e] bg-[#35191e] text-[#ff818d]'
                    : 'border-[#3b3c3f] bg-[#151617]/88 text-[#f7f7f7] hover:border-[#ff384e] hover:text-[#ff818d]'
                }`}
              >
                <CompareToggleIcon active={inCompare} sizeClass="h-3.5 w-3.5" />
              </motion.button>
            </div>
          </div>
        </div>

        <div className="p-5 pb-0">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#c6c6c8]">
            <span className="truncate">{car.segmentName} · {car.bodyTypeName}</span>
            <span className="shrink-0 font-mono-tabular text-[#c6c6c8]">
              {car.variantCount} phiên bản
            </span>
          </div>
          <h3 className="font-display mt-1.5 text-xl font-semibold tracking-[-0.015em] text-[#f7f7f7]">
            <Link href={`/cars/${car.slug}`} className="transition-colors hover:text-[#ff818d]">
              {car.name}
            </Link>
          </h3>
          {car.tagline && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#c6c6c8]">
              {car.tagline}
            </p>
          )}
        </div>
      </div>

      <div className="p-5 pt-4">
        <div className="flex items-end justify-between border-t border-[#3b3c3f] pt-3.5">
          <div>
            <p className="text-[11px] text-[#c6c6c8]">Giá khởi điểm</p>
            <p className="font-mono-tabular mt-0.5 text-lg font-semibold text-[#f7f7f7]">
              {formatVnd(car.startingPrice)}
            </p>
          </div>
          <span className="rounded-[4px] border border-[#3b3c3f] bg-[#101112] px-2.5 py-1 font-mono-tabular text-xs font-medium text-[#c6c6c8]">
            {formatPowerSpec(car.maxHorsepower)}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-12 gap-2">
          <Link
            href={`/configurator/${car.slug}`}
            className="col-span-6 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[4px] border border-[#e5263d] bg-[linear-gradient(158deg,#dc122b,#bc0d23_68%,#aa0a1d)] px-3 text-[11px] font-semibold tracking-[0.08em] text-white uppercase transition-colors hover:border-[#ff818d]"
          >
            <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Cấu hình 3D</span>
          </Link>
          <Link
            href={`/cars/${car.slug}`}
            className="col-span-4 inline-flex min-h-10 items-center justify-center rounded-[4px] border border-[#3b3c3f] bg-[#222325] px-2.5 text-[11px] font-semibold text-[#f7f7f7] transition-colors hover:border-[#ff384e] hover:text-[#ff818d]"
          >
            Chi tiết
          </Link>
          <Link
            href={`/test-drive?model=${encodeURIComponent(car.slug)}`}
            aria-label={`Đặt lịch lái thử ${car.brandName} ${car.name}`}
            title="Đặt lịch lái thử"
            className="col-span-2 inline-flex min-h-10 items-center justify-center rounded-[4px] border border-[#3b3c3f] bg-[#222325] text-[#f7f7f7] transition-colors hover:border-[#ff384e] hover:text-[#ff818d]"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

/**
 * Consistent editorial page header across all Customer views.
 */
export function PageHeaderBand({
  title,
  description,
  kicker,
  rightSlot,
}: {
  title: string;
  description?: string;
  kicker?: string;
  rightSlot?: ReactNode;
}) {
  return (
    <div className="border-b border-[#BFC3C9]/14 bg-[#0B0D11]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-end justify-between gap-5 px-5 py-8 sm:py-10 lg:px-8">
        <div className="max-w-2xl">
          {kicker && (
            <p className="text-xs font-medium text-[#D71920]">{kicker}</p>
          )}
          <h1 className="font-display mt-1 text-2xl font-semibold tracking-[-0.025em] text-[#F5F5F5] sm:text-4xl">
            {title}
          </h1>
          {description && (
            <p className="mt-2 text-sm leading-relaxed text-[#A7ADB7]">{description}</p>
          )}
        </div>
        {rightSlot ? <div className="flex flex-wrap items-center gap-3">{rightSlot}</div> : null}
      </div>
    </div>
  );
}

export function ErrorPanel({
  title,
  detail,
  onRetry,
  retrying,
  asPageHeading = false,
}: {
  title: string;
  detail?: string;
  onRetry?: () => void;
  retrying?: boolean;
  asPageHeading?: boolean;
}) {
  const HeadingTag = asPageHeading ? 'h1' : 'p';
  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, transition: TRANSITION_MODERATE }}
      className="rounded-[6px] border border-[#ff384e]/60 bg-[#1d1e20] p-8 text-center"
    >
      <HeadingTag className="font-display text-lg font-semibold text-[#f7f7f7]">{title}</HeadingTag>
      {detail && <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#c6c6c8]">{detail}</p>}
      {onRetry && (
        <motion.button
          type="button"
          whileTap={TAP_BUTTON}
          onClick={onRetry}
          disabled={retrying}
          className="mt-5 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-[4px] border border-[#e5263d] bg-[linear-gradient(158deg,#dc122b,#bc0d23_68%,#aa0a1d)] px-5 text-xs font-semibold tracking-[0.1em] text-white uppercase transition-colors hover:border-[#ff818d] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} aria-hidden="true" />
          Thử lại
        </motion.button>
      )}
    </motion.div>
  );
}

export function EmptyPanel({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, transition: TRANSITION_MODERATE }}
      className="rounded-[6px] border border-[#3b3c3f] bg-[#1d1e20] p-10 text-center"
    >
      <p className="font-display text-lg font-semibold text-[#f7f7f7]">{title}</p>
      {detail && <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#c6c6c8]">{detail}</p>}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </motion.div>
  );
}
