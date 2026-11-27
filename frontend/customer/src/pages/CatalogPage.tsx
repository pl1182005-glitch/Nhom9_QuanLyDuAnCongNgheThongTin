import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { GitCompareArrows, RotateCcw, Search } from 'lucide-react';
import { fetchBrands, fetchCatalogLookups, fetchCars } from '../services/apiClient';
import { useCompareStore } from '../stores/compareStore';
import { formatPowerSpec, formatVnd } from '../utils/formatters';

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { compareSlugs, toggleCompare } = useCompareStore();
  const [compareNotice, setCompareNotice] = useState<string | null>(null);

  const q = searchParams.get('q') ?? '';
  const [searchInput, setSearchInput] = useState(q);
  const brand = searchParams.get('brand') ?? '';
  const segment = searchParams.get('segment') ?? '';
  const bodyType = searchParams.get('bodyType') ?? '';
  const fuelType = searchParams.get('fuelType') ?? '';
  const sort = searchParams.get('sort') ?? '';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  // Debounce search text (280ms) and replace history entry so typing doesn't spam API or history stack
  useEffect(() => {
    if (searchInput === q) return;
    const handle = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (searchInput.trim()) next.set('q', searchInput.trim());
      else next.delete('q');
      next.delete('page');
      setSearchParams(next, { replace: true });
    }, 280);
    return () => window.clearTimeout(handle);
  }, [searchInput, q, searchParams, setSearchParams]);

  const brandsQuery = useQuery({ queryKey: ['catalog', 'brands'], queryFn: fetchBrands });
  const lookupsQuery = useQuery({ queryKey: ['catalog', 'lookups'], queryFn: fetchCatalogLookups });

  const carsQuery = useQuery({
    queryKey: ['catalog', 'cars', { q, brand, segment, bodyType, fuelType, sort, page }],
    queryFn: () =>
      fetchCars({
        q: q || undefined,
        brand: brand || undefined,
        segment: segment || undefined,
        bodyType: bodyType || undefined,
        fuelType: fuelType || undefined,
        sort: sort || undefined,
        page,
        pageSize: 9,
      }),
  });

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const clearAll = () => setSearchParams(new URLSearchParams());
  const hasFilters = Boolean(q || brand || segment || bodyType || fuelType || sort);

  return (
    <div className="min-h-screen bg-[#08090B] text-[#F5F5F5]">
      <div className="mx-auto max-w-[1440px] px-6 py-12 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#BFC3C9]/14 pb-8">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D71920] uppercase">
              AUTO360 Showroom Catalog
            </p>
            <h1 className="font-display mt-2 text-3xl font-semibold text-[#F5F5F5] sm:text-4xl">
              Danh mục Dòng xe Cao cấp
            </h1>
          </div>
          <p className="font-mono-tabular text-xs text-[#BFC3C9]">
            Tìm thấy <strong className="text-[#F5F5F5]">{carsQuery.data?.totalCount ?? 0}</strong> mẫu xe
          </p>
        </div>

        {/* Filter Bar (URL-synced) */}
        <div className="mt-7 grid grid-cols-1 gap-3 rounded border border-[#BFC3C9]/14 bg-[#141518] p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#727780]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo tên xe, thương hiệu..."
              className="w-full rounded border border-[#BFC3C9]/20 bg-[#08090B] py-2 pr-3 pl-9 text-xs text-[#F5F5F5] outline-none focus:border-[#D71920]"
            />
          </div>

          <select
            value={brand}
            onChange={(e) => updateFilter('brand', e.target.value)}
            className="rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D71920]"
          >
            <option value="">Tất cả Thương hiệu</option>
            {brandsQuery.data?.map((b) => (
              <option key={b.id} value={b.slug}>{b.name}</option>
            ))}
          </select>

          <select
            value={bodyType}
            onChange={(e) => updateFilter('bodyType', e.target.value)}
            className="rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D71920]"
          >
            <option value="">Tất cả Kiểu dáng</option>
            {lookupsQuery.data?.bodyTypes.map((bt) => (
              <option key={bt.id} value={bt.slug}>{bt.name}</option>
            ))}
          </select>

          <select
            value={fuelType}
            onChange={(e) => updateFilter('fuelType', e.target.value)}
            className="rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D71920]"
          >
            <option value="">Tất cả Động cơ</option>
            {lookupsQuery.data?.fuelTypes.map((ft) => (
              <option key={ft.id} value={ft.slug}>{ft.name}</option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => updateFilter('sort', e.target.value)}
            className="rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3 py-2 text-xs text-[#F5F5F5] outline-none focus:border-[#D71920]"
          >
            <option value="">Sắp xếp: Nổi bật</option>
            <option value="price_asc">Giá tăng dần</option>
            <option value="price_desc">Giá giảm dần</option>
            <option value="hp_desc">Công suất cao nhất</option>
          </select>
        </div>

        {/* Segment pills + Reset */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => updateFilter('segment', '')}
              className={`rounded px-3 py-1.5 text-[11px] font-medium tracking-[0.12em] uppercase transition ${
                !segment ? 'bg-[#D71920] text-[#F5F5F5]' : 'border border-[#BFC3C9]/20 text-[#BFC3C9] hover:text-[#F5F5F5]'
              }`}
            >
              Tất cả phân khúc
            </button>
            {lookupsQuery.data?.segments.map((seg) => (
              <button
                key={seg.id}
                type="button"
                onClick={() => updateFilter('segment', seg.slug)}
                className={`rounded px-3 py-1.5 text-[11px] font-medium tracking-[0.12em] uppercase transition ${
                  segment === seg.slug
                    ? 'bg-[#D71920] text-[#F5F5F5]'
                    : 'border border-[#BFC3C9]/20 text-[#BFC3C9] hover:text-[#F5F5F5]'
                }`}
              >
                {seg.name}
              </button>
            ))}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1.5 text-xs text-[#BFC3C9] hover:text-[#F5F5F5]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Đặt lại bộ lọc
            </button>
          )}
        </div>

        {compareNotice && (
          <div className="mt-4 rounded border border-[#D97706]/50 bg-[#D97706]/10 px-4 py-2.5 text-xs text-[#F59E0B]">
            {compareNotice}
          </div>
        )}

        {/* Grid Results */}
        {carsQuery.isLoading ? (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-80 animate-pulse rounded border border-[#BFC3C9]/10 bg-[#141518]" />
            ))}
          </div>
        ) : carsQuery.data && carsQuery.data.items.length > 0 ? (
          <>
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {carsQuery.data.items.map((car) => {
                const inCompare = compareSlugs.includes(car.slug);
                return (
                  <article
                    key={car.id}
                    className="group flex flex-col justify-between rounded border border-[#BFC3C9]/14 bg-[#141518] p-6 transition hover:border-[#BFC3C9]/45"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold tracking-[0.15em] text-[#BFC3C9] uppercase">
                          {car.brandName} · {car.segmentName}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {car.has3DModel && (
                            <span className="rounded bg-[#D71920]/20 px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#F5F5F5]">
                              3D
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const res = toggleCompare(car.slug);
                              setCompareNotice(
                                res.limitReached ? 'Bạn chỉ có thể so sánh tối đa 4 mẫu xe cùng lúc.' : null,
                              );
                            }}
                            className={`rounded border p-1 transition ${
                              inCompare
                                ? 'border-[#D71920] bg-[#D71920]/20 text-[#F5F5F5]'
                                : 'border-[#BFC3C9]/20 text-[#727780] hover:text-[#F5F5F5]'
                            }`}
                            title="So sánh"
                          >
                            <GitCompareArrows className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="my-4 flex h-36 items-center justify-center rounded bg-[#0D0F13] p-4">
                        <img
                          src={car.thumbnailUrl ?? '/storage/images/poc-coupe-fallback.svg'}
                          alt={`${car.brandName} ${car.name}`}
                          className="max-h-full max-w-full object-contain transition duration-500 group-hover:scale-105"
                        />
                      </div>

                      <h2 className="font-display text-xl font-semibold text-[#F5F5F5]">
                        {car.name}
                      </h2>
                      <p className="mt-1 line-clamp-2 text-xs text-[#BFC3C9]">{car.tagline}</p>
                    </div>

                    <div className="mt-5 border-t border-[#BFC3C9]/12 pt-4">
                      <div className="flex items-end justify-between">
                        <div>
                          <p className="text-[10px] tracking-[0.12em] text-[#727780] uppercase">
                            Từ ({car.variantCount} phiên bản)
                          </p>
                          <p className="font-mono-tabular mt-0.5 text-base font-semibold text-[#F5F5F5]">
                            {formatVnd(car.startingPrice)}
                          </p>
                        </div>
                        <span className="font-mono-tabular text-xs text-[#BFC3C9]">
                          {formatPowerSpec(car.maxHorsepower)}
                        </span>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <Link
                          to={`/cars/${car.slug}`}
                          className="rounded border border-[#BFC3C9]/22 py-2 text-center text-[11px] font-semibold tracking-[0.14em] text-[#F5F5F5] uppercase hover:border-[#F5F5F5]"
                        >
                          Chi tiết
                        </Link>
                        <Link
                          to={`/configurator/${car.slug}`}
                          className="rounded bg-[#1E2025] py-2 text-center text-[11px] font-semibold tracking-[0.14em] text-[#F5F5F5] uppercase hover:bg-[#D71920]"
                        >
                          Cấu hình 3D
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Pagination */}
            {carsQuery.data.totalPages > 1 && (
              <div className="mt-10 flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={!carsQuery.data.hasPreviousPage}
                  onClick={() => updateFilter('page', String(page - 1))}
                  className="rounded border border-[#BFC3C9]/20 px-4 py-2 text-xs uppercase disabled:opacity-40"
                >
                  Trang trước
                </button>
                <span className="font-mono-tabular text-xs text-[#BFC3C9]">
                  {carsQuery.data.page} / {carsQuery.data.totalPages}
                </span>
                <button
                  type="button"
                  disabled={!carsQuery.data.hasNextPage}
                  onClick={() => updateFilter('page', String(page + 1))}
                  className="rounded border border-[#BFC3C9]/20 px-4 py-2 text-xs uppercase disabled:opacity-40"
                >
                  Trang sau
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="mt-10 rounded border border-[#BFC3C9]/14 bg-[#141518] p-12 text-center">
            <p className="text-sm text-[#BFC3C9]">Không tìm thấy mẫu xe nào phù hợp bộ lọc hiện tại.</p>
            <button
              type="button"
              onClick={clearAll}
              className="mt-4 rounded bg-[#D71920] px-5 py-2 text-xs font-semibold tracking-[0.14em] uppercase"
            >
              Xem toàn bộ dòng xe
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
