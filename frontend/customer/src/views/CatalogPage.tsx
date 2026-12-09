'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { LayoutGroup, motion } from 'motion/react';
import {
  ArrowDownUp,
  Calendar,
  ChevronLeft,
  ChevronRight,
  GitCompareArrows,
  Layers,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { EmptyPanel, ErrorPanel, VehicleStudioVisual } from '../components/ui/ShowroomPrimitives';
import { CompareTray } from '../components/compare/CompareTray';
import { resolveBrandLogoUrl } from '../lib/brandArtwork';
import { captureCarDetailHandoff } from '../lib/detailHandoff';
import { TRANSITION_FAST } from '../lib/motionTokens';
import { getCatalogColorSwatches, type CatalogColorSwatch } from '../lib/vehicleShowroomCatalog';
import { fetchBrands, fetchCatalogLookups, fetchCars } from '../services/apiClient';
import { useCompareStore } from '../stores/compareStore';
import { formatPriceOrContact } from '../utils/formatters';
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

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function preloadImage(url: string): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(true);
  return new Promise((resolve) => {
    const img = new window.Image();
    img.decoding = 'async';
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      resolve(ok);
    };
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => finish(true), () => finish(true));
      } else {
        finish(true);
      }
    };
    img.onerror = () => finish(false);
    img.src = url;
    if (img.complete && img.naturalWidth > 0) finish(true);
  });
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
  const [settledSlug, setSettledSlug] = useState('');
  const [stripSettling, setStripSettling] = useState(false);
  const [selectedSwatchBySlug, setSelectedSwatchBySlug] = useState<Record<string, string>>({});
  const [displayedPhotoBySlug, setDisplayedPhotoBySlug] = useState<Record<string, string>>({});

  const filterTrigger = useRef<HTMLButtonElement>(null);
  const sortTrigger = useRef<HTMLButtonElement>(null);
  const controlPanel = useRef<HTMLFormElement>(null);
  const brandRail = useRef<HTMLDivElement>(null);
  const vehicleRail = useRef<HTMLDivElement>(null);
  const photoLinkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const noticeTimerRef = useRef<number | null>(null);
  const noticeExitTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const stripTimerRef = useRef<number | null>(null);
  const colorSeqBySlugRef = useRef<Record<string, number>>({});
  const brandClickRef = useRef<{ slug: string | null; at: number }>({ slug: null, at: 0 });

  const q = searchParams.get('q') ?? '';
  const [searchInput, setSearchInput] = useState(q);
  const urlBrand = searchParams.get('brand') ?? '';
  const [selectedBrand, setSelectedBrand] = useState(urlBrand);
  const brand = selectedBrand;
  const segment = searchParams.get('segment') ?? '';
  const bodyType = searchParams.get('bodyType') ?? '';
  const fuelType = searchParams.get('fuelType') ?? '';
  const sort = searchParams.get('sort') ?? '';
  const minPrice = searchParams.get('minPrice') ?? '';
  const maxPrice = searchParams.get('maxPrice') ?? '';
  const page = Math.max(1, Math.floor(Number(searchParams.get('page') ?? '1')) || 1);
  const priceBand = PRICE_BANDS.find((band) => band.minPrice === minPrice && band.maxPrice === maxPrice);

  useEffect(() => {
    const pending = brandClickRef.current;
    if (pending.slug !== null) {
      if (urlBrand === pending.slug) {
        brandClickRef.current.slug = null;
      } else if (Date.now() - pending.at < 800) {
        return;
      } else {
        brandClickRef.current.slug = null;
      }
    }
    setSelectedBrand(urlBrand);
  }, [urlBrand]);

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

  const markCarSettled = useCallback((slug: string, immediate = false) => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    setFeaturedSlug(slug);
    if (immediate || prefersReducedMotion()) {
      setSettledSlug(slug);
      return;
    }
    setSettledSlug('');
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      setSettledSlug(slug);
    }, 240);
  }, []);

  const centerCarCard = useCallback((slug: string, immediate = false) => {
    const rail = vehicleRail.current;
    if (!rail) return;
    const cards = Array.from(rail.querySelectorAll<HTMLElement>('[data-car-slug]'));
    const card = cards.find((el) => el.dataset.carSlug === slug);
    if (!card) return;
    const targetLeft = Math.max(0, card.offsetLeft - (rail.clientWidth - card.clientWidth) / 2);
    if (typeof rail.scrollTo === 'function') {
      rail.scrollTo({
        left: targetLeft,
        behavior: immediate || prefersReducedMotion() ? 'auto' : 'smooth',
      });
    } else {
      rail.scrollLeft = targetLeft;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      if (noticeExitTimerRef.current !== null) window.clearTimeout(noticeExitTimerRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
      if (stripTimerRef.current !== null) window.clearTimeout(stripTimerRef.current);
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
    if (prefersReducedMotion()) {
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
    function onEscape(event: globalThis.KeyboardEvent) {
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
    queryFn: ({ signal }) =>
      fetchCars(
        {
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
        },
        signal,
      ),
    placeholderData: keepPreviousData,
  });

  const cars = carsQuery.data?.items ?? [];
  const activeBrand = brandsQuery.data?.find((item) => item.slug === brand);
  const defaultFeaturedIndex = cars.length > 0 ? Math.min(1, cars.length - 1) : -1;
  const resolvedIndex = cars.findIndex((car) => car.slug === featuredSlug);
  const activeIndex = resolvedIndex >= 0 ? resolvedIndex : defaultFeaturedIndex;
  const activeCar = activeIndex >= 0 ? cars[activeIndex] : undefined;
  const carsSignature = cars.map((c) => c.slug).join('|');

  // Re-center spotlight cleanly whenever fresh query results replace previous brand/page data
  useEffect(() => {
    if (!cars.length || carsQuery.isPlaceholderData) return;
    const defaultCar = cars[Math.min(1, cars.length - 1)];
    if (!defaultCar) return;
    markCarSettled(defaultCar.slug, true);
    centerCarCard(defaultCar.slug, true);
    if (!prefersReducedMotion()) {
      setStripSettling(true);
      if (stripTimerRef.current !== null) window.clearTimeout(stripTimerRef.current);
      stripTimerRef.current = window.setTimeout(() => {
        stripTimerRef.current = null;
        setStripSettling(false);
      }, 200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carsSignature, carsQuery.isPlaceholderData]);

  const filters = [
    { key: 'segment', label: 'Phân khúc', value: segment, items: lookupsQuery.data?.segments },
    { key: 'bodyType', label: 'Dáng xe', value: bodyType, items: lookupsQuery.data?.bodyTypes },
    { key: 'fuelType', label: 'Nhiên liệu', value: fuelType, items: lookupsQuery.data?.fuelTypes },
  ];
  const filtered = Boolean(q || brand || segment || bodyType || fuelType || sort || minPrice || maxPrice);
  const filterCount = [segment, bodyType, fuelType, minPrice || maxPrice].filter(Boolean).length;

  function clearFilters() {
    setSearchInput('');
    setSelectedBrand('');
    setOpenPanel(null);
    router.push('/cars', { scroll: false });
    showNotice('Đã xóa toàn bộ bộ lọc');
  }

  function handleSelectBrand(nextBrandSlug: string, label: string) {
    brandClickRef.current = { slug: nextBrandSlug, at: Date.now() };
    setSelectedBrand(nextBrandSlug);
    updateParams({ brand: nextBrandSlug });
    if (nextBrandSlug) {
      showNotice(`Đã chọn hãng ${label}`);
    } else if (brand) {
      showNotice('Đang hiển thị tất cả hãng xe');
    }
  }

  function moveRail(rail: HTMLDivElement | null, direction: number) {
    rail?.scrollBy({ left: direction * Math.max(220, rail.clientWidth * 0.65), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function stepFeaturedCar(direction: -1 | 1) {
    if (!cars.length) return;
    const baseIdx = activeIndex >= 0 ? activeIndex : 0;
    const nextIdx = Math.max(0, Math.min(cars.length - 1, baseIdx + direction));
    const nextCar = cars[nextIdx];
    if (!nextCar) return;
    markCarSettled(nextCar.slug);
    centerCarCard(nextCar.slug);
  }

  function handleSelectSwatch(slug: string, swatch: CatalogColorSwatch) {
    setSelectedSwatchBySlug((prev) => ({ ...prev, [slug]: swatch.id }));
    const nextSeq = (colorSeqBySlugRef.current[slug] ?? 0) + 1;
    colorSeqBySlugRef.current[slug] = nextSeq;
    void preloadImage(swatch.imageUrl).then((ok) => {
      if (!ok || colorSeqBySlugRef.current[slug] !== nextSeq) return;
      setDisplayedPhotoBySlug((prev) => ({ ...prev, [slug]: swatch.imageUrl }));
    });
  }

  function handleSwatchKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    slug: string,
    swatches: readonly CatalogColorSwatch[],
    index: number,
  ) {
    const keyMap: Record<string, number> = {
      ArrowRight: (index + 1) % swatches.length,
      ArrowLeft: (index - 1 + swatches.length) % swatches.length,
      Home: 0,
      End: swatches.length - 1,
    };
    const nextIdx = keyMap[event.key];
    if (nextIdx === undefined) return;
    event.preventDefault();
    const targetSwatch = swatches[nextIdx];
    if (!targetSwatch) return;
    handleSelectSwatch(slug, targetSwatch);
    const parent = event.currentTarget.parentElement;
    parent?.querySelectorAll<HTMLButtonElement>('[data-swatch-btn]')?.[nextIdx]?.focus();
  }

  function handleOpenDetailHandoff(slug: string, imageUrl: string | null | undefined) {
    if (!imageUrl) return;
    const el = photoLinkRefs.current[slug];
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    captureCarDetailHandoff({
      slug,
      imageUrl,
      rect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      },
    });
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
                <h1 data-testid="catalog-heading">Kho xe{activeBrand ? ' ' + activeBrand.name : ''}</h1>
                <p role="status">
                  {carsQuery.isLoading
                    ? 'Đang tải danh mục xe…'
                    : carsQuery.isError
                      ? ''
                      : (carsQuery.data?.totalCount ?? 0) + ' mẫu xe'}
                </p>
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
            <LayoutGroup id="catalog-brand-rail">
              <section className={styles.brandPicker} aria-label="Chọn hãng xe">
                <button className={styles.iconButton} type="button" aria-label="Hãng xe trước" onClick={() => moveRail(brandRail.current, -1)}>
                  <ChevronLeft aria-hidden="true" />
                </button>
                <div ref={brandRail} className={styles.brandRail}>
                  <button
                    type="button"
                    data-brand-slug=""
                    aria-pressed={!brand}
                    onClick={() => handleSelectBrand('', 'Tất cả hãng')}
                  >
                    <span>Tất cả hãng</span>
                    {!brand && (
                      <motion.span
                        layoutId="catalog-brand-active-indicator"
                        transition={TRANSITION_FAST}
                        aria-hidden="true"
                        className={styles.brandActiveIndicator}
                      />
                    )}
                  </button>
                  {brandsQuery.data.map((item) => {
                    const brandLogo = resolveBrandLogoUrl(item.slug, item.logoUrl);
                    const isSelected = item.slug === brand;
                    return (
                      <button
                        key={item.slug}
                        type="button"
                        data-brand-slug={item.slug}
                        aria-pressed={isSelected}
                        onClick={() => handleSelectBrand(item.slug, item.name)}
                      >
                        {brandLogo && <img src={brandLogo} alt="" />}
                        <span>{item.name}</span>
                        {isSelected && (
                          <motion.span
                            layoutId="catalog-brand-active-indicator"
                            transition={TRANSITION_FAST}
                            aria-hidden="true"
                            className={styles.brandActiveIndicator}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
                <button className={styles.iconButton} type="button" aria-label="Hãng xe tiếp theo" onClick={() => moveRail(brandRail.current, 1)}>
                  <ChevronRight aria-hidden="true" />
                </button>
              </section>
            </LayoutGroup>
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
              <ErrorPanel
                title="Không thể tải danh mục xe"
                detail="Vui lòng thử tải lại danh mục."
                onRetry={() => void carsQuery.refetch()}
                retrying={carsQuery.isFetching}
              />
            ) : cars.length > 0 ? (
              <div className={styles.vehiclePicker}>
                {cars.length > 1 && (
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label="Xe trước"
                    disabled={activeIndex <= 0}
                    onClick={() => stepFeaturedCar(-1)}
                  >
                    <ChevronLeft aria-hidden="true" />
                  </button>
                )}
                <div
                  ref={vehicleRail}
                  className={styles.vehicleRail}
                  role="region"
                  aria-label="Bộ sưu tập xe"
                  tabIndex={cars.length > 1 ? 0 : undefined}
                  data-updating={carsQuery.isPlaceholderData ? 'true' : stripSettling ? 'settling' : 'false'}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'ArrowRight') {
                      event.preventDefault();
                      stepFeaturedCar(1);
                    } else if (event.key === 'ArrowLeft') {
                      event.preventDefault();
                      stepFeaturedCar(-1);
                    }
                  }}
                >
                  {cars.map((car, index) => {
                    const inCompare = compareSlugs.includes(car.slug);
                    const name = [car.brandName, car.name].join(' ');
                    const isActive = activeCar?.slug === car.slug;
                    const isSettled = isActive && settledSlug === car.slug;
                    const swatches = getCatalogColorSwatches(car.slug);
                    const activeSwatch =
                      swatches.find((s) => s.id === selectedSwatchBySlug[car.slug]) ?? swatches[0];
                    const currentPhotoUrl = displayedPhotoBySlug[car.slug] ?? car.thumbnailUrl;

                    return (
                      <article
                        key={car.slug}
                        data-car-slug={car.slug}
                        className={styles.exhibit}
                        data-active={isActive ? 'true' : 'false'}
                        data-settled={isSettled ? 'true' : 'false'}
                        onMouseEnter={() => {
                          if (featuredSlug !== car.slug) markCarSettled(car.slug, true);
                        }}
                        onFocus={() => {
                          if (featuredSlug !== car.slug) markCarSettled(car.slug, true);
                        }}
                      >
                        <div className={styles.exhibitPhotoWrap}>
                          <Link
                            ref={(el) => {
                              photoLinkRefs.current[car.slug] = el;
                            }}
                            href={'/cars/' + car.slug}
                            className={styles.exhibitPhoto}
                            aria-label={'Xem ' + name}
                            onClick={() => handleOpenDetailHandoff(car.slug, currentPhotoUrl)}
                          >
                            <VehicleStudioVisual
                              thumbnailUrl={currentPhotoUrl}
                              brandName={car.brandName}
                              name={car.name}
                              bodyTypeName={car.bodyTypeName}
                              horsepower={car.maxHorsepower}
                              priority={index < 3}
                            />
                          </Link>
                        </div>

                        <div className={styles.exhibitSwatchSlot}>
                          {isActive && swatches.length > 0 && (
                            <div
                              className={styles.exhibitSwatchRow}
                              role="group"
                              aria-label={'Màu sơn trưng bày ' + name}
                            >
                              <div className={styles.exhibitSwatches}>
                                {swatches.map((swatch, swatchIdx) => {
                                  const selected = activeSwatch?.id === swatch.id;
                                  return (
                                    <button
                                      key={swatch.id}
                                      type="button"
                                      data-swatch-btn
                                      data-swatch-id={swatch.id}
                                      aria-label={`Xem màu ${swatch.label}`}
                                      aria-pressed={selected}
                                      title={swatch.label}
                                      className={styles.exhibitSwatchBtn}
                                      style={{ '--swatch-hex': swatch.hex } as React.CSSProperties}
                                      onClick={() => handleSelectSwatch(car.slug, swatch)}
                                      onKeyDown={(ev) => handleSwatchKeyDown(ev, car.slug, swatches, swatchIdx)}
                                    >
                                      <span className={styles.exhibitSwatchDot} aria-hidden="true" />
                                    </button>
                                  );
                                })}
                              </div>
                              {activeSwatch && (
                                <span className={styles.exhibitSwatchLabel}>{activeSwatch.label}</span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className={styles.exhibitInfo}>
                          <h2>
                            <Link
                              href={'/cars/' + car.slug}
                              onClick={() => handleOpenDetailHandoff(car.slug, currentPhotoUrl)}
                            >
                              {name}
                            </Link>
                          </h2>
                          <ul className={styles.facts}>
                            <li>{car.launchYear}</li>
                            <li>{car.bodyTypeName}</li>
                            {car.maxHorsepower > 0 && <li>{car.maxHorsepower} HP</li>}
                          </ul>
                          <div className={styles.exhibitFooter}>
                            <strong>{formatPriceOrContact(car.startingPrice)}</strong>
                            <div className={styles.actions}>
                              <Link
                                href={'/configurator/' + car.slug}
                                className={styles.iconButton}
                                aria-label={'Cấu hình 3D ' + name}
                                title="Cấu hình 3D"
                              >
                                <Layers aria-hidden="true" />
                              </Link>
                              <Link
                                href={'/test-drive?model=' + encodeURIComponent(car.slug)}
                                className={styles.iconButton}
                                aria-label={'Đặt lịch lái thử ' + name}
                                title="Đặt lịch lái thử"
                              >
                                <Calendar aria-hidden="true" />
                              </Link>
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
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label="Xe tiếp theo"
                    disabled={activeIndex >= cars.length - 1}
                    onClick={() => stepFeaturedCar(1)}
                  >
                    <ChevronRight aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : (
              <EmptyPanel
                title="Không tìm thấy mẫu xe"
                detail="Hãy đổi từ khóa hoặc xóa bớt bộ lọc."
                action={filtered && <button type="button" className={styles.primary} onClick={clearFilters}>Xóa bộ lọc</button>}
              />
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
