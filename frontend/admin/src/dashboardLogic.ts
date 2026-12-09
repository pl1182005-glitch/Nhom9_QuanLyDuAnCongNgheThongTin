import type { SalesReportSummaryDto } from './services/adminApi';

const ATTENTION_ORDER_STATUSES = new Set(['PendingDeposit', 'DepositPaid', 'Processing']);

export type KpiVisualState = 'loading' | 'error' | 'stale' | 'ready';

export interface SyncQuerySnapshot {
  enabled: boolean;
  isPending: boolean;
  isSuccess: boolean;
  isError: boolean;
  dataUpdatedAt: number;
}

export interface SyncSummary {
  latestUpdatedAt: number;
  enabledCount: number;
  okCount: number;
  errorCount: number;
  pendingCount: number;
  tone: 'info' | 'success' | 'warning' | 'error';
  label: string;
}

/**
 * Computes global pending/active attention orders from the aggregated sales report byStatus
 * (never from a paginated list slice).
 */
export function computeGlobalAttentionOrders(report: SalesReportSummaryDto | undefined): number {
  if (!report?.byStatus) return 0;
  return report.byStatus.reduce(
    (total, row) => (ATTENTION_ORDER_STATUSES.has(row.status) ? total + row.count : total),
    0,
  );
}

/**
 * Summarizes real sync state and latest update timestamp across all enabled Dashboard queries.
 */
export function computeSyncSummary(queries: readonly SyncQuerySnapshot[]): SyncSummary {
  const active = queries.filter((q) => q.enabled);
  const enabledCount = active.length;
  const latestUpdatedAt = active.reduce((max, q) => Math.max(max, q.dataUpdatedAt || 0), 0);
  const okCount = active.filter((q) => q.isSuccess).length;
  const errorCount = active.filter((q) => q.isError).length;
  const pendingCount = active.filter((q) => q.isPending).length;

  if (enabledCount === 0) {
    return {
      latestUpdatedAt: 0,
      enabledCount: 0,
      okCount: 0,
      errorCount: 0,
      pendingCount: 0,
      tone: 'info',
      label: 'Chưa đồng bộ',
    };
  }

  if (pendingCount > 0 && okCount === 0 && errorCount === 0) {
    return {
      latestUpdatedAt,
      enabledCount,
      okCount,
      errorCount,
      pendingCount,
      tone: 'info',
      label: 'Đang tải…',
    };
  }

  if (okCount === enabledCount && errorCount === 0) {
    return {
      latestUpdatedAt,
      enabledCount,
      okCount,
      errorCount,
      pendingCount,
      tone: 'success',
      label: `Đồng bộ đầy đủ (${okCount}/${enabledCount})`,
    };
  }

  if (okCount === 0 && errorCount === enabledCount) {
    return {
      latestUpdatedAt,
      enabledCount,
      okCount,
      errorCount,
      pendingCount,
      tone: 'error',
      label: 'Chưa đồng bộ',
    };
  }

  return {
    latestUpdatedAt,
    enabledCount,
    okCount,
    errorCount,
    pendingCount,
    tone: errorCount > 0 ? 'warning' : 'info',
    label: `Tải một phần (${okCount}/${enabledCount})`,
  };
}

/**
 * Classifies KPI rendering into explicit loading / hard-error / stale-cache / ready states.
 * Valid 0 or empty array is strictly treated as 'ready' (never falls back to error).
 */
export function resolveKpiState<T>({
  isPending,
  isError,
  data,
}: {
  isPending: boolean;
  isError: boolean;
  data: T | undefined;
}): KpiVisualState {
  const hasData = data !== undefined;
  if (isError) {
    return hasData ? 'stale' : 'error';
  }
  if (isPending && !hasData) {
    return 'loading';
  }
  return hasData ? 'ready' : 'loading';
}

/**
 * Returns ONLY keys that were previously settled and whose formatted string value changed.
 */
export function diffChangedKeys(
  prev: Readonly<Record<string, string>>,
  next: Readonly<Record<string, string>>,
): string[] {
  const changed: string[] = [];
  for (const [key, nextVal] of Object.entries(next)) {
    const prevVal = prev[key];
    if (prevVal !== undefined && prevVal !== nextVal) {
      changed.push(key);
    }
  }
  return changed;
}
