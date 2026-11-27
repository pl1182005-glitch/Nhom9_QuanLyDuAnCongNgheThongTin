import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import gsap from 'gsap';
import { ArrowRight, GitCompareArrows, Layers, ShieldCheck, Sparkles } from 'lucide-react';
import { fetchBrands, fetchCatalogSummary, fetchFeaturedCars } from '../services/apiClient';
import { useCompareStore } from '../stores/compareStore';
import { formatPowerSpec, formatVnd } from '../utils/formatters';

export function HomePage() {
  const heroRef = useRef<HTMLDivElement | null>(null);
  const { compareSlugs, toggleCompare } = useCompareStore();

  const summaryQuery = useQuery({ queryKey: ['catalog', 'summary'], queryFn: fetchCatalogSummary });
  const brandsQuery = useQuery({ queryKey: ['catalog', 'brands'], queryFn: fetchBrands });
  const featuredQuery = useQuery({ queryKey: ['catalog', 'featured'], queryFn: fetchFeaturedCars });

  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.from('.hero-stagger', {
          y: 26,
          opacity: 0,
          duration: 0.7,
          ease: 'power3.out',
          stagger: 0.1,
        });
      }, heroRef);
      return () => ctx.revert();
    });
    return () => mm.revert();
  }, []);

  return (
    <div className="bg-[#08090B] text-[#F5F5F5]">
      {/* Cinematic Luxury Hero */}
      <section
        ref={heroRef}
        className="relative overflow-hidden border-b border-[#BFC3C9]/14 bg-gradient-to-b from-[#111318] via-[#08090B] to-[#08090B]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 right-0 h-[560px] w-[560px] rounded-full bg-[#D71920]/10 blur-[140px]"
        />
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-12 px-6 py-20 lg:grid-cols-12 lg:px-10 lg:py-28">
          <div className="lg:col-span-7">
            <p className="hero-stagger text-xs font-semibold tracking-[0.26em] text-[#D71920] uppercase">
              AUTO360 · Virtual Car Studio
            </p>
            <h1 className="hero-stagger font-display mt-5 text-4xl font-semibold leading-[1.08] tracking-tight text-[#F5F5F5] sm:text-6xl">
              Configure Your Dream Car.
            </h1>
            <p className="hero-stagger mt-6 max-w-2xl text-base leading-relaxed text-[#BFC3C9]">
              Khám phá không gian trưng bày ô tô kỹ thuật số đa thương hiệu đẳng cấp. Tương tác
              trực tiếp với mô hình 3D PBR thời gian thực, tùy biến màu sơn, mâm xe, nội thất da
              Nappa và nhận báo giá tự động chuẩn xác từ hệ thống.
            </p>
            <div className="hero-stagger mt-9 flex flex-wrap items-center gap-4">
              <Link
                to="/configurator/porsche-911-carrera"
                className="inline-flex items-center gap-2.5 rounded bg-[#D71920] px-6 py-3.5 text-xs font-semibold tracking-[0.18em] text-[#F5F5F5] uppercase transition hover:bg-[#b8141a]"
              >
                <Layers className="h-4 w-4" />
                Mở Showroom 3D
              </Link>
              <Link
                to="/cars"
                className="inline-flex items-center gap-2.5 rounded border border-[#BFC3C9]/30 px-6 py-3.5 text-xs font-semibold tracking-[0.18em] text-[#F5F5F5] uppercase transition hover:border-[#F5F5F5]"
              >
                Khám phá 24 Dòng xe
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="hero-stagger lg:col-span-5">
            <div className="relative overflow-hidden rounded border border-[#BFC3C9]/18 bg-[#141518] p-6">
              <div className="flex items-center justify-between text-[11px] tracking-[0.18em] text-[#727780] uppercase">
                <span>Spotlight · 3D PBR Studio</span>
                <span className="font-mono-tabular text-[#D71920]">REAL-TIME GLB</span>
              </div>
              <img
                src="/storage/images/poc-coupe-fallback.svg"
                alt="AUTO360 3D Virtual Car Studio Preview"
                className="my-5 h-52 w-full object-contain"
              />
              <div className="flex items-center justify-between border-t border-[#BFC3C9]/12 pt-4">
                <div>
                  <p className="font-display text-lg font-semibold text-[#F5F5F5]">
                    Porsche 911 Carrera GTS
                  </p>
                  <p className="font-mono-tabular text-xs text-[#BFC3C9]">
                    541 HP · 0–100 km/h trong 3.0s · 6 tùy chọn sơn PBR
                  </p>
                </div>
                <Link
                  to="/configurator/porsche-911-carrera"
                  className="rounded border border-[#D71920]/60 px-3 py-2 text-[11px] font-semibold tracking-[0.14em] text-[#F5F5F5] uppercase transition hover:bg-[#D71920]"
                >
                  Tùy biến
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Metrics Strip */}
      <section className="border-b border-[#BFC3C9]/12 bg-[#0D0F13]">
        <div className="mx-auto grid max-w-[1440px] grid-cols-2 gap-4 px-6 py-8 sm:grid-cols-4 lg:px-10">
          {summaryQuery.isError ? (
            <div className="col-span-full rounded border border-[#D71920]/40 bg-[#D71920]/10 p-4 text-xs text-[#F5F5F5]">
              Chưa kết nối được AUTO360 API Gateway (<code className="font-mono-tabular">http://localhost:5000</code>).
              Hãy khởi chạy Gateway, Identity, Catalog và Configurator Service.
            </div>
          ) : (
            [
              { label: 'Thương hiệu đối tác', value: summaryQuery.data?.brands ?? '—' },
              { label: 'Mẫu xe đang mở bán', value: summaryQuery.data?.carModels ?? '—' },
              { label: 'Phiên bản hiệu năng', value: summaryQuery.data?.carVariants ?? '—' },
              { label: 'Model 3D Studio', value: summaryQuery.data?.assets3D ?? '—' },
            ].map((item) => (
              <div key={item.label} className="border-l border-[#BFC3C9]/15 pl-4">
                <p className="text-[10px] tracking-[0.18em] text-[#727780] uppercase">{item.label}</p>
                <p className="font-mono-tabular mt-1.5 text-2xl font-semibold text-[#F5F5F5]">
                  {item.value}
                </p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Featured Masterpieces */}
      <section className="mx-auto max-w-[1440px] px-6 py-20 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D71920] uppercase">
              Curated Selection
            </p>
            <h2 className="font-display mt-2 text-3xl font-semibold text-[#F5F5F5]">
              Tuyệt tác Nổi bật
            </h2>
          </div>
          <Link
            to="/cars"
            className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#BFC3C9] uppercase transition hover:text-[#F5F5F5]"
          >
            Xem toàn bộ danh mục <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {featuredQuery.isLoading
            ? Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="h-80 animate-pulse rounded border border-[#BFC3C9]/10 bg-[#141518]" />
              ))
            : featuredQuery.data?.items.map((car) => {
                const inCompare = compareSlugs.includes(car.slug);
                return (
                  <article
                    key={car.id}
                    className="group flex flex-col justify-between rounded border border-[#BFC3C9]/14 bg-[#141518] p-6 transition hover:border-[#BFC3C9]/40"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold tracking-[0.16em] text-[#BFC3C9] uppercase">
                          {car.brandName} · {car.bodyTypeName}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {car.has3DModel && (
                            <span className="rounded bg-[#D71920]/20 px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#F5F5F5]">
                              3D STUDIO
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleCompare(car.slug)}
                            title={inCompare ? 'Bỏ khỏi so sánh' : 'Thêm vào so sánh'}
                            className={`rounded border p-1 transition ${
                              inCompare
                                ? 'border-[#D71920] bg-[#D71920]/20 text-[#F5F5F5]'
                                : 'border-[#BFC3C9]/20 text-[#727780] hover:text-[#F5F5F5]'
                            }`}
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

                      <h3 className="font-display text-2xl font-semibold text-[#F5F5F5]">
                        {car.name}
                      </h3>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#BFC3C9]">
                        {car.tagline}
                      </p>
                    </div>

                    <div className="mt-6 border-t border-[#BFC3C9]/12 pt-4">
                      <div className="flex items-end justify-between">
                        <div>
                          <p className="text-[10px] tracking-[0.14em] text-[#727780] uppercase">
                            Giá khởi điểm (minh họa)
                          </p>
                          <p className="font-mono-tabular mt-1 text-lg font-semibold text-[#F5F5F5]">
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
                          className="rounded border border-[#BFC3C9]/22 py-2 text-center text-[11px] font-semibold tracking-[0.14em] text-[#F5F5F5] uppercase transition hover:border-[#F5F5F5]"
                        >
                          Chi tiết
                        </Link>
                        <Link
                          to={`/configurator/${car.slug}`}
                          className="rounded bg-[#1E2025] py-2 text-center text-[11px] font-semibold tracking-[0.14em] text-[#F5F5F5] uppercase transition hover:bg-[#D71920]"
                        >
                          Cấu hình 3D
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
        </div>
      </section>

      {/* 8 Brands Grid */}
      <section className="border-y border-[#BFC3C9]/12 bg-[#0D0F13]">
        <div className="mx-auto max-w-[1440px] px-6 py-20 lg:px-10">
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D71920] uppercase">
            Multi-Brand House
          </p>
          <h2 className="font-display mt-2 text-3xl font-semibold text-[#F5F5F5]">
            Thương hiệu tại AUTO360
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {brandsQuery.data?.map((brand) => (
              <Link
                key={brand.id}
                to={`/cars?brand=${brand.slug}`}
                className="group rounded border border-[#BFC3C9]/14 bg-[#141518] p-6 transition hover:border-[#D71920]/70"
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
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Engineering Pillars */}
      <section className="mx-auto max-w-[1440px] px-6 py-20 lg:px-10">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            {
              icon: Sparkles,
              title: 'Dựng hình 3D PBR Thực thụ',
              desc: 'Chuyển màu sơn Glossy, Metallic, Matte và Pearl mượt mà từng khung hình mà không cần tải lại mô hình GLB.',
            },
            {
              icon: ShieldCheck,
              title: 'Động cơ Tương thích & Định giá Server-Side',
              desc: 'Mọi xung đột gói trang bị, tùy chọn bắt buộc và mức tiết kiệm gói đều được xác thực trực tiếp trên máy chủ Configurator.',
            },
            {
              icon: Layers,
              title: 'Lưu Garage & Chia sẻ Mã ShareCode',
              desc: 'Lưu cấu hình yêu thích vào tài khoản AUTO360 ID hoặc gửi mã A360-XXXXXXXX để mở lại đúng trạng thái 3D trên mọi thiết bị.',
            },
          ].map((pillar) => (
            <div key={pillar.title} className="rounded border border-[#BFC3C9]/14 bg-[#141518] p-7">
              <pillar.icon className="h-5 w-5 text-[#D71920]" />
              <h3 className="font-display mt-4 text-lg font-semibold text-[#F5F5F5]">
                {pillar.title}
              </h3>
              <p className="mt-2.5 text-xs leading-relaxed text-[#BFC3C9]">{pillar.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
