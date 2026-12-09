'use client';

import { useEffect, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, Eye, Image as ImageIcon } from 'lucide-react';
import type { CarGalleryItem } from '../../services/apiClient';
import { StudioFallbackImage } from '../three/StudioFallbackImage';

export interface PhotoConfiguratorStageProps {
  carName: string;
  gallery: readonly CarGalleryItem[];
  activePhotoOverride?: string | null;
  fallbackImageUrl: string;
  paintLabel?: string | null;
  paintHex?: string | null;
  paintFinishLabel?: string | null;
  isPreviewOnly?: boolean;
  reducedMotion: boolean;
}

export function PhotoConfiguratorStage({
  carName,
  gallery,
  activePhotoOverride,
  fallbackImageUrl,
  paintLabel,
  paintHex,
  paintFinishLabel,
  isPreviewOnly = false,
  reducedMotion,
}: PhotoConfiguratorStageProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [imgFailedUrl, setImgFailedUrl] = useState<string | null>(null);

  useEffect(() => {
    setSelectedIndex(0);
    setImgFailedUrl(null);
  }, [carName, fallbackImageUrl]);

  useEffect(() => {
    if (!activePhotoOverride || gallery.length === 0) return;
    const matchedIdx = gallery.findIndex((item) => item.url === activePhotoOverride);
    if (matchedIdx >= 0) {
      setSelectedIndex(matchedIdx);
    }
  }, [activePhotoOverride, gallery]);

  const safeIdx = gallery.length > 0 ? selectedIndex % gallery.length : 0;
  const activeItem = gallery[safeIdx];
  const resolvedUrl = activePhotoOverride || activeItem?.url || fallbackImageUrl;
  const displayAlt = activeItem?.alt || `${carName} – ảnh thực tế`;
  const hasAngles = gallery.length > 1;

  function stepAngle(delta: number) {
    if (!hasAngles) return;
    setSelectedIndex((prev) => (prev + delta + gallery.length) % gallery.length);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!hasAngles) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepAngle(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepAngle(-1);
    }
  }

  return (
    <div
      data-testid="photo-configurator-stage"
      onKeyDown={handleKeyDown}
      tabIndex={hasAngles ? 0 : undefined}
      className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#08090B] select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-platinum"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(215,25,32,0.10),transparent_64%)]"
      />

      {/* Top status bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-4">
        <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-white/16 bg-[#0D0F13]/85 px-2.5 py-1 text-[11px] font-semibold tracking-[0.06em] text-platinum uppercase backdrop-blur-md">
          <ImageIcon className="h-3.5 w-3.5 text-racing-red" aria-hidden="true" />
          Trưng bày ảnh thực tế · Chưa có mô hình 3D
        </span>

        {hasAngles && (
          <div className="flex items-center gap-1.5 rounded-[4px] border border-white/14 bg-[#0D0F13]/85 p-1 backdrop-blur-md">
            <button
              type="button"
              aria-label="Ảnh góc trước"
              onClick={() => stepAngle(-1)}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[3px] text-titanium transition-colors hover:bg-white/10 hover:text-platinum focus-visible:outline-2 focus-visible:outline-platinum"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="px-1.5 font-mono-tabular text-[11px] font-semibold text-platinum">
              {safeIdx + 1} / {gallery.length}
            </span>
            <button
              type="button"
              aria-label="Ảnh góc tiếp"
              onClick={() => stepAngle(1)}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[3px] text-titanium transition-colors hover:bg-white/10 hover:text-platinum focus-visible:outline-2 focus-visible:outline-platinum"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Main real vehicle photograph */}
      <div className="relative z-[1] flex min-h-0 flex-1 items-center justify-center px-3 py-2 sm:px-8">
        {imgFailedUrl === resolvedUrl ? (
          <StudioFallbackImage src={fallbackImageUrl} alt={carName} className="max-h-full max-w-full object-contain" />
        ) : (
          <img
            key={resolvedUrl}
            src={resolvedUrl}
            alt={displayAlt}
            onError={() => setImgFailedUrl(resolvedUrl)}
            className={`max-h-full max-w-full rounded-[4px] object-contain ${
              reducedMotion ? '' : 'transition-opacity duration-200 ease-out'
            }`}
          />
        )}
      </div>

      {/* Bottom bar: active paint pill + interactive angle thumbnails */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 bg-[#0D0F13]/88 px-3 py-2.5 backdrop-blur-md sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {paintHex && (
            <span
              aria-hidden="true"
              className="h-5 w-5 shrink-0 rounded-[3px] border border-white/40"
              style={{ backgroundColor: paintHex }}
            />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-xs font-semibold text-platinum">
                {paintLabel || carName}
              </p>
              {isPreviewOnly && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-[3px] border border-[#D97706]/50 bg-[#D97706]/15 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#FCD34D] uppercase">
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  Xem thử
                </span>
              )}
            </div>
            {paintFinishLabel && (
              <p className="truncate font-mono-tabular text-[10px] text-titanium">
                {paintFinishLabel}
              </p>
            )}
          </div>
        </div>

        {hasAngles && (
          <div
            role="group"
            aria-label="Góc ảnh mẫu xe"
            className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto"
          >
            {gallery.map((photo, idx) => {
              const selected = idx === safeIdx && !activePhotoOverride;
              return (
                <button
                  key={`${photo.url}-${idx}`}
                  type="button"
                  aria-label={photo.alt || `Góc ảnh ${idx + 1}`}
                  aria-pressed={selected}
                  onClick={() => setSelectedIndex(idx)}
                  className={`h-10 w-16 shrink-0 cursor-pointer overflow-hidden rounded-[3px] border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-platinum ${
                    selected
                      ? 'border-racing-red ring-1 ring-racing-red'
                      : 'border-white/20 opacity-75 hover:border-white/50 hover:opacity-100'
                  }`}
                >
                  <img
                    src={photo.thumbnailUrl || photo.url}
                    alt=""
                    loading={idx < 4 ? 'eager' : 'lazy'}
                    className="h-full w-full object-cover object-center"
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
