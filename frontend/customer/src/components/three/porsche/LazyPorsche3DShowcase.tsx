'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Layers } from 'lucide-react';
import type { Porsche3DViewerProps } from './Porsche3DViewer';

const DynamicPorsche3DViewer = dynamic(
  () => import('./Porsche3DViewer').then((module) => module.Porsche3DViewer),
  { ssr: false },
);

export interface LazyPorsche3DShowcaseProps extends Porsche3DViewerProps {
  /** Set true to mount immediately without waiting for viewport intersection */
  eager?: boolean;
}

export function LazyPorsche3DShowcase({
  eager = false,
  fallbackImageUrl = '/storage/images/porsche/911-carrera/front-three-quarter.webp',
  title = 'Porsche 911 Turbo S',
  className = 'h-[480px] sm:h-[560px] lg:h-[640px]',
  ...viewerProps
}: LazyPorsche3DShowcaseProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [shouldMount, setShouldMount] = useState<boolean>(eager);
  const [posterSrc, setPosterSrc] = useState<string>(fallbackImageUrl);

  useEffect(() => {
    setPosterSrc(fallbackImageUrl);
  }, [fallbackImageUrl]);

  useEffect(() => {
    if (shouldMount || !hostRef.current) return;
    if (typeof IntersectionObserver === 'undefined') {
      setShouldMount(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldMount(true);
          observer.disconnect();
        }
      },
      { rootMargin: '220px 0px', threshold: 0.01 },
    );

    observer.observe(hostRef.current);
    return () => observer.disconnect();
  }, [shouldMount]);

  const placeholder = (
    <div
      className={`relative flex w-full flex-col items-center justify-center overflow-hidden rounded-lg border border-white/12 bg-gradient-to-b from-[#14161B] to-[#08090B] p-6 text-center ${className}`}
    >
      <img
        src={posterSrc}
        alt={title}
        loading="lazy"
        onError={() => setPosterSrc('/storage/images/poc-coupe-fallback.svg')}
        className="max-h-[70%] max-w-full rounded object-contain opacity-85"
      />
      <div className="mt-5 flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={() => setShouldMount(true)}
          className="inline-flex items-center gap-2 rounded bg-[#D71920] px-5 py-2.5 text-xs font-semibold tracking-[0.16em] text-[#F5F5F5] uppercase transition hover:bg-[#b8141a]"
        >
          <Layers className="h-4 w-4" />
          Khởi chạy Showroom 3D
        </button>
        <p className="text-[11px] text-[#727780]">
          Mô hình 3D sẽ tự động tải khi cuộn tới khu vực này để tối ưu hiệu năng trang.
        </p>
      </div>
    </div>
  );

  return (
    <div ref={hostRef} className="w-full">
      {shouldMount ? (
        <DynamicPorsche3DViewer
          {...viewerProps}
          title={title}
          fallbackImageUrl={fallbackImageUrl}
          className={className}
        />
      ) : (
        placeholder
      )}
    </div>
  );
}
