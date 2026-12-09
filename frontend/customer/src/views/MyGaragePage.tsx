'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { Check, CheckCircle2, Copy, Layers, Loader2, Lock, Trash2 } from 'lucide-react';
import { CustomerPageFrame } from '../components/ui/CustomerPageFrame';
import { EmptyPanel, ErrorPanel } from '../components/ui/ShowroomPrimitives';
import styles from '../components/ui/CustomerJourneys.module.css';
import {
  EASE_FAST,
  EASE_OUT_LUXURY,
  LAYOUT_GRID_TRANSITION,
  STATUS_FEEDBACK_MOTION,
  TAP_BUTTON,
} from '../lib/motionTokens';
import { deleteMyConfiguration, fetchMyConfigurations } from '../services/apiClient';
import { useAuthStore } from '../stores/authStore';
import { CONTACT_PRICE_LABEL, formatVnd } from '../utils/formatters';

async function copyShareCode(code: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(code);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = code;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    return true;
  } catch {
    return false;
  }
}

export function MyGaragePage() {
  const { user, isRestoringSession, openAuthModal } = useAuthStore();
  const queryClient = useQueryClient();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!copiedId) return;
    const t = window.setTimeout(() => setCopiedId(null), 1800);
    return () => window.clearTimeout(t);
  }, [copiedId]);

  const garageQuery = useQuery({
    queryKey: ['configurator', 'my-garage', user?.id],
    queryFn: fetchMyConfigurations,
    enabled: Boolean(user),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id }: { id: string; name: string }) => deleteMyConfiguration(id),
    onMutate: ({ id }) => {
      setDeletingId(id);
      setActionBanner(null);
    },
    onSuccess: (_data, vars) => {
      // Show success confirmation ONLY after backend HTTP 2xx confirms deletion
      setConfirmDeleteId(null);
      setActionBanner({
        kind: 'success',
        text: `Đã xóa bản cấu hình "${vars.name}" khỏi Garage của bạn.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['configurator', 'my-garage'] });
    },
    onError: () => {
      setActionBanner({
        kind: 'error',
        text: 'Không thể xóa bản cấu hình. Vui lòng thử lại.',
      });
    },
    onSettled: () => {
      setDeletingId(null);
    },
  });

  if (isRestoringSession) {
    return (
      <CustomerPageFrame title="Garage của tôi">
        <p className={styles.status} role="status">Đang khôi phục phiên đăng nhập…</p>
      </CustomerPageFrame>
    );
  }

  if (!user) {
    return (
      <CustomerPageFrame title="Garage của tôi">
        <section className={styles.access}>
          <Lock className="mb-3 h-7 w-7 text-[#ff818d]" aria-hidden="true" />
          <h2 className="text-xl font-bold">Mở lại cấu hình đã lưu</h2>
          <p>Đăng nhập AUTO360 để tiếp tục cấu hình xe, sao chép mã chia sẻ và quản lý Garage.</p>
          <div className={styles.actions}>
            <button type="button" onClick={() => openAuthModal('login')} className={`${styles.button} ${styles.primary}`}>
              Đăng nhập ngay
            </button>
          </div>
        </section>
      </CustomerPageFrame>
    );
  }

  return (
    <CustomerPageFrame
      title="Garage của tôi"
      description="Xem lại cấu hình đã lưu hoặc chia sẻ mã cấu hình."
      actions={
        <Link href="/configurator" className={`${styles.button} ${styles.primary}`}>
          <Layers className="h-4 w-4" aria-hidden="true" /> Tạo cấu hình mới
        </Link>
      }
    >
      <div>
        <AnimatePresence>
          {actionBanner && (
            <motion.div
              key={`${actionBanner.kind}-${actionBanner.text}`}
              role={actionBanner.kind === 'error' ? 'alert' : 'status'}
              {...STATUS_FEEDBACK_MOTION}
              className={`mb-5 flex items-center gap-2 rounded-[6px] border p-3.5 text-xs ${
                actionBanner.kind === 'success'
                  ? 'border-[#16A34A]/50 bg-[#16A34A]/10 text-[#86EFAC]'
                  : 'border-[#D71920]/50 bg-[#D71920]/10 text-[#F87171]'
              }`}
            >
              {actionBanner.kind === 'success' && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22C55E]" aria-hidden="true" />
              )}
              <span>{actionBanner.text}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {garageQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-64 animate-pulse rounded-[6px] border border-[#BFC3C9]/12 bg-[#121419]" />
            ))}
          </div>
        ) : garageQuery.isError ? (
          <ErrorPanel
            title="Không thể tải danh sách cấu hình"
            detail="Kết nối tới Configurator Service tạm gián đoạn. Vui lòng thử lại."
            onRetry={() => void garageQuery.refetch()}
            retrying={garageQuery.isFetching}
          />
        ) : garageQuery.data && garageQuery.data.length > 0 ? (
          <LayoutGroup id="garage-configs-grid">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              <AnimatePresence mode="popLayout" initial={false}>
                {garageQuery.data.map((cfg) => {
                  const isCopied = copiedId === cfg.id;
                  const isConfirmingDelete = confirmDeleteId === cfg.id;
                  const isDeleting = deletingId === cfg.id;
                  return (
                    <motion.article
                      key={cfg.id}
                      layout="position"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.16, ease: EASE_FAST } }}
                      transition={LAYOUT_GRID_TRANSITION}
                      className={`${styles.record} flex flex-col justify-between`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          {/* Interactive Share Code Copy Button with Swap Feedback */}
                          <motion.button
                            type="button"
                            whileTap={TAP_BUTTON}
                            onClick={() => {
                              void copyShareCode(cfg.shareCode).then((ok) => {
                                if (ok) setCopiedId(cfg.id);
                              });
                            }}
                            aria-label={`Sao chép mã chia sẻ ${cfg.shareCode}`}
                            title="Nhấn để sao chép mã chia sẻ"
                            className={styles.button}
                          >
                            <span className="sr-only" role="status" aria-live="polite">
                              {isCopied ? `Đã sao chép mã ${cfg.shareCode}` : ''}
                            </span>
                            <AnimatePresence mode="popLayout" initial={false}>
                              <motion.span
                                key={isCopied ? 'copied' : 'idle'}
                                initial={{ opacity: 0, filter: 'blur(2px)' }}
                                animate={{ opacity: 1, filter: 'blur(0px)', transition: { duration: 0.16, ease: EASE_OUT_LUXURY } }}
                                exit={{ opacity: 0, filter: 'blur(2px)', transition: { duration: 0.11, ease: EASE_FAST } }}
                                className="inline-flex items-center gap-1.5"
                              >
                                {isCopied ? (
                                  <>
                                    <Check className="h-3 w-3" aria-hidden="true" />
                                    <span>Đã sao chép</span>
                                  </>
                                ) : (
                                  <>
                                    <span>{cfg.shareCode}</span>
                                    <Copy className="h-3 w-3 opacity-75" aria-hidden="true" />
                                  </>
                                )}
                              </motion.span>
                            </AnimatePresence>
                          </motion.button>

                          {/* Inline Delete Confirmation */}
                          <AnimatePresence mode="popLayout" initial={false}>
                            {isConfirmingDelete ? (
                              <motion.div
                                key="delete-confirm"
                                {...STATUS_FEEDBACK_MOTION}
                                className="flex items-center gap-1.5"
                              >
                                <motion.button
                                  type="button"
                                  whileTap={TAP_BUTTON}
                                  disabled={isDeleting}
                                  onClick={() => deleteMutation.mutate({ id: cfg.id, name: cfg.name })}
                                  className={`${styles.button} ${styles.primary}`}
                                >
                                  {isDeleting && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                                  Xóa
                                </motion.button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className={styles.button}
                                >
                                  Hủy
                                </button>
                              </motion.div>
                            ) : (
                              <motion.button
                                key="delete-icon"
                                type="button"
                                whileTap={TAP_BUTTON}
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(cfg.id)}
                                aria-label={`Xóa cấu hình ${cfg.name}`}
                                className="cursor-pointer rounded p-1.5 text-[#8D929C] transition-colors hover:bg-white/5 hover:text-[#D71920] disabled:opacity-40"
                                title="Xóa cấu hình"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </motion.button>
                            )}
                          </AnimatePresence>
                        </div>

                        {cfg.thumbnailUrl && (
                          <img
                            src={cfg.thumbnailUrl}
                            alt=""
                            loading="lazy"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (!img.dataset.fallbackApplied) {
                                img.dataset.fallbackApplied = '1';
                                img.src = '/storage/images/poc-coupe-fallback.svg';
                              }
                            }}
                            className="mt-3 aspect-[2/1] w-full rounded-sm object-cover"
                          />
                        )}
                        <h2 className="mt-3 font-bold">
                          {cfg.name}
                        </h2>
                        <p className="mt-1 text-xs text-[#BFC3C9]">
                          {cfg.brandName} {cfg.modelName} — {cfg.variantName}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {cfg.items.slice(0, 5).map((item) => (
                            <span
                              key={item.optionId}
                              className="rounded-[4px] border border-[#BFC3C9]/15 bg-[#08090B] px-2 py-0.5 text-[10px] text-[#BFC3C9]"
                            >
                              {item.name}
                            </span>
                          ))}
                          {cfg.items.length > 5 && (
                            <span className="text-[10px] text-[#8D929C]">+{cfg.items.length - 5} mục khác</span>
                          )}
                        </div>
                      </div>

                      <div className="mt-6 border-t border-[#BFC3C9]/12 pt-4">
                        <div className="flex items-end justify-between gap-2">
                          <div>
                            <p className="text-[11px] text-[#8D929C]">Tổng giá cấu hình</p>
                            <p className="font-mono-tabular text-lg font-semibold text-[#F5F5F5]">
                              {cfg.basePrice > 0 ? formatVnd(cfg.grandTotal) : CONTACT_PRICE_LABEL}
                            </p>
                          </div>
                          <Link
                            href={`/configurator/share/${cfg.shareCode}`}
                            className={`${styles.button} ${styles.primary}`}
                          >
                            Mở lại 3D
                          </Link>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>
          </LayoutGroup>
        ) : (
          <EmptyPanel
            title="Bạn chưa lưu cấu hình 3D nào trong Garage"
            detail="Tùy biến màu sơn, mâm xe và nội thất trong Studio 3D để lưu lại hoặc chia sẻ mã cấu hình."
            action={
              <Link
                href="/configurator"
                className={`${styles.button} ${styles.primary}`}
              >
                Bắt đầu cấu hình xe 3D
              </Link>
            }
          />
        )}
      </div>
    </CustomerPageFrame>
  );
}
