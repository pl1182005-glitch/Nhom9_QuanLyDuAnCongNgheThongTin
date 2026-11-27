import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SiteHeader } from './components/layout/SiteHeader';
import { SiteFooter } from './components/layout/SiteFooter';
import { AuthModal } from './components/auth/AuthModal';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { CarDetailPage } from './pages/CarDetailPage';
import { ComparePage } from './pages/ComparePage';
import { MyGaragePage } from './pages/MyGaragePage';
import { useAuthStore } from './stores/authStore';

// Code-split Three.js / R3F Studio so initial Landing & Catalog pages stay ultra-fast!
const ConfiguratorPage = lazy(() =>
  import('./pages/ConfiguratorPage').then((m) => ({ default: m.ConfiguratorPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

function AppShell() {
  const tryRestoreSession = useAuthStore((s) => s.tryRestoreSession);

  useEffect(() => {
    void tryRestoreSession();
  }, [tryRestoreSession]);

  return (
    <div className="flex min-h-screen flex-col bg-[#08090B] text-[#F5F5F5]">
      <SiteHeader />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="flex min-h-[60vh] items-center justify-center text-xs tracking-[0.2em] text-[#BFC3C9] uppercase">
              Đang tải AUTO360 Studio...
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/cars" element={<CatalogPage />} />
            <Route path="/cars/:slug" element={<CarDetailPage />} />
            <Route path="/configurator" element={<ConfiguratorPage />} />
            <Route path="/configurator/:slug" element={<ConfiguratorPage />} />
            <Route path="/configurator/share/:shareCode" element={<ConfiguratorPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/garage" element={<MyGaragePage />} />
            <Route path="*" element={<HomePage />} />
          </Routes>
        </Suspense>
      </main>
      <SiteFooter />
      <AuthModal />
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
