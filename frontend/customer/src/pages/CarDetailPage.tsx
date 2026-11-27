import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Gauge, GitCompareArrows, Layers, Shield, Zap } from 'lucide-react';
import { fetchCarBySlug } from '../services/apiClient';
import { useCompareStore } from '../stores/compareStore';
import { formatVnd } from '../utils/formatters';

export function CarDetailPage() {
  const { slug = 'porsche-911-carrera' } = useParams();
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const { compareSlugs, toggleCompare } = useCompareStore();

  const carQuery = useQuery({
    queryKey: ['catalog', 'detail', slug],
    queryFn: () => fetchCarBySlug(slug),
  });

  if (carQuery.isLoading) {
    return (
      <div className="mx-auto max-w-[1440px] px-6 py-16 lg:px-10">
        <div className="h-96 animate-pulse rounded border border-[#BFC3C9]/14 bg-[#141518]" />
      </div>
    );
  }

  if (carQuery.isError || !carQuery.data) {
    return (
      <div className="mx-auto max-w-[1440px] px-6 py-20 text-center lg:px-10">
        <p className="text-base text-[#BFC3C9]">Không tìm thấy thông tin mẫu xe này.</p>
        <Link to="/cars" className="mt-4 inline-block text-xs text-[#D71920] uppercase">
          ← Quay lại danh mục
        </Link>
      </div>
    );
  }

  const car = carQuery.data;
  const activeVariant =
    car.variants.find((v) => v.id === selectedVariantId) ??
    car.variants.find((v) => v.isDefaultVariant) ??
    car.variants[0];
  const inCompare = compareSlugs.includes(car.slug);

  return (
    <div className="min-h-screen bg-[#08090B] text-[#F5F5F5]">
      <div className="mx-auto max-w-[1440px] px-6 py-10 lg:px-10">
        <Link
          to="/cars"
          className="inline-flex items-center gap-2 text-xs tracking-[0.14em] text-[#BFC3C9] uppercase transition hover:text-[#F5F5F5]"
        >
          <ArrowLeft className="h-4 w-4" /> Danh mục dòng xe
        </Link>

        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Visual Studio Showcase */}
          <div className="lg:col-span-7">
            <div className="rounded border border-[#BFC3C9]/16 bg-[#141518] p-8">
              <div className="flex items-center justify-between text-[11px] tracking-[0.18em] text-[#727780] uppercase">
                <span>{car.brandName} · {car.segmentName} · {car.launchYear}</span>
                {activeVariant?.has3DAsset && (
                  <span className="rounded bg-[#D71920]/20 px-2.5 py-0.5 font-mono-tabular text-[#F5F5F5]">
                    HỖ TRỢ 3D STUDIO
                  </span>
                )}
              </div>
              <div className="my-8 flex h-72 items-center justify-center rounded bg-[#0D0F13] p-6 sm:h-96">
                <img
                  src={car.images[0] ?? '/storage/images/poc-coupe-fallback.svg'}
                  alt={`${car.brandName} ${car.name}`}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              {car.isIllustrativeData && (
                <p className="text-[11px] text-[#727780]">
                  * Dữ liệu giá bán & thông số mang tính minh họa phục vụ trải nghiệm showroom kỹ thuật số.
                </p>
              )}
            </div>
          </div>

          {/* Variant Selector & Primary CTA */}
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold tracking-[0.22em] text-[#D71920] uppercase">
              {car.brandName} · {car.bodyTypeName}
            </p>
            <h1 className="font-display mt-2 text-4xl font-semibold text-[#F5F5F5]">
              {car.name}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#BFC3C9]">{car.description}</p>

            {/* Variant Pills */}
            <div className="mt-7">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#727780] uppercase">
                Chọn phiên bản ({car.variants.length})
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2.5">
                {car.variants.map((v) => {
                  const selected = activeVariant?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`flex items-center justify-between rounded border p-4 text-left transition ${
                        selected
                          ? 'border-[#D71920] bg-[#1E2025]'
                          : 'border-[#BFC3C9]/15 bg-[#141518] hover:border-[#BFC3C9]/40'
                      }`}
                    >
                      <div>
                        <p className="font-display text-base font-semibold text-[#F5F5F5]">
                          {v.name}
                        </p>
                        <p className="mt-0.5 text-xs text-[#BFC3C9]">
                          {v.fuelBadge} · {v.drivetrain} · {v.transmission}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono-tabular text-sm font-semibold text-[#F5F5F5]">
                          {formatVnd(v.basePrice)}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-[#727780]">
                          {v.horsepower} HP
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pricing & CTAs */}
            {activeVariant && (
              <div className="mt-7 rounded border border-[#BFC3C9]/16 bg-[#141518] p-5">
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-[10px] tracking-[0.16em] text-[#727780] uppercase">
                      Giá cơ bản phiên bản {activeVariant.name}
                    </p>
                    <p className="font-mono-tabular mt-1 text-2xl font-semibold text-[#F5F5F5]">
                      {formatVnd(activeVariant.basePrice)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] tracking-[0.14em] text-[#727780] uppercase">
                      Đặt cọc dự kiến
                    </p>
                    <p className="font-mono-tabular mt-1 text-sm text-[#BFC3C9]">
                      {formatVnd(activeVariant.depositAmount)}
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                  <Link
                    to={`/configurator/${car.slug}?variant=${activeVariant.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded bg-[#D71920] px-5 py-3.5 text-xs font-semibold tracking-[0.16em] text-[#F5F5F5] uppercase transition hover:bg-[#b8141a]"
                  >
                    <Layers className="h-4 w-4" />
                    Tùy biến trong Showroom 3D
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleCompare(car.slug)}
                    className={`inline-flex items-center justify-center gap-2 rounded border px-4 py-3.5 text-xs font-semibold tracking-[0.14em] uppercase transition ${
                      inCompare
                        ? 'border-[#D71920] bg-[#D71920]/20 text-[#F5F5F5]'
                        : 'border-[#BFC3C9]/25 text-[#BFC3C9] hover:border-[#F5F5F5] hover:text-[#F5F5F5]'
                    }`}
                  >
                    <GitCompareArrows className="h-4 w-4" />
                    {inCompare ? 'Đã chọn so sánh' : 'So sánh'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Performance Telemetry Strip */}
        {activeVariant && (
          <section className="mt-14">
            <h2 className="text-xs font-semibold tracking-[0.2em] text-[#727780] uppercase">
              Thông số Hiệu năng · {activeVariant.name}
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
              {[
                { icon: Zap, label: 'Công suất cực đại', value: `${activeVariant.horsepower} HP` },
                { icon: Gauge, label: 'Mô-men xoắn cực đại', value: `${activeVariant.torqueNm} Nm` },
                {
                  icon: Gauge,
                  label: 'Tăng tốc 0–100 km/h',
                  value: activeVariant.accelerationZeroToHundred ? `${activeVariant.accelerationZeroToHundred} giây` : '—',
                },
                {
                  icon: Shield,
                  label: 'Vận tốc tối đa',
                  value: activeVariant.topSpeedKmh ? `${activeVariant.topSpeedKmh} km/h` : '—',
                },
              ].map((spec) => (
                <div key={spec.label} className="rounded border border-[#BFC3C9]/14 bg-[#141518] p-5">
                  <spec.icon className="h-4 w-4 text-[#D71920]" />
                  <p className="mt-3 text-[11px] tracking-[0.14em] text-[#727780] uppercase">
                    {spec.label}
                  </p>
                  <p className="font-mono-tabular mt-1.5 text-2xl font-semibold text-[#F5F5F5]">
                    {spec.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 rounded border border-[#BFC3C9]/14 bg-[#141518] p-6 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-[11px] text-[#727780] uppercase">Động cơ / Nhiên liệu</p>
                <p className="mt-1 text-sm text-[#F5F5F5]">{activeVariant.fuelTypeName}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#727780] uppercase">Hệ dẫn động</p>
                <p className="mt-1 text-sm text-[#F5F5F5]">{activeVariant.drivetrain}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#727780] uppercase">Hộp số</p>
                <p className="mt-1 text-sm text-[#F5F5F5]">{activeVariant.transmission}</p>
              </div>
              <div>
                <p className="text-[11px] text-[#727780] uppercase">Cấu hình ghế / cửa</p>
                <p className="mt-1 text-sm text-[#F5F5F5]">
                  {activeVariant.seats} chỗ · {activeVariant.doors} cửa
                </p>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
