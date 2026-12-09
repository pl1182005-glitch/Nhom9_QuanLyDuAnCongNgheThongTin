'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';

/**
 * Shared AUTO360 Admin Portal Operational Motion System.
 * - GPU-only (transform + opacity) short tactile timings tuned for high-frequency operations.
 * - Zero auto-looping or ambient animations inside tables or dashboards.
 * - Globally respects prefers-reduced-motion: reduce (instant visual clarity, no motion traps).
 */
export const ADMIN_MOTION_DURATION = {
  fast: 150,
  moderate: 240,
  drawer: 260,
  flash: 650,
  shake: 360,
  highlightHoldMs: 4200,
  noticeHoldMs: 6000,
} as const;

export const ADMIN_MOTION_EASE = {
  out: 'cubic-bezier(0.23, 1, 0.32, 1)',
  soft: 'cubic-bezier(0.215, 0.61, 0.355, 1)',
  collapse: 'cubic-bezier(0.77, 0, 0.175, 1)',
  color: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
} as const;

export const adminMotionCssVars = {
  '--admin-motion-fast': `${ADMIN_MOTION_DURATION.fast}ms`,
  '--admin-motion-moderate': `${ADMIN_MOTION_DURATION.moderate}ms`,
  '--admin-motion-drawer': `${ADMIN_MOTION_DURATION.drawer}ms`,
  '--admin-motion-flash': `${ADMIN_MOTION_DURATION.flash}ms`,
  '--admin-motion-shake': `${ADMIN_MOTION_DURATION.shake}ms`,
  '--admin-ease-out': ADMIN_MOTION_EASE.out,
  '--admin-ease-soft': ADMIN_MOTION_EASE.soft,
  '--admin-ease-collapse': ADMIN_MOTION_EASE.collapse,
  '--admin-ease-color': ADMIN_MOTION_EASE.color,
} as CSSProperties;

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mql = window.matchMedia(REDUCED_MOTION_QUERY);
  mql.addEventListener('change', onStoreChange);
  return () => mql.removeEventListener('change', onStoreChange);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * SSR-safe reduced-motion hook (static export hydration safe via useSyncExternalStore).
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, () => false);
}

export type AdminActionNoticeTone = 'success' | 'info' | 'warning';

export interface AdminActionNotice {
  id: string | null;
  label: string;
  detail?: string;
  tone: AdminActionNoticeTone;
  timestamp: number;
}

/**
 * Tracks the most recently backend-confirmed record update for one-shot row/card highlight flash
 * ("Vừa cập nhật") + concise inline feedback banner.
 * Call `markUpdated(...)` strictly inside mutation `onSuccess` callbacks (never optimistic-only).
 */
export function useRecentlyUpdatedId(
  holdMs: number = ADMIN_MOTION_DURATION.highlightHoldMs,
  noticeHoldMs: number = ADMIN_MOTION_DURATION.noticeHoldMs,
) {
  const [recentlyUpdatedId, setRecentlyUpdatedId] = useState<string | null>(null);
  const [flashVariant, setFlashVariant] = useState<'a' | 'b'>('a');
  const [notice, setNotice] = useState<AdminActionNotice | null>(null);

  const highlightTimerRef = useRef<number | undefined>(undefined);
  const noticeTimerRef = useRef<number | undefined>(undefined);

  const clearTimers = useCallback(() => {
    if (highlightTimerRef.current !== undefined) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = undefined;
    }
    if (noticeTimerRef.current !== undefined) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = undefined;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const clearUpdated = useCallback(() => {
    clearTimers();
    setRecentlyUpdatedId(null);
    setNotice(null);
  }, [clearTimers]);

  const markUpdated = useCallback(
    (
      id: string | number | null | undefined,
      label: string,
      detail?: string,
      tone: AdminActionNoticeTone = 'success',
    ) => {
      clearTimers();
      const normalizedId = id !== null && id !== undefined && String(id).trim() !== '' ? String(id) : null;
      setRecentlyUpdatedId(normalizedId);
      setFlashVariant((prev) => (prev === 'a' ? 'b' : 'a'));
      setNotice({
        id: normalizedId,
        label,
        detail,
        tone,
        timestamp: Date.now(),
      });

      if (typeof window !== 'undefined') {
        if (normalizedId) {
          highlightTimerRef.current = window.setTimeout(() => {
            setRecentlyUpdatedId(null);
            highlightTimerRef.current = undefined;
          }, holdMs);
        }
        noticeTimerRef.current = window.setTimeout(() => {
          setNotice(null);
          noticeTimerRef.current = undefined;
        }, Math.max(noticeHoldMs, holdMs));
      }
    },
    [clearTimers, holdMs, noticeHoldMs],
  );

  const isUpdated = useCallback(
    (id: string | number | null | undefined): boolean =>
      id !== null && id !== undefined && recentlyUpdatedId !== null && String(id) === recentlyUpdatedId,
    [recentlyUpdatedId],
  );

  const rowClassName = useCallback(
    (record: { id?: string | number; key?: string }): string => {
      const targetId = record.id ?? record.key;
      if (!isUpdated(targetId)) return '';
      return `admin-row-updated admin-row-updated--${flashVariant}`;
    },
    [flashVariant, isUpdated],
  );

  const cardClassName = useCallback(
    (id: string | number): string =>
      isUpdated(id)
        ? `admin-mobile-card admin-card-updated admin-card-updated--${flashVariant}`
        : 'admin-mobile-card',
    [flashVariant, isUpdated],
  );

  return {
    recentlyUpdatedId,
    notice,
    markUpdated,
    clearUpdated,
    isUpdated,
    rowClassName,
    cardClassName,
  };
}

/**
 * Returns capped CSS stagger delay for mobile Obsidian drawer menu entries.
 */
export function getMobileNavStaggerStyle(index: number): CSSProperties {
  return {
    '--nav-stagger-delay': `${Math.min(index, 12) * 22}ms`,
  } as CSSProperties;
}
