'use client';

import { useState } from 'react';

const fallbackImage = '/images/studio-fallback.svg';

export function StudioFallbackImage({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string>();

  return (
    <img
      src={src && failedSrc !== src ? src : fallbackImage}
      alt={alt}
      className={className}
      onError={() => setFailedSrc(src)}
    />
  );
}
