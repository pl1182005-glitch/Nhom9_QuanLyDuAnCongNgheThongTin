'use client';

import Link from 'next/link';
import { useQueries } from '@tanstack/react-query';
import { ArrowRight, GitCompareArrows, Trash2, X } from 'lucide-react';
import { fetchCarBySlug, type CarCardItem } from '../../services/apiClient';
import {
  COMPARE_MAX_ITEMS,
  COMPARE_MIN_ITEMS,
  useCompareStore,
} from '../../stores/compareStore';
import { isRasterPhoto } from '../ui/ShowroomPrimitives';
import styles from '../../views/VehiclePages.module.css';

interface TrayItemView {
  slug: string;
  label: string;
  thumbnailUrl: string | null;
}

export function CompareTray({ loadedCars }: { loadedCars: readonly CarCardItem[] }) {
  const { compareSlugs, removeCompare, clearCompare } = useCompareStore();

  const missingSlugs = compareSlugs.filter(
    (slug) => !loadedCars.some((car) => car.slug === slug),
  );

  const detailQueries = useQueries({
    queries: missingSlugs.map((slug) => ({
      queryKey: ['catalog', 'detail', slug],
      queryFn: () => fetchCarBySlug(slug),
      staleTime: 60_000,
    })),
  });

  if (compareSlugs.length === 0) return null;

  const items: TrayItemView[] = compareSlugs.map((slug) => {
    const fromPage = loadedCars.find((car) => car.slug === slug);
    if (fromPage) {
      return {
        slug,
        label: `${fromPage.brandName} ${fromPage.name}`,
        thumbnailUrl: fromPage.thumbnailUrl,
      };
    }
    const detailIdx = missingSlugs.indexOf(slug);
    const detail = detailIdx >= 0 ? detailQueries[detailIdx]?.data : undefined;
    if (detail) {
      return {
        slug,
        label: `${detail.brandName} ${detail.name}`,
        thumbnailUrl: detail.gallery?.[0]?.thumbnailUrl ?? detail.images[0] ?? null,
      };
    }
    return {
      slug,
      label: slug.replace(/-/g, ' '),
      thumbnailUrl: null,
    };
  });

  const isLimitReached = compareSlugs.length >= COMPARE_MAX_ITEMS;
  const canCompare = compareSlugs.length >= COMPARE_MIN_ITEMS;

  return (
    <aside
      data-testid="compare-tray"
      className={styles.compareTray}
      aria-label="Khay chọn xe so sánh"
    >
      <div className={styles.compareTrayInner}>
        <div className={styles.compareTrayHeader}>
          <div className={styles.compareTrayTitle}>
            <GitCompareArrows size={16} aria-hidden="true" />
            <strong>
              Khay so sánh ({compareSlugs.length}/{COMPARE_MAX_ITEMS})
            </strong>
            {isLimitReached && (
              <span className={styles.compareTrayLimit}>Đã đạt giới hạn 4 xe</span>
            )}
            {!canCompare && (
              <span className={styles.compareTrayHint}>Chọn ít nhất 2 xe để so sánh</span>
            )}
          </div>
          <div className={styles.compareTrayHeaderActions}>
            <button
              type="button"
              className={styles.compareTrayClear}
              onClick={clearCompare}
            >
              <Trash2 size={13} aria-hidden="true" />
              Xóa hết
            </button>
          </div>
        </div>

        <div className={styles.compareTrayBody}>
          <ul className={styles.compareTrayList} aria-label="Danh sách xe trong khay so sánh">
            {items.map((item) => (
              <li key={item.slug} className={styles.compareTrayChip}>
                <span className={styles.compareTrayThumb}>
                  {isRasterPhoto(item.thumbnailUrl) ? (
                    <img src={item.thumbnailUrl!} alt="" loading="lazy" decoding="async" />
                  ) : (
                    <span className={styles.compareTrayThumbFallback} aria-hidden="true">
                      {item.label.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </span>
                <span className={styles.compareTrayName}>{item.label}</span>
                <button
                  type="button"
                  className={styles.compareTrayRemove}
                  aria-label={`Bỏ ${item.label} khỏi so sánh`}
                  onClick={() => removeCompare(item.slug)}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>

          <div className={styles.compareTrayCta}>
            {canCompare ? (
              <Link
                href="/compare"
                data-testid="compare-tray-submit"
                className={styles.primary}
              >
                So sánh ngay ({compareSlugs.length})
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            ) : (
              <button
                type="button"
                disabled
                data-testid="compare-tray-submit"
                className={styles.button}
              >
                Chọn thêm 1 xe
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
