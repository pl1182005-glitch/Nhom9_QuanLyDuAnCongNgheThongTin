'use client';

import { Suspense, type ReactNode } from 'react';

export function ClientSuspenseBoundary({
  fallbackText,
  children,
}: {
  fallbackText: string;
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="race-loading" role="status">
          <span aria-hidden="true" />
          {fallbackText}
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
