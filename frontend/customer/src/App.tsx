import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { fetchBrandsPreview, fetchSystemOverview } from './services/apiClient';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

function FoundationHomePage() {
  const overviewQuery = useQuery({
    queryKey: ['system', 'overview'],
    queryFn: fetchSystemOverview,
  });

  const brandsQuery = useQuery({
    queryKey: ['system', 'brands-preview'],
    queryFn: fetchBrandsPreview,
  });

  return (
    <div className="min-h-screen bg-[#08090B] text-[#F5F5F5]">
      {/* Minimalist Luxury Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#BFC3C9]/15 bg-[#08090B]/90 backdrop-blur-md">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-6 lg:px-12">
          <div className="flex items-center gap-3">
            <span className="h-2 w-2 rounded-full bg-[#D71920]" />
            <span className="font-display text-sm font-semibold tracking-[0.28em] uppercase">
              AUTO360
            </span>
          </div>
          <nav className="hidden items-center gap-8 text-xs tracking-[0.14em] text-[#BFC3C9] uppercase md:flex">
            <span>Dòng xe</span>
            <span>Showroom 3D</span>
            <span>Cấu hình xe</span>
            <span>Lái thử</span>
          </nav>
          <span className="rounded border border-[#BFC3C9]/20 px-3 py-1.5 font-mono-tabular text-[11px] text-[#BFC3C9]">
            {overviewQuery.isSuccess ? 'SQL SERVER · ONLINE' : overviewQuery.isLoading ? 'CONNECTING...' : 'API OFFLINE'}
          </span>
        </div>
      </header>

      {/* Cinematic Foundation Hero */}
      <main className="mx-auto max-w-[1440px] px-6 py-20 lg:px-12">
        <p className="text-xs font-semibold tracking-[0.24em] text-[#D71920] uppercase">
          Premium Automotive Digital Showroom · Phase 1 Foundation
        </p>
        <h1 className="font-display mt-4 max-w-4xl text-4xl font-semibold tracking-tight text-[#F5F5F5] sm:text-6xl">
          AUTO360 – Configure Your Dream Car.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#BFC3C9]">
          Nền tảng showroom ô tô kỹ thuật số đa thương hiệu kết nối trực tiếp cơ sở dữ liệu{' '}
          <strong className="text-[#F5F5F5]">Microsoft SQL Server (AUTO360_DB)</strong> qua ASP.NET Core .NET 10
          và công nghệ dựng hình 3D PBR thời gian thực.
        </p>

        {/* Live SQL Server Metrics */}
        <section className="mt-14">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xs font-semibold tracking-[0.18em] text-[#727780] uppercase">
              Trạng thái dữ liệu trực tiếp từ SQL Server
            </h2>
            {overviewQuery.data && (
              <span className="font-mono-tabular text-xs text-[#727780]">
                {overviewQuery.data.database}
              </span>
            )}
          </div>

          {overviewQuery.isLoading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-24 animate-pulse rounded border border-[#BFC3C9]/10 bg-[#141518]"
                />
              ))}
            </div>
          ) : overviewQuery.isError ? (
            <div className="rounded border border-[#D71920]/40 bg-[#D71920]/10 p-5 text-sm text-[#F5F5F5]">
              Chưa kết nối được Backend API (`http://localhost:5080`). Hãy khởi chạy{' '}
              <code className="font-mono-tabular">dotnet run --project backend/src/AUTO360.API</code>.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: 'Thương hiệu', value: overviewQuery.data?.metrics.brands ?? 0 },
                { label: 'Mẫu xe', value: overviewQuery.data?.metrics.carModels ?? 0 },
                { label: 'Phiên bản', value: overviewQuery.data?.metrics.carVariants ?? 0 },
                { label: 'Model 3D', value: overviewQuery.data?.metrics.assets3D ?? 0 },
                { label: 'Tùy chọn 3D', value: overviewQuery.data?.metrics.options ?? 0 },
                { label: 'Chi nhánh', value: overviewQuery.data?.metrics.showrooms ?? 0 },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded border border-[#BFC3C9]/14 bg-[#141518] p-5"
                >
                  <p className="text-[11px] tracking-[0.14em] text-[#727780] uppercase">
                    {stat.label}
                  </p>
                  <p className="font-mono-tabular mt-2 text-2xl font-semibold text-[#F5F5F5]">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Live Brands from SQL Server */}
        <section className="mt-16">
          <h2 className="text-xs font-semibold tracking-[0.18em] text-[#727780] uppercase">
            Thương hiệu tại AUTO360 (Tải trực tiếp từ SQL Server)
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {brandsQuery.data?.map((brand) => (
              <article
                key={brand.id}
                className="rounded border border-[#BFC3C9]/14 bg-[#141518] p-6 transition hover:border-[#BFC3C9]/40"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] tracking-[0.14em] text-[#727780] uppercase">
                    {brand.country}
                  </span>
                  <span className="font-mono-tabular text-xs text-[#D71920]">
                    {brand.modelCount} mẫu xe
                  </span>
                </div>
                <h3 className="font-display mt-2 text-xl font-semibold text-[#F5F5F5]">
                  {brand.name}
                </h3>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#BFC3C9]">
                  {brand.description}
                </p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="*" element={<FoundationHomePage />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
