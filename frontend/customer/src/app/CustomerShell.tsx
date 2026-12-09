'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { SiteHeader } from '../components/layout/SiteHeader';
import { SiteFooter } from '../components/layout/SiteFooter';
import { AuthModal } from '../components/auth/AuthModal';
import { useAuthStore } from '../stores/authStore';

export function CustomerShell({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, staleTime: 30_000 },
        },
      }),
  );

  const tryRestoreSession = useAuthStore((s) => s.tryRestoreSession);
  const userId = useAuthStore((s) => s.user?.id ?? null);

  useEffect(() => {
    void tryRestoreSession();
  }, [tryRestoreSession]);

  // Evict user-private cached queries whenever active user changes or logs out
  useEffect(() => {
    queryClient.removeQueries({ queryKey: ['sales'] });
    queryClient.removeQueries({ queryKey: ['configurator', 'my'] });
    queryClient.removeQueries({ queryKey: ['notifications'] });
    queryClient.removeQueries({ queryKey: ['appointments', 'my'] });
  }, [userId, queryClient]);

  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <div className="race-shell">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded focus:bg-[#D71920] focus:px-4 focus:py-2.5 focus:text-xs focus:font-semibold focus:text-white"
          >
            Chuyển đến nội dung chính
          </a>
          <SiteHeader />
          <main id="main-content" tabIndex={-1} className="race-main">
            {children}
          </main>
          <SiteFooter />
          <AuthModal />
        </div>
      </QueryClientProvider>
    </MotionConfig>
  );
}
