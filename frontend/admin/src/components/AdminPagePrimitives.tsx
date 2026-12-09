'use client';

import type { ReactNode } from 'react';
import {
  CheckCircleFilled,
  CloseOutlined,
  ExclamationCircleFilled,
  InfoCircleFilled,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { Alert, Button, Empty, Input } from 'antd';
import type { AdminActionNotice } from '../theme/adminMotion';

export interface AdminActiveFilterChip {
  key: string;
  label: string;
  value: string;
  onRemove: () => void;
}

/**
 * Shared view wrapper providing consistent max-width padding and subtle reduced-motion-safe entrance.
 */
export function AdminViewFrame({
  children,
  className = '',
  animated = true,
}: {
  children: ReactNode;
  className?: string;
  animated?: boolean;
}) {
  return (
    <div className={`admin-dashboard ${animated ? 'admin-view-enter' : ''} ${className}`.trim()}>
      {children}
    </div>
  );
}

export function AdminPageHeader({
  title,
  description,
  actions,
  meta,
  onRefresh,
  refreshing,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
  meta?: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  return (
    <div className="admin-overview">
      <div>
        <div className="admin-overview-title-row">
          <h1>{title}</h1>
          {meta}
        </div>
        <p>{description}</p>
      </div>
      <div className="admin-overview-actions">
        {onRefresh && (
          <Button icon={<ReloadOutlined aria-hidden="true" />} onClick={onRefresh} loading={refreshing}>
            Làm mới
          </Button>
        )}
        {actions}
      </div>
    </div>
  );
}

export function AdminQueryError({
  title,
  onRetry,
  retrying,
}: {
  title: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  return (
    <Alert
      type="error"
      showIcon
      title={title}
      style={{ marginBottom: 16 }}
      action={
        onRetry ? (
          <Button size="small" loading={retrying} onClick={onRetry}>
            Thử lại
          </Button>
        ) : undefined
      }
    />
  );
}

export function AdminEmptyState({
  description,
  action,
}: {
  description: string;
  action?: ReactNode;
}) {
  return (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={description}>
      {action}
    </Empty>
  );
}

/**
 * Concise inline confirmation banner rendered after a backend-confirmed save, status change, or export.
 */
export function AdminActionFeedbackBanner({
  notice,
  onDismiss,
}: {
  notice: AdminActionNotice | null;
  onDismiss?: () => void;
}) {
  if (!notice) return null;

  const toneIcon =
    notice.tone === 'warning' ? (
      <ExclamationCircleFilled aria-hidden="true" />
    ) : notice.tone === 'info' ? (
      <InfoCircleFilled aria-hidden="true" />
    ) : (
      <CheckCircleFilled aria-hidden="true" />
    );

  const toneHeading =
    notice.tone === 'warning'
      ? 'Đã xử lý'
      : notice.tone === 'info'
        ? 'Hoàn tất'
        : 'Vừa cập nhật';

  return (
    <div
      key={notice.timestamp}
      className="admin-action-banner"
      data-tone={notice.tone}
      role="status"
      aria-live="polite"
    >
      <div className="admin-action-banner-main">
        <span className="admin-action-banner-tag">
          {toneIcon}
          <span>{toneHeading}</span>
        </span>
        <strong className="admin-mono">{notice.label}</strong>
        {notice.detail && <span>· {notice.detail}</span>}
      </div>
      {onDismiss && (
        <button
          type="button"
          className="admin-action-banner-close"
          aria-label="Đóng thông báo cập nhật"
          onClick={onDismiss}
        >
          <CloseOutlined aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/**
 * Compact inline badge shown beside a freshly saved/updated record code.
 */
export function AdminUpdatedBadge({ active }: { active: boolean }) {
  if (!active) return null;
  return <span className="admin-updated-pill">Vừa cập nhật</span>;
}

export function AdminFilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  filters,
  activeFilters,
  resultSummary,
  hasActiveFilters,
  onResetFilters,
  rightSlot,
}: {
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  filters?: ReactNode;
  activeFilters?: AdminActiveFilterChip[];
  resultSummary?: string;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  rightSlot?: ReactNode;
}) {
  const chips: AdminActiveFilterChip[] = activeFilters
    ? activeFilters
    : searchValue && searchValue.trim() && onSearchChange
      ? [
          {
            key: 'search',
            label: 'Từ khóa',
            value: searchValue.trim(),
            onRemove: () => onSearchChange(''),
          },
        ]
      : [];

  const showChipBar = chips.length > 0;
  const showInlineReset = Boolean(hasActiveFilters && onResetFilters && !showChipBar);

  return (
    <div className="admin-filter-shell">
      <div className="admin-filter-bar">
        <div className="admin-filter-controls">
          {onSearchChange !== undefined && (
            <Input
              allowClear
              prefix={<SearchOutlined aria-hidden="true" style={{ color: 'var(--admin-subtle)' }} />}
              placeholder={searchPlaceholder ?? 'Tìm kiếm nhanh…'}
              aria-label={searchPlaceholder ?? 'Tìm kiếm nhanh'}
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              style={{ width: '100%', maxWidth: 320 }}
            />
          )}
          {filters}
          {showInlineReset && (
            <button type="button" className="admin-filter-reset-btn" onClick={onResetFilters}>
              <ReloadOutlined aria-hidden="true" />
              <span>Đặt lại bộ lọc</span>
            </button>
          )}
        </div>
        <div className="admin-filter-meta">
          {resultSummary && (
            <span
              key={resultSummary}
              className="admin-filter-count admin-mono"
              role="status"
              aria-live="polite"
            >
              {resultSummary}
            </span>
          )}
          {rightSlot}
        </div>
      </div>

      {showChipBar && (
        <div className="admin-active-filters" role="region" aria-label="Bộ lọc đang áp dụng">
          <span className="admin-active-filters-label">Đang lọc:</span>
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className="admin-filter-chip"
              onClick={chip.onRemove}
              title={`${chip.label}: ${chip.value} (nhấn để gỡ)`}
              aria-label={`Gỡ bộ lọc ${chip.label}: ${chip.value}`}
            >
              <span className="admin-filter-chip-key">{chip.label}:</span>
              <span className="admin-filter-chip-val">{chip.value}</span>
              <span className="admin-filter-chip-x" aria-hidden="true">
                <CloseOutlined />
              </span>
            </button>
          ))}
          {onResetFilters && (
            <button type="button" className="admin-filter-reset-btn" onClick={onResetFilters}>
              <ReloadOutlined aria-hidden="true" />
              <span>Đặt lại bộ lọc</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
