import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { fetchBrands, fetchCatalogSummary, fetchFeaturedCars } from './services/apiClient';
import { formatPowerSpec, formatVnd } from './utils/formatters';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

function FoundationHomePage() {
  const summaryQuery = useQuery({
    queryKey: ['catalog', 'summary'],
    queryFn: fetchCatalogSummary,
  });

  const brandsQuery = useQuery({
    queryKey: ['catalog', 'brands'],
    queryFn: fetchBrands,
  });

  const featuredQuery = useQuery({
    queryKey: ['catalog', 'featured'],
    queryFn: fetchFeaturedCars,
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
            {summaryQuery.isSuccess
              ? 'GATEWAY :5000 · ONLINE'
              : summaryQuery.isLoading
                ? 'CONNECTING...'
                : 'GATEWAY OFFLINE'}
          </span>
        </div>
      </header>

      {/* Cinematic Foundation Hero */}
      <main className="mx-auto max-w-[1440px] px-6 py-20 lg:px-12">
        <p className="text-xs font-semibold tracking-[0.24em] text-[#D71920] uppercase">
          Premium Automotive Digital Showroom · Microservices Vertical Slice
        </p>
        <h1 className="font-display mt-4 max-w-4xl text-4xl font-semibold tracking-tight text-[#F5F5F5] sm:text-6xl">
          AUTO360 – Configure Your Dream Car.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#BFC3C9]">
          Nền tảng showroom ô tô kỹ thuật số đa thương hiệu vận hành trên kiến trúc{' '}
          <strong className="text-[#F5F5F5]">Microservices (.NET 10 + YARP API Gateway)</strong> với{' '}
          <strong className="text-[#F5F5F5]">Database-per-Service trên Microsoft SQL Server</strong> và
          công nghệ dựng hình 3D PBR thời gian thực.
        </p>

        {/* Live Catalog Service Metrics via API Gateway */}
        <section className="mt-14">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xs font-semibold tracking-[0.18em] text-[#727780] uppercase">
              Trạng thái dữ liệu trực tiếp qua AUTO360 API Gateway
            </h2>
            {summaryQuery.data && (
              <span className="font-mono-tabular text-xs text-[#727780]">
                {summaryQuery.data.database}
              </span>
            )}
          </div>

          {summaryQuery.isLoading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-24 animate-pulse rounded border border-[#BFC3C9]/10 bg-[#141518]"
                />
              ))}
            </div>
          ) : summaryQuery.isError ? (
            <div className="rounded border border-[#D71920]/40 bg-[#D71920]/10 p-5 text-sm text-[#F5F5F5]">
              Chưa kết nối được API Gateway (<code className="font-mono-tabular">http://localhost:5000</code>).
              Hãy khởi chạy <code className="font-mono-tabular">AUTO360.Gateway</code>,{' '}
              <code className="font-mono-tabular">AUTO360.Identity.API</code> và{' '}
              <code className="font-mono-tabular">AUTO360.Catalog.API</code>.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { label: 'Thương hiệu', value: summaryQuery.data?.brands ?? 0 },
                { label: 'Mẫu xe', value: summaryQuery.data?.carModels ?? 0 },
                { label: 'Phiên bản', value: summaryQuery.data?.carVariants ?? 0 },
                { label: 'Model 3D Active', value: summaryQuery.data?.assets3D ?? 0 },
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

        {/* Featured Models from Catalog Service */}
        {featuredQuery.data && featuredQuery.data.items.length > 0 && (
          <section className="mt-16">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xs font-semibold tracking-[0.18em] text-[#727780] uppercase">
                Tuyệt tác nổi bật (Catalog Service)
              </h2>
              <span className="font-mono-tabular text-xs text-[#727780]">
                {featuredQuery.data.totalCount} mẫu nổi bật
              </span>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {featuredQuery.data.items.map((car) => (
                <article
                  key={car.id}
                  className="flex flex-col justify-between rounded border border-[#BFC3C9]/14 bg-[#141518] p-6 transition hover:border-[#BFC3C9]/40"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold tracking-[0.16em] text-[#BFC3C9] uppercase">
                        {car.brandName} · {car.bodyTypeName}
                      </span>
                      {car.has3DModel && (
                        <span className="rounded bg-[#D71920]/20 px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#F5F5F5]">
                          3D STUDIO
                        </span>
                      )}
                    </div>
                    <h3 className="font-display mt-2 text-2xl font-semibold text-[#F5F5F5]">
                      {car.name}
                    </h3>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#BFC3C9]">
                      {car.tagline}
                    </p>
                  </div>
                  <div className="mt-6 flex items-end justify-between border-t border-[#BFC3C9]/10 pt-4">
                    <div>
                      <p className="text-[10px] tracking-[0.14em] text-[#727780] uppercase">
                        Giá khởi điểm (minh họa)
                      </p>
                      <p className="font-mono-tabular mt-1 text-base font-semibold text-[#F5F5F5]">
                        {formatVnd(car.startingPrice)}
                      </p>
                    </div>
                    <span className="font-mono-tabular text-xs text-[#BFC3C9]">
                      {formatPowerSpec(car.maxHorsepower)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Live Brands from Catalog Service */}
        <section className="mt-16">
          <h2 className="text-xs font-semibold tracking-[0.18em] text-[#727780] uppercase">
            Thương hiệu tại AUTO360 (Tải trực tiếp qua API Gateway)
          </h2>
          {brandsQuery.isLoading ? (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-32 animate-pulse rounded border border-[#BFC3C9]/10 bg-[#141518]"
                />
              ))}
            </div>
          ) : brandsQuery.isError ? (
            <div className="mt-5 rounded border border-[#D71920]/40 bg-[#D71920]/10 p-4 text-xs text-[#F5F5F5]">
              Không thể tải danh sách thương hiệu từ AUTO360 API Gateway.
            </div>
          ) : (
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
          )}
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
