'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Calendar, Check, Layers, Plus, RotateCcw, SlidersHorizontal, Trash2, Trophy } from 'lucide-react';
import { EmptyPanel, ErrorPanel, VehicleStudioVisual } from '../components/ui/ShowroomPrimitives';
import { fetchCarBySlug, fetchCars, type CarDetailResponse } from '../services/apiClient';
import {
  COMPARE_MAX_ITEMS,
  COMPARE_MIN_ITEMS,
  COMPARE_SUGGESTED_SLUGS,
  useCompareStore,
} from '../stores/compareStore';
import {
  COMPARE_SPEC_ROWS,
  filterCompareRows,
  getCompareRowCell,
  getRowWinnerSlugs,
  type ComparisonCarEntry,
} from './compareLogic';
import styles from './VehiclePages.module.css';

export function ComparePage() {
  const { compareSlugs, removeCompare, clearCompare, toggleCompare } = useCompareStore();
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [selectedVariantBySlug, setSelectedVariantBySlug] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const carQueries = useQueries({
    queries: compareSlugs.map((slug) => ({
      queryKey: ['catalog', 'detail', slug],
      queryFn: () => fetchCarBySlug(slug),
    })),
  });

  const starterCatalogQuery = useQuery({
    queryKey: ['catalog', 'compare-starters'],
    queryFn: () => fetchCars({ page: 1, pageSize: 10 }),
    enabled: compareSlugs.length < COMPARE_MIN_ITEMS,
  });

  const loading = carQueries.some((query) => query.isLoading);
  const failedQueries = carQueries.filter((query) => query.isError);

  const cars: ComparisonCarEntry[] = useMemo(
    () =>
      carQueries.flatMap(({ data: car }: { data?: CarDetailResponse }) => {
        if (!car) return [];
        const pickedId = selectedVariantBySlug[car.slug];
        const variant =
          car.variants.find((v) => v.id === pickedId) ??
          car.variants.find((v) => v.isDefaultVariant) ??
          car.variants[0];
        return [{ car, variant }];
      }),
    [carQueries, selectedVariantBySlug],
  );

  const suggestions = useMemo(() => {
    const items = starterCatalogQuery.data?.items ?? [];
    const remaining = items.filter((item) => !compareSlugs.includes(item.slug));
    const priorityOrder = new Map<string, number>(
      COMPARE_SUGGESTED_SLUGS.map((slug, idx) => [slug, idx]),
    );
    return [...remaining]
      .sort((a, b) => {
        const pa = priorityOrder.get(a.slug) ?? 99;
        const pb = priorityOrder.get(b.slug) ?? 99;
        return pa - pb;
      })
      .slice(0, 3);
  }, [starterCatalogQuery.data?.items, compareSlugs]);

  const effectiveOnlyDiff = onlyDiff && cars.length >= COMPARE_MIN_ITEMS;
  const visibleRows = useMemo(
    () => filterCompareRows(cars, effectiveOnlyDiff),
    [cars, effectiveOnlyDiff],
  );

  const handleToggleSuggestion = (slug: string, label: string) => {
    const res = toggleCompare(slug);
    if (res.limitReached) {
      setNotice(`Bạn chỉ có thể so sánh tối đa ${COMPARE_MAX_ITEMS} mẫu xe.`);
    } else if (res.added) {
      setNotice(`Đã thêm ${label} vào bảng so sánh.`);
    } else {
      setNotice(`Đã bỏ ${label} khỏi bảng so sánh.`);
    }
  };

  return (
    <div className={styles.scene}>
      <section className={`${styles.panel} ${styles.comparePanel}`} aria-label="So sánh xe AUTO360">
        <nav className={styles.crumbs} aria-label="Đường dẫn">
          <Link href="/">Trang chủ</Link>
          <Link href="/cars">Kho xe</Link>
          <span aria-current="page">So sánh</span>
        </nav>

        <header className={styles.pageHeading}>
          <div>
            <h1>So sánh xe</h1>
            <p>
              {compareSlugs.length} / {COMPARE_MAX_ITEMS} xe đã chọn
              {compareSlugs.length < COMPARE_MIN_ITEMS
                ? '. Chọn ít nhất hai xe để đối chiếu giá và thông số.'
                : ' · Chọn phiên bản từng xe để đối chiếu đúng cấu hình.'}
            </p>
          </div>
          <div className={styles.actions}>
            {cars.length >= COMPARE_MIN_ITEMS && (
              <button
                type="button"
                role="switch"
                aria-checked={onlyDiff}
                data-testid="compare-only-diff-toggle"
                className={styles.button}
                aria-pressed={onlyDiff}
                onClick={() => setOnlyDiff((prev) => !prev)}
              >
                <SlidersHorizontal aria-hidden="true" />
                Chỉ xem khác biệt
              </button>
            )}
            {compareSlugs.length > 0 && (
              <button
                type="button"
                className={styles.button}
                onClick={() => {
                  clearCompare();
                  setOnlyDiff(false);
                  setNotice(null);
                }}
              >
                Xóa danh sách
              </button>
            )}
            <Link href="/cars" className={styles.primary}>
              <Plus aria-hidden="true" />
              {compareSlugs.length >= COMPARE_MAX_ITEMS ? 'Xem kho xe' : 'Chọn thêm xe'}
            </Link>
          </div>
        </header>

        {notice && (
          <p role="status" aria-live="polite" className={styles.compareInlineNotice}>
            {notice}
          </p>
        )}

        {loading && cars.length === 0 && (
          <div role="status">
            <span className="sr-only">Đang tải thông số xe…</span>
            <div className={styles.skeleton} aria-hidden="true" />
          </div>
        )}

        {failedQueries.length > 0 && (
          <ErrorPanel
            title={`Không thể tải thông số của ${failedQueries.length} mẫu xe`}
            detail="Các mẫu xe đã tải vẫn có thể xem bên dưới."
            onRetry={() => void Promise.all(failedQueries.map((query) => query.refetch()))}
            retrying={carQueries.some((query) => query.isFetching)}
          />
        )}

        {compareSlugs.length === 0 && !loading && (
          <EmptyPanel
            title="Chưa có xe trong danh sách so sánh"
            detail="Hãy chọn từ 2 đến 4 mẫu xe trong Kho xe hoặc dùng gợi ý bên dưới để bắt đầu đối chiếu."
            action={
              <Link href="/cars" className={styles.primary}>
                Chọn xe từ kho xe
              </Link>
            }
          />
        )}

        {cars.length > 0 && (
          <div className={styles.compareSheet}>
            <div className={styles.compareSheetMeta}>
              <span data-testid="compare-rows-count">
                {effectiveOnlyDiff
                  ? `Đang hiện ${visibleRows.length} / ${COMPARE_SPEC_ROWS.length} thông số khác biệt`
                  : `Đang hiện đủ ${COMPARE_SPEC_ROWS.length} nhóm thông số`}
              </span>
              {cars.length >= COMPARE_MIN_ITEMS && (
                <span className={styles.compareLegend}>
                  <Trophy size={13} aria-hidden="true" /> Giá trị nổi bật hơn
                </span>
              )}
            </div>

            {effectiveOnlyDiff && visibleRows.length === 0 ? (
              <div className={styles.compareEmptyFilter} role="status">
                <p>
                  Tất cả {COMPARE_SPEC_ROWS.length} thông số của các phiên bản đang chọn hiện giống nhau.
                </p>
                <button
                  type="button"
                  data-testid="compare-show-all-btn"
                  className={styles.primary}
                  onClick={() => setOnlyDiff(false)}
                >
                  <RotateCcw aria-hidden="true" />
                  Hiện lại bảng đầy đủ
                </button>
              </div>
            ) : (
              <div
                className={styles.compareScroll}
                role="region"
                aria-label="Bảng so sánh thông số xe"
                tabIndex={0}
                aria-busy={loading}
              >
                <table className={styles.compareTable}>
                  <thead>
                    <tr>
                      <th scope="col">Thông số</th>
                      {cars.map(({ car, variant }) => {
                        const thumbUrl = car.gallery?.[0]?.thumbnailUrl ?? car.images[0] ?? null;
                        return (
                          <th scope="col" key={car.slug}>
                            <Link href={`/cars/${car.slug}`} className={styles.compareCar}>
                              <div className={styles.comparePhoto}>
                                <VehicleStudioVisual
                                  thumbnailUrl={thumbUrl}
                                  brandName={car.brandName}
                                  name={car.name}
                                  bodyTypeName={car.bodyTypeName}
                                  horsepower={variant?.horsepower}
                                  priority
                                />
                              </div>
                              <small>{car.brandName}</small>
                              <strong>{car.name}</strong>
                            </Link>

                            {car.variants.length > 1 ? (
                              <label className={styles.compareVariantField}>
                                <span className="sr-only">Chọn phiên bản cho {car.name}</span>
                                <select
                                  aria-label={`Phiên bản ${car.name}`}
                                  value={variant?.id ?? ''}
                                  onChange={(e) =>
                                    setSelectedVariantBySlug((prev) => ({
                                      ...prev,
                                      [car.slug]: e.target.value,
                                    }))
                                  }
                                >
                                  {car.variants.map((v) => (
                                    <option key={v.id} value={v.id}>
                                      {v.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            ) : (
                              variant && (
                                <p className={styles.compareVariantStatic}>{variant.name}</p>
                              )
                            )}

                            <div className={styles.compareHeaderActions}>
                              <Link
                                href={
                                  `/configurator/${car.slug}` +
                                  (variant ? `?variant=${encodeURIComponent(variant.id)}` : '')
                                }
                                className={styles.compareMiniBtn}
                              >
                                <Layers size={14} aria-hidden="true" />
                                Cấu hình 3D
                              </Link>
                              <Link
                                href={`/test-drive?model=${encodeURIComponent(car.slug)}`}
                                className={styles.compareMiniBtn}
                              >
                                <Calendar size={14} aria-hidden="true" />
                                Lái thử
                              </Link>
                              <button
                                type="button"
                                className={styles.compareMiniIconBtn}
                                aria-label={`Bỏ ${car.name} khỏi so sánh`}
                                onClick={() => removeCompare(car.slug)}
                              >
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => {
                      const winnerSlugs = getRowWinnerSlugs(cars, row);
                      return (
                        <tr key={row.id} data-row-id={row.id}>
                          <th scope="row">
                            <span>{row.label}</span>
                            {row.unit && <small>{row.unit}</small>}
                          </th>
                          {cars.map((entry) => {
                            const cell = getCompareRowCell(entry, row);
                            const isBest = !cell.missing && winnerSlugs.has(entry.car.slug);
                            return (
                              <td
                                key={entry.car.slug}
                                data-best={isBest ? 'true' : undefined}
                                data-missing={cell.missing ? 'true' : undefined}
                              >
                                {cell.text}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {compareSlugs.length < COMPARE_MIN_ITEMS && suggestions.length > 0 && (
          <section className={styles.suggestions} aria-label="Gợi ý chọn nhanh để so sánh">
            <h2>Gợi ý chọn nhanh để so sánh</h2>
            <div>
              {suggestions.map((car) => {
                const label = `${car.brandName} ${car.name}`;
                const selected = compareSlugs.includes(car.slug);
                return (
                  <article key={car.slug}>
                    <Link href={`/cars/${car.slug}`} className={styles.compareCar}>
                      <div className={styles.comparePhoto}>
                        <VehicleStudioVisual
                          thumbnailUrl={car.thumbnailUrl}
                          brandName={car.brandName}
                          name={car.name}
                          bodyTypeName={car.bodyTypeName}
                          horsepower={car.maxHorsepower}
                        />
                      </div>
                      <small>{car.brandName}</small>
                      <strong>{car.name}</strong>
                    </Link>
                    <button
                      type="button"
                      className={styles.button}
                      aria-pressed={selected}
                      onClick={() => handleToggleSuggestion(car.slug, label)}
                    >
                      {selected ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                      {selected ? 'Đã chọn' : 'Chọn so sánh'}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </section>
    </div>
  );
}
