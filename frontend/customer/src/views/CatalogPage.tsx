'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowDownUp, Calendar, ChevronLeft, ChevronRight, GitCompareArrows, Layers, Search, SlidersHorizontal, X } from 'lucide-react';
import { EmptyPanel, ErrorPanel, VehicleStudioVisual } from '../components/ui/ShowroomPrimitives';
import { CompareTray } from '../components/compare/CompareTray';
import { resolveBrandLogoUrl } from '../lib/brandArtwork';
import { fetchBrands, fetchCatalogLookups, fetchCars } from '../services/apiClient';
import { useCompareStore } from '../stores/compareStore';
import { formatVnd } from '../utils/formatters';
import styles from './VehiclePages.module.css';

const PRICE_BANDS = [
  { label: 'Dưới 1 tỷ ₫', minPrice: '', maxPrice: '999999999' },
  { label: '1 – dưới 2 tỷ ₫', minPrice: '1000000000', maxPrice: '1999999999' },
  { label: '2 – dưới 4 tỷ ₫', minPrice: '2000000000', maxPrice: '3999999999' },
  { label: '4 – dưới 7 tỷ ₫', minPrice: '4000000000', maxPrice: '6999999999' },
  { label: '7 – dưới 15 tỷ ₫', minPrice: '7000000000', maxPrice: '14999999999' },
  { label: 'Từ 15 tỷ ₫', minPrice: '15000000000', maxPrice: '' },
];

const SORT_OPTIONS = [
  { label: 'Mặc định', value: '' },
  { label: 'Giá thấp đến cao', value: 'price_asc' },
  { label: 'Giá cao đến thấp', value: 'price_desc' },
  { label: 'Công suất cao nhất', value: 'hp_desc' },
];

function readPrice(value: string) {
  if (!value) return undefined;
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 ? price : undefined;
}

export function CatalogPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { compareSlugs, toggleCompare } = useCompareStore();
  const [feedbackNotice, setFeedbackNotice] = useState<{
    text: string;
    tone: 'info' | 'warning';
    seq: number;
  } | null>(null);
  const [noticeVisible, setNoticeVisible] = useState(false);
  const [openPanel, setOpenPanel] = useState<'filter' | 'sort' | null>(null);
  const [featuredSlug, setFeaturedSlug] = useState('');
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const sortTrigger = useRef<HTMLButtonElement>(null);
  const controlPanel = useRef<HTMLFormElement>(null);
  const brandRail = useRef<HTMLDivElement>(null);
  const vehicleRail = useRef<HTMLDivElement>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const noticeExitTimerRef = useRef<number | null>(null);

  const q = searchParams.get('q') ?? '';
  const [searchInput, setSearchInput] = useState(q);
  const brand = searchParams.get('brand') ?? '';
  const segment = searchParams.get('segment') ?? '';
  const bodyType = searchParams.get('bodyType') ?? '';
  const fuelType = searchParams.get('fuelType') ?? '';
  const sort = searchParams.get('sort') ?? '';
  const minPrice = searchParams.get('minPrice') ?? '';
  const maxPrice = searchParams.get('maxPrice') ?? '';
  const page = Math.max(1, Math.floor(Number(searchParams.get('page') ?? '1')) || 1);
  const priceBand = PRICE_BANDS.find((band) => band.minPrice === minPrice && band.maxPrice === maxPrice);

  function updateParams(changes: Record<string, string>, replace = false) {
    const next = new URLSearchParams(searchParams.toString());
    Object.entries(changes).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    if (!Object.hasOwn(changes, 'page')) next.delete('page');
    const path = next.size ? '/cars?' + next.toString() : '/cars';
    if (replace) router.replace(path, { scroll: false });
    else router.push(path, { scroll: false });
  }

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      if (noticeExitTimerRef.current !== null) window.clearTimeout(noticeExitTimerRef.current);
    };
  }, []);

  function dismissNotice() {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    if (noticeExitTimerRef.current !== null) {
      window.clearTimeout(noticeExitTimerRef.current);
      noticeExitTimerRef.current = null;
    }
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setNoticeVisible(false);
      setFeedbackNotice(null);
      return;
    }
    setNoticeVisible(false);
    noticeExitTimerRef.current = window.setTimeout(() => {
      noticeExitTimerRef.current = null;
      setFeedbackNotice(null);
    }, 180);
  }

  function showNotice(text: string, tone: 'info' | 'warning' = 'info') {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    if (noticeExitTimerRef.current !== null) {
      window.clearTimeout(noticeExitTimerRef.current);
      noticeExitTimerRef.current = null;
    }
    setFeedbackNotice((prev) => ({ text, tone, seq: (prev?.seq ?? 0) + 1 }));
    setNoticeVisible(true);
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      dismissNotice();
    }, 2800);
  }

  useEffect(() => setSearchInput(q), [q]);

  useEffect(() => {
    if (searchInput.trim() === q) return;
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams.toString());
      const term = searchInput.trim();
      if (term) next.set('q', term);
      else next.delete('q');
      next.delete('page');
      router.replace(next.size ? '/cars?' + next.toString() : '/cars', { scroll: false });
    }, 280);
    return () => window.clearTimeout(timer);
  }, [q, searchInput, searchParams, router]);

  useEffect(() => {
    if (!openPanel) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !controlPanel.current?.contains(event.target)) {
        setOpenPanel(null);
      }
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      const trigger = openPanel === 'filter' ? filterTrigger : sortTrigger;
      setOpenPanel(null);
      trigger.current?.focus();
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', onEscape);
    };
  }, [openPanel]);

  const brandsQuery = useQuery({ queryKey: ['catalog', 'brands'], queryFn: fetchBrands });
  const lookupsQuery = useQuery({ queryKey: ['catalog', 'lookups'], queryFn: fetchCatalogLookups });
  const carsQuery = useQuery({
    queryKey: ['catalog', 'cars', { q, brand, segment, bodyType, fuelType, sort, minPrice, maxPrice, page }],
    queryFn: () => fetchCars({
      q: q || undefined,
      brand: brand || undefined,
      segment: segment || undefined,
      bodyType: bodyType || undefined,
      fuelType: fuelType || undefined,
      sort: sort || undefined,
      minPrice: readPrice(minPrice),
      maxPrice: readPrice(maxPrice),
      page,
      pageSize: 8,
    }),
    placeholderData: keepPreviousData,
  });

  const cars = carsQuery.data?.items ?? [];
  const activeBrand = brandsQuery.data?.find((item) => item.slug === brand);
  const activeCar = cars.find((car) => car.slug === featuredSlug) ?? cars[Math.min(1, cars.length - 1)];
  const filters = [
    { key: 'segment', label: 'Phân khúc', value: segment, items: lookupsQuery.data?.segments },
    { key: 'bodyType', label: 'Dáng xe', value: bodyType, items: lookupsQuery.data?.bodyTypes },
    { key: 'fuelType', label: 'Nhiên liệu', value: fuelType, items: lookupsQuery.data?.fuelTypes },
  ];
  const filtered = Boolean(q || brand || segment || bodyType || fuelType || sort || minPrice || maxPrice);
  const filterCount = [segment, bodyType, fuelType, minPrice || maxPrice].filter(Boolean).length;

  function clearFilters() {
    setSearchInput('');
    setOpenPanel(null);
    router.push('/cars', { scroll: false });
    showNotice('Đã xóa toàn bộ bộ lọc');
  }

  function moveRail(rail: HTMLDivElement | null, direction: number) {
    rail?.scrollBy({ left: direction * rail.clientWidth });
  }

  return (
    <div
      className={styles.scene}
      data-has-compare-tray={compareSlugs.length > 0 ? 'true' : undefined}
    >
      <section className={styles.panel} aria-label="Danh mục xe AUTO360">
        <nav className={styles.crumbs} aria-label="Đường dẫn">
          <Link href="/">Trang chủ</Link>
          <span aria-current="page">Kho xe</span>
        </nav>

        <div className={styles.inventory}>
          <header className={styles.pageHeading}>
            <div className={styles.headingTitle}>
              {activeBrand && (() => {
                const headingLogo = resolveBrandLogoUrl(activeBrand.slug, activeBrand.logoUrl);
                return headingLogo ? <img className={styles.headingLogo} src={headingLogo} alt="" /> : null;
              })()}
              <div>
                <h1>Kho xe{activeBrand ? ' ' + activeBrand.name : ''}</h1>
                <p role="status">{carsQuery.isLoading ? 'Đang tải danh mục xe…' : carsQuery.isError ? '' : (carsQuery.data?.totalCount ?? 0) + ' mẫu xe'}</p>
              </div>
            </div>
            <Link href="/compare" className={styles.button}>
              <GitCompareArrows aria-hidden="true" />
              So sánh ({compareSlugs.length})
            </Link>
          </header>

          <form
            ref={controlPanel}
            className={styles.catalogControls}
            role="search"
            aria-label="Tìm và lọc xe"
            onSubmit={(event) => {
              event.preventDefault();
              updateParams({ q: searchInput.trim() });
            }}
          >
            <div className={styles.catalogToolbar}>
              <label className={styles.catalogSearch}>
                <Search aria-hidden="true" />
                <span className="sr-only">Tìm xe</span>
                <input
                  type="search"
                  placeholder={activeBrand ? 'Tìm mẫu xe' : 'Tìm xe'}
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                />
              </label>
              <button
                ref={filterTrigger}
                type="button"
                aria-expanded={openPanel === 'filter'}
                aria-controls="catalog-filters"
                data-selected={filterCount > 0}
                onClick={() => setOpenPanel(openPanel === 'filter' ? null : 'filter')}
              >
                <SlidersHorizontal aria-hidden="true" /> Bộ lọc{filterCount ? ' (' + filterCount + ')' : ''}
              </button>
              <button
                ref={sortTrigger}
                type="button"
                aria-expanded={openPanel === 'sort'}
                aria-controls="catalog-sort"
                data-selected={Boolean(sort)}
                onClick={() => setOpenPanel(openPanel === 'sort' ? null : 'sort')}
              >
                <ArrowDownUp aria-hidden="true" /> Sắp xếp
              </button>
            </div>

            <div
              id="catalog-filters"
              className={styles.filterPanel}
              role="group"
              aria-label="Bộ lọc xe"
              aria-hidden={openPanel !== 'filter'}
              inert={openPanel !== 'filter'}
            >
              <label>
                Mức giá
                <select
                  value={priceBand?.label ?? (minPrice || maxPrice ? 'custom' : '')}
                  onChange={(event) => {
                    const band = PRICE_BANDS.find((item) => item.label === event.target.value);
                    updateParams({ minPrice: band?.minPrice ?? '', maxPrice: band?.maxPrice ?? '' });
                    showNotice(band ? `Đã lọc mức giá: ${band.label}` : 'Đã bỏ lọc mức giá');
                  }}
                >
                  <option value="">Tất cả</option>
                  {!priceBand && (minPrice || maxPrice) && <option value="custom">Mức giá từ liên kết</option>}
                  {PRICE_BANDS.map((item) => <option key={item.label} value={item.label}>{item.label}</option>)}
                </select>
              </label>
              {filters.map((filter) => (
                <label key={filter.key}>
                  {filter.label}
                  <select
                    value={filter.value}
                    onChange={(event) => {
                      const nextValue = event.target.value;
                      const selectedItem = filter.items?.find((item) => item.slug === nextValue);
                      updateParams({ [filter.key]: nextValue });
                      showNotice(
                        selectedItem
                          ? `Đã lọc ${filter.label.toLowerCase()}: ${selectedItem.name}`
                          : `Đã bỏ lọc ${filter.label.toLowerCase()}`,
                      );
                    }}
                  >
                    <option value="">Tất cả</option>
                    {filter.items?.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                  </select>
                </label>
              ))}
              {lookupsQuery.isError && (
                <button type="button" className={styles.button} onClick={() => void lookupsQuery.refetch()}>
                  Tải lại tùy chọn lọc
                </button>
              )}
              {filtered && (
                <button type="button" className={styles.button} onClick={clearFilters}>Xóa bộ lọc</button>
              )}
            </div>

            <div
              id="catalog-sort"
              className={styles.sortPanel}
              role="group"
              aria-label="Sắp xếp xe"
              aria-hidden={openPanel !== 'sort'}
              inert={openPanel !== 'sort'}
            >
              {SORT_OPTIONS.map((item) => (
                <label key={item.value}>
                  <input
                    type="radio"
                    name="catalog-sort"
                    checked={sort === item.value}
                    onChange={() => {
                      updateParams({ sort: item.value });
                      setOpenPanel(null);
                      sortTrigger.current?.focus();
                      showNotice(`Sắp xếp: ${item.label}`);
                    }}
                  />
                  {item.label}
                </label>
              ))}
            </div>
          </form>

          {brandsQuery.data && brandsQuery.data.length > 0 && (
            <section className={styles.brandPicker} aria-label="Chọn hãng xe">
              <button className={styles.iconButton} type="button" aria-label="Hãng xe trước" onClick={() => moveRail(brandRail.current, -1)}><ChevronLeft aria-hidden="true" /></button>
              <div ref={brandRail} className={styles.brandRail}>
                <button
                  type="button"
                  aria-pressed={!brand}
                  onClick={() => {
                    updateParams({ brand: '' });
                    if (brand) showNotice('Đang hiển thị tất cả hãng xe');
                  }}
                >
                  Tất cả hãng
                </button>
                {brandsQuery.data.map((item) => {
                  const brandLogo = resolveBrandLogoUrl(item.slug, item.logoUrl);
                  return (
                    <button
                      key={item.slug}
                      type="button"
                      aria-pressed={item.slug === brand}
                      onClick={() => {
                        updateParams({ brand: item.slug });
                        showNotice(`Đã chọn hãng ${item.name}`);
                      }}
                    >
                      {brandLogo && <img src={brandLogo} alt="" />}
                      {item.name}
                    </button>
                  );
                })}
              </div>
              <button className={styles.iconButton} type="button" aria-label="Hãng xe tiếp theo" onClick={() => moveRail(brandRail.current, 1)}><ChevronRight aria-hidden="true" /></button>
            </section>
          )}
          {brandsQuery.isError && (
            <button type="button" className={styles.button} onClick={() => void brandsQuery.refetch()}>
              Tải lại hãng xe
            </button>
          )}

          <div className={styles.noticeSlot} role="status" aria-live="polite" aria-atomic="true">
            {feedbackNotice && (
              <div
                key={feedbackNotice.seq}
                className={styles.notice}
                data-tone={feedbackNotice.tone}
                data-state={noticeVisible ? 'open' : 'closing'}
              >
                <span>{feedbackNotice.text}</span>
                <button type="button" className={styles.iconButton} aria-label="Đóng thông báo" onClick={dismissNotice}>
                  <X aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          <div className={styles.catalogResults} aria-busy={carsQuery.isFetching}>
            {carsQuery.isLoading ? (
              <div className={styles.skeleton} aria-hidden="true" />
            ) : carsQuery.isError ? (
              <ErrorPanel title="Không thể tải danh mục xe" detail="Vui lòng thử tải lại danh mục." onRetry={() => void carsQuery.refetch()} retrying={carsQuery.isFetching} />
            ) : cars.length > 0 ? (
              <div className={styles.vehiclePicker}>
                {cars.length > 1 && (
                  <button type="button" className={styles.iconButton} aria-label="Nhóm xe trước" onClick={() => moveRail(vehicleRail.current, -1)}><ChevronLeft aria-hidden="true" /></button>
                )}
                <div
                  key={JSON.stringify([q, brand, segment, bodyType, fuelType, sort, minPrice, maxPrice, page])}
                  ref={vehicleRail}
                  className={styles.vehicleRail}
                  role="region"
                  aria-label="Bộ sưu tập xe"
                  tabIndex={cars.length > 1 ? 0 : undefined}
                  data-updating={carsQuery.isPlaceholderData}
                >
                  {cars.map((car, index) => {
                    const inCompare = compareSlugs.includes(car.slug);
                    const name = [car.brandName, car.name].join(' ');
                    return (
                      <article
                        key={car.slug}
                        className={styles.exhibit}
                        data-active={activeCar?.slug === car.slug}
                        onMouseEnter={() => setFeaturedSlug(car.slug)}
                        onFocus={() => setFeaturedSlug(car.slug)}
                      >
                        <Link href={'/cars/' + car.slug} className={styles.exhibitPhoto} aria-label={'Xem ' + name}>
                          <VehicleStudioVisual thumbnailUrl={car.thumbnailUrl} brandName={car.brandName} name={car.name} bodyTypeName={car.bodyTypeName} horsepower={car.maxHorsepower} priority={index < 3} />
                        </Link>
                        <div className={styles.exhibitInfo}>
                          <h2><Link href={'/cars/' + car.slug}>{name}</Link></h2>
                          <ul className={styles.facts}>
                            <li>{car.launchYear}</li>
                            <li>{car.bodyTypeName}</li>
                            {car.maxHorsepower > 0 && <li>{car.maxHorsepower} HP</li>}
                          </ul>
                          <div className={styles.exhibitFooter}>
                            <strong>{car.startingPrice > 0 ? formatVnd(car.startingPrice) : 'Liên hệ'}</strong>
                            <div className={styles.actions}>
                              <Link href={'/configurator/' + car.slug} className={styles.iconButton} aria-label={'Cấu hình 3D ' + name} title="Cấu hình 3D"><Layers aria-hidden="true" /></Link>
                              <Link href={'/test-drive?model=' + encodeURIComponent(car.slug)} className={styles.iconButton} aria-label={'Đặt lịch lái thử ' + name} title="Đặt lịch lái thử"><Calendar aria-hidden="true" /></Link>
                              <button
                                type="button"
                                className={styles.iconButton}
                                aria-label={inCompare ? 'Bỏ ' + car.name + ' khỏi so sánh' : 'Thêm ' + car.name + ' vào so sánh'}
                                aria-pressed={inCompare}
                                title={inCompare ? 'Bỏ khỏi so sánh' : 'So sánh xe'}
                                onClick={() => {
                                  const result = toggleCompare(car.slug);
                                  if (result.limitReached) {
                                    showNotice('Bạn chỉ có thể so sánh tối đa 4 mẫu xe.', 'warning');
                                  } else if (result.added) {
                                    showNotice(`Đã thêm ${name} vào so sánh (${compareSlugs.length + 1}/4)`);
                                  } else {
                                    showNotice(`Đã bỏ ${name} khỏi so sánh`);
                                  }
                                }}
                              >
                                <GitCompareArrows aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
                {cars.length > 1 && (
                  <button type="button" className={styles.iconButton} aria-label="Nhóm xe tiếp theo" onClick={() => moveRail(vehicleRail.current, 1)}><ChevronRight aria-hidden="true" /></button>
                )}
              </div>
            ) : (
              <EmptyPanel title="Không tìm thấy mẫu xe" detail="Hãy đổi từ khóa hoặc xóa bớt bộ lọc." action={filtered && <button type="button" className={styles.primary} onClick={clearFilters}>Xóa bộ lọc</button>} />
            )}
          </div>

          {Boolean(carsQuery.data && carsQuery.data.totalPages > 1) && (
            <nav className={styles.pagination} aria-label="Phân trang danh mục xe">
              <button type="button" className={styles.iconButton} disabled={page <= 1} aria-label="Trang trước" onClick={() => updateParams({ page: String(page - 1) })}><ChevronLeft aria-hidden="true" /></button>
              <span>Trang {page} / {carsQuery.data?.totalPages}</span>
              <button type="button" className={styles.iconButton} disabled={page >= (carsQuery.data?.totalPages ?? 1)} aria-label="Trang tiếp theo" onClick={() => updateParams({ page: String(page + 1) })}><ChevronRight aria-hidden="true" /></button>
            </nav>
          )}
        </div>
      </section>
      <CompareTray loadedCars={cars} />
    </div>
  );
}
