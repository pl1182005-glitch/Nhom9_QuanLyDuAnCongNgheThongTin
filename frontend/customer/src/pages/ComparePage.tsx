import { Link } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { fetchCarBySlug } from '../services/apiClient';
import { useCompareStore } from '../stores/compareStore';
import { formatVnd } from '../utils/formatters';

export function ComparePage() {
  const { compareSlugs, removeCompare, clearCompare } = useCompareStore();

  const carQueries = useQueries({
    queries: compareSlugs.map((slug) => ({
      queryKey: ['catalog', 'detail', slug],
      queryFn: () => fetchCarBySlug(slug),
    })),
  });

  const isLoading = carQueries.some((q) => q.isLoading);
  const failedCount = carQueries.filter((q) => q.isError).length;
  const loadedCars = carQueries.map((q) => q.data).filter((c): c is NonNullable<typeof c> => Boolean(c));

  return (
    <div className="min-h-screen bg-[#08090B] text-[#F5F5F5]">
      <div className="mx-auto max-w-[1440px] px-6 py-12 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#BFC3C9]/14 pb-7">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D71920] uppercase">
              AUTO360 Telemetry Comparison
            </p>
            <h1 className="font-display mt-2 text-3xl font-semibold text-[#F5F5F5]">
              So sánh Dòng xe (Tối đa 4 xe)
            </h1>
          </div>
          {compareSlugs.length > 0 && (
            <button
              type="button"
              onClick={clearCompare}
              className="rounded border border-[#BFC3C9]/25 px-4 py-2 text-xs text-[#BFC3C9] uppercase hover:text-[#F5F5F5]"
            >
              Xóa danh sách so sánh
            </button>
          )}
        </div>

        {compareSlugs.length === 0 ? (
          <div className="mt-12 rounded border border-[#BFC3C9]/14 bg-[#141518] p-12 text-center">
            <p className="text-sm text-[#BFC3C9]">Chưa có mẫu xe nào trong danh sách so sánh.</p>
            <Link
              to="/cars"
              className="mt-4 inline-block rounded bg-[#D71920] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] uppercase"
            >
              Chọn xe từ danh mục
            </Link>
          </div>
        ) : isLoading && loadedCars.length === 0 ? (
          <div className="mt-8 h-80 animate-pulse rounded border border-[#BFC3C9]/14 bg-[#141518]" />
        ) : (
          <>
            {failedCount > 0 && (
              <div className="mt-4 rounded border border-[#D97706]/50 bg-[#D97706]/10 px-4 py-2.5 text-xs text-[#F59E0B]">
                Không thể tải thông số của {failedCount} mẫu xe trong danh sách so sánh.
              </div>
            )}
            <div className="mt-8 overflow-x-auto rounded border border-[#BFC3C9]/14 bg-[#141518]">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#BFC3C9]/14 bg-[#0D0F13]">
                  <th className="w-48 p-5 text-[11px] tracking-[0.16em] text-[#727780] uppercase">
                    Tiêu chí so sánh
                  </th>
                  {loadedCars.map((car) => (
                    <th key={car.id} className="p-5 align-top">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[10px] tracking-[0.16em] text-[#D71920] uppercase">
                            {car.brandName}
                          </p>
                          <Link
                            to={`/cars/${car.slug}`}
                            className="font-display mt-1 block text-lg font-semibold text-[#F5F5F5] hover:underline"
                          >
                            {car.name}
                          </Link>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCompare(car.slug)}
                          className="text-[#727780] hover:text-[#D71920]"
                          title="Xóa khỏi so sánh"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <Link
                        to={`/configurator/${car.slug}`}
                        className="mt-3 inline-block rounded bg-[#1E2025] px-3 py-1.5 text-[10px] font-semibold tracking-[0.14em] text-[#F5F5F5] uppercase hover:bg-[#D71920]"
                      >
                        Cấu hình 3D →
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BFC3C9]/10">
                {[
                  {
                    label: 'Phiên bản chuẩn',
                    render: (c: (typeof loadedCars)[number]) =>
                      (c.variants.find((v) => v.isDefaultVariant) ?? c.variants[0])?.name ?? '—',
                  },
                  {
                    label: 'Giá cơ bản (minh họa)',
                    render: (c: (typeof loadedCars)[number]) =>
                      formatVnd((c.variants.find((v) => v.isDefaultVariant) ?? c.variants[0])?.basePrice ?? 0),
                  },
                  {
                    label: 'Công suất cực đại',
                    render: (c: (typeof loadedCars)[number]) =>
                      `${(c.variants.find((v) => v.isDefaultVariant) ?? c.variants[0])?.horsepower ?? 0} HP`,
                  },
                  {
                    label: 'Mô-men xoắn',
                    render: (c: (typeof loadedCars)[number]) =>
                      `${(c.variants.find((v) => v.isDefaultVariant) ?? c.variants[0])?.torqueNm ?? 0} Nm`,
                  },
                  {
                    label: 'Tăng tốc 0–100 km/h',
                    render: (c: (typeof loadedCars)[number]) => {
                      const accel = (c.variants.find((v) => v.isDefaultVariant) ?? c.variants[0])?.accelerationZeroToHundred;
                      return accel ? `${accel} giây` : '—';
                    },
                  },
                  {
                    label: 'Tốc độ tối đa',
                    render: (c: (typeof loadedCars)[number]) => {
                      const speed = (c.variants.find((v) => v.isDefaultVariant) ?? c.variants[0])?.topSpeedKmh;
                      return speed ? `${speed} km/h` : '—';
                    },
                  },
                  {
                    label: 'Hệ dẫn động',
                    render: (c: (typeof loadedCars)[number]) =>
                      (c.variants.find((v) => v.isDefaultVariant) ?? c.variants[0])?.drivetrain ?? '—',
                  },
                  {
                    label: 'Hộp số',
                    render: (c: (typeof loadedCars)[number]) =>
                      (c.variants.find((v) => v.isDefaultVariant) ?? c.variants[0])?.transmission ?? '—',
                  },
                  {
                    label: 'Kiểu dáng / Phân khúc',
                    render: (c: (typeof loadedCars)[number]) => `${c.bodyTypeName} · ${c.segmentName}`,
                  },
                ].map((row) => (
                  <tr key={row.label} className="hover:bg-[#1E2025]/40">
                    <td className="p-4 font-medium text-[#BFC3C9]">{row.label}</td>
                    {loadedCars.map((car) => (
                      <td key={car.id} className="font-mono-tabular p-4 text-[#F5F5F5]">
                        {row.render(car)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
