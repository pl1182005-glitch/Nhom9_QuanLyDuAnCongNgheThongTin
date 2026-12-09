'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useAnimate } from 'motion/react';
import { Bell, Check, CheckCheck, RefreshCw, Sparkles } from 'lucide-react';
import {
  EASE_FAST,
  EASE_OUT_LUXURY,
  POPOVER_MOTION,
  TAP_BUTTON,
  TRANSITION_SPRING_TACTILE,
} from '../../lib/motionTokens';
import {
  fetchMyNotifications,
  fetchUnreadNotificationCount,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  type NotificationItem,
} from '../../services/apiClient';
import { useAuthStore } from '../../stores/authStore';
import styles from '../ui/CustomerJourneys.module.css';

export function triggerNotificationsRefresh() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('auto360:notifications-refresh'));
  }
}

const CATEGORY_LABELS: Record<string, string> = {
  Order: 'Đơn hàng',
  Payment: 'Thanh toán',
  Appointment: 'Lái thử',
  Promotion: 'Ưu đãi',
  System: 'Hệ thống',
};

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function NotificationBell() {
  const user = useAuthStore((s) => s.user);
  const [open, setOpen] = useState(false);
  const [allReadConfirmed, setAllReadConfirmed] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const prevUnreadRef = useRef<number>(0);
  const [badgeScope, animateBadge] = useAnimate<HTMLSpanElement>();
  const router = useRouter();
  const qc = useQueryClient();

  const unreadQuery = useQuery({
    queryKey: ['notifications', 'unread', user?.id],
    queryFn: fetchUnreadNotificationCount,
    enabled: Boolean(user),
    refetchInterval: 30_000,
    retry: false,
  });

  const listQuery = useQuery({
    queryKey: ['notifications', 'list', user?.id],
    queryFn: () => fetchMyNotifications(20),
    enabled: Boolean(user) && open,
    retry: false,
  });

  const markOneMut = useMutation({
    mutationFn: (id: string) => markNotificationReadApi(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllMut = useMutation({
    mutationFn: markAllNotificationsReadApi,
    onSuccess: () => {
      setAllReadConfirmed(true);
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const closePopover = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  useEffect(() => {
    if (!allReadConfirmed) return;
    const t = window.setTimeout(() => setAllReadConfirmed(false), 2400);
    return () => window.clearTimeout(t);
  }, [allReadConfirmed]);

  useEffect(() => {
    const onRefresh = () => {
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    };
    window.addEventListener('auto360:notifications-refresh', onRefresh);
    return () => window.removeEventListener('auto360:notifications-refresh', onRefresh);
  }, [qc]);

  const unread = unreadQuery.data?.unreadCount ?? 0;

  useEffect(() => {
    const prev = prevUnreadRef.current;
    prevUnreadRef.current = unread;
    if (unread > prev && unread > 0 && badgeScope.current && !prefersReducedMotion()) {
      void animateBadge(badgeScope.current, { scale: [1.3, 1] }, TRANSITION_SPRING_TACTILE);
    }
  }, [unread, animateBadge, badgeScope]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        closePopover(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePopover(true);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closePopover]);

  if (!user) return null;

  function handleSelect(item: NotificationItem) {
    if (!item.isRead) {
      markOneMut.mutate(item.id);
    }
    setOpen(false);
    if (item.actionUrl && item.actionUrl.startsWith('/')) {
      router.push(item.actionUrl);
    }
  }

  return (
    <div ref={panelRef} className="relative">
      <motion.button
        ref={triggerRef}
        type="button"
        whileTap={TAP_BUTTON}
        aria-label={`Thông báo${unread > 0 ? ` (${unread} chưa đọc)` : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? 'customer-notifications' : undefined}
        onClick={() => setOpen((o) => !o)}
        className="race-icon-button relative"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        <span aria-live="polite" className="sr-only">
          {unread > 0 ? `${unread} thông báo chưa đọc` : 'Không có thông báo mới'}
        </span>
        <AnimatePresence initial={false}>
          {unread > 0 && (
            <motion.span
              ref={badgeScope}
              key="unread-badge"
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.65 }}
              animate={{ opacity: 1, scale: 1, transition: TRANSITION_SPRING_TACTILE }}
              exit={{ opacity: 0, scale: 0.65, transition: { duration: 0.14, ease: EASE_FAST } }}
              className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D71920] px-1 font-mono-tabular text-[10px] font-bold text-[#F5F5F5]"
            >
              {unread > 9 ? '9+' : unread}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            id="customer-notifications"
            role="dialog"
            aria-label="Trung tâm thông báo"
            style={{ transformOrigin: 'top right' }}
            {...POPOVER_MOTION}
            className={styles.notification}
          >
            <div className="flex items-center justify-between border-b border-[#BFC3C9]/14 px-4 py-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-[#D71920]" aria-hidden="true" />
                <span className="text-xs font-semibold tracking-[0.12em] text-[#F5F5F5] uppercase">
                  Thông báo
                </span>
                {unread > 0 && (
                  <span className="rounded bg-[#D71920]/20 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#FF8A8E]">
                    {unread} mới
                  </span>
                )}
              </div>
              <AnimatePresence mode="popLayout" initial={false}>
                {allReadConfirmed ? (
                  <motion.span
                    key="all-read-done"
                    role="status"
                    initial={{ opacity: 0, filter: 'blur(2px)' }}
                    animate={{ opacity: 1, filter: 'blur(0px)', transition: { duration: 0.18, ease: EASE_OUT_LUXURY } }}
                    exit={{ opacity: 0, filter: 'blur(2px)', transition: { duration: 0.12 } }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#22C55E]"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Đã đọc hết
                  </motion.span>
                ) : unread > 0 ? (
                  <motion.button
                    key="mark-all-btn"
                    type="button"
                    whileTap={TAP_BUTTON}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => markAllMut.mutate()}
                    disabled={markAllMut.isPending}
                    className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#BFC3C9] transition-colors hover:bg-[#1E2025] hover:text-[#F5F5F5] disabled:opacity-50"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {markAllMut.isPending ? 'Đang xử lý...' : 'Đọc tất cả'}
                  </motion.button>
                ) : null}
              </AnimatePresence>
            </div>

            <div className="max-h-[360px] divide-y divide-[#BFC3C9]/10 overflow-y-auto">
              {listQuery.isLoading ? (
                <div className="space-y-2.5 p-4">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-14 animate-pulse rounded bg-[#1E2025]/80" />
                  ))}
                </div>
              ) : listQuery.isError ? (
                <div className="p-5 text-center">
                  <p className="text-xs text-[#BFC3C9]">Không tải được danh sách thông báo.</p>
                  <motion.button
                    type="button"
                    whileTap={TAP_BUTTON}
                    onClick={() => void listQuery.refetch()}
                    className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#BFC3C9]/25 px-3 py-1.5 text-[11px] font-medium text-[#F5F5F5] hover:border-[#F5F5F5]"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Thử lại
                  </motion.button>
                </div>
              ) : !listQuery.data || listQuery.data.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#8D929C]">
                  Bạn chưa có thông báo mới nào.
                </div>
              ) : (
                listQuery.data.map((n, idx) => (
                  <motion.button
                    key={n.id}
                    type="button"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{
                      opacity: n.isRead ? 0.78 : 1,
                      y: 0,
                      transition: {
                        duration: 0.18,
                        delay: Math.min(idx * 0.02, 0.12),
                        ease: EASE_OUT_LUXURY,
                      },
                    }}
                    onClick={() => handleSelect(n)}
                    className={`block w-full cursor-pointer px-4 py-3 text-left transition-colors hover:bg-[#1E2025] ${
                      n.isRead ? '' : 'bg-[#141518]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded border border-[#BFC3C9]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#BFC3C9] uppercase">
                        {CATEGORY_LABELS[n.category] || n.category}
                      </span>
                      <span className="flex items-center gap-1.5 text-[10px] text-[#8D929C]">
                        <AnimatePresence initial={false}>
                          {!n.isRead && (
                            <motion.span
                              key="dot"
                              initial={{ opacity: 0, scale: 0.5 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.5 }}
                              className="h-2 w-2 rounded-full bg-[#D71920]"
                              aria-hidden="true"
                            />
                          )}
                        </AnimatePresence>
                        {new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(
                          new Date(n.createdAtUtc),
                        )}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-[#F5F5F5]">{n.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[#BFC3C9]">
                      {n.message}
                    </p>
                  </motion.button>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
