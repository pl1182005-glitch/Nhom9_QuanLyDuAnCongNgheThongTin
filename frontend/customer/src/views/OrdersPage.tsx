'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  FileText,
  Layers,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  cancelMyOrderApi,
  createOrderApi,
  extractApiErrorMessage,
  fetchMyOrders,
  fetchMyQuotations,
  payOrderDepositApi,
  type OrderDto,
  type QuotationDto,
} from '../services/apiClient';
import { useAuthStore } from '../stores/authStore';
import { CustomerPageFrame } from '../components/ui/CustomerPageFrame';
import { EmptyPanel, ErrorPanel } from '../components/ui/ShowroomPrimitives';
import styles from '../components/ui/CustomerJourneys.module.css';
import {
  EASE_FAST,
  EASE_OUT_LUXURY,
  LAYOUT_GRID_TRANSITION,
  SPEC_SWAP_MOTION,
  STATUS_FEEDBACK_MOTION,
  STEP_SLIDE_VARIANTS,
  TAP_BUTTON,
  TRANSITION_MODERATE,
  TRANSITION_SPRING_TACTILE,
} from '../lib/motionTokens';
import { formatVnd } from '../utils/formatters';

const STATUS_META: Record<string, { label: string; badgeClass: string }> = {
  PendingDeposit: { label: 'Chờ đặt cọc', badgeClass: 'border-[#D97706]/50 bg-[#D97706]/15 text-[#F59E0B]' },
  DepositPaid: { label: 'Đã đặt cọc', badgeClass: 'border-[#16A34A]/50 bg-[#16A34A]/15 text-[#22C55E]' },
  Processing: { label: 'Đang xử lý', badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300' },
  Preparing: { label: 'Đang chuẩn bị xe', badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-300' },
  ReadyForDelivery: { label: 'Sẵn sàng bàn giao', badgeClass: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300' },
  Delivered: { label: 'Đã bàn giao', badgeClass: 'border-[#16A34A]/60 bg-[#16A34A]/20 text-[#22C55E]' },
  Cancelled: { label: 'Đã hủy', badgeClass: 'border-[#D71920]/50 bg-[#D71920]/15 text-[#F87171]' },
  Refunded: { label: 'Đã hoàn tiền', badgeClass: 'border-[#BFC3C9]/40 bg-[#BFC3C9]/10 text-[#BFC3C9]' },
};

const PAYMENT_METHODS = [
  { value: 'BankTransferSandbox', label: 'Chuyển khoản ngân hàng (Sandbox)' },
  { value: 'CardSandbox', label: 'Thẻ Visa / Mastercard (Sandbox)' },
  { value: 'EWalletSandbox', label: 'Ví điện tử (Sandbox)' },
];

function generateIdempotencyKey(orderCode: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `dep-${orderCode}-${rand}`;
}

function getOrCreatePersistedKey(orderId: string, orderCode: string, paymentMethod: string): string {
  const storageKey = `auto360:idem:${orderId}:${paymentMethod}`;
  try {
    const existing = window.sessionStorage.getItem(storageKey);
    if (existing) return existing;
    const fresh = generateIdempotencyKey(orderCode);
    window.sessionStorage.setItem(storageKey, fresh);
    return fresh;
  } catch {
    return generateIdempotencyKey(orderCode);
  }
}

function clearPersistedKey(orderId: string, paymentMethod: string): void {
  try {
    window.sessionStorage.removeItem(`auto360:idem:${orderId}:${paymentMethod}`);
  } catch {
    // ignore storage denial
  }
}

function formatDateTimeVn(iso: string): string {
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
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

function CopyCodePill({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(t);
  }, [copied]);

  return (
    <motion.button
      type="button"
      whileTap={TAP_BUTTON}
      onClick={() => {
        void copyText(code).then((ok) => {
          if (ok) setCopied(true);
        });
      }}
      aria-label={`Sao chép ${label} ${code}`}
      title="Nhấn để sao chép"
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-2 py-0.5 font-mono-tabular text-xs font-semibold transition-colors ${
        copied
          ? 'border-[#16A34A]/50 bg-[#16A34A]/15 text-[#22C55E]'
          : 'border-[#D71920]/30 bg-[#08090B] text-[#D71920] hover:border-[#D71920]'
      }`}
    >
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? `Đã sao chép ${code}` : ''}
      </span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={copied ? 'copied' : 'code'}
          initial={{ opacity: 0, filter: 'blur(2px)' }}
          animate={{ opacity: 1, filter: 'blur(0px)', transition: { duration: 0.16, ease: EASE_OUT_LUXURY } }}
          exit={{ opacity: 0, filter: 'blur(2px)', transition: { duration: 0.11, ease: EASE_FAST } }}
          className="inline-flex items-center gap-1"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3" aria-hidden="true" />
              <span>Đã sao chép</span>
            </>
          ) : (
            <>
              <span>{code}</span>
              <Copy className="h-3 w-3 opacity-70" aria-hidden="true" />
            </>
          )}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}

function OrderCard({
  order,
  isHighlighted,
  defaultExpanded,
  onOrderUpdated,
}: {
  order: OrderDto;
  isHighlighted: boolean;
  defaultExpanded: boolean;
  onOrderUpdated: () => void;
}) {
  const [paymentMethod, setPaymentMethod] = useState('BankTransferSandbox');
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    getOrCreatePersistedKey(order.id, order.orderCode, 'BankTransferSandbox'),
  );
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(defaultExpanded);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setIdempotencyKey(getOrCreatePersistedKey(order.id, order.orderCode, paymentMethod));
  }, [order.id, order.orderCode, paymentMethod]);

  const payMutation = useMutation({
    mutationFn: (outcome: 'Success' | 'Fail') => {
      const keyForCall = outcome === 'Fail' ? `${idempotencyKey}-fail` : idempotencyKey;
      return payOrderDepositApi(order.id, { paymentMethod, simulateOutcome: outcome }, keyForCall);
    },
    onSuccess: (res) => {
      clearPersistedKey(order.id, paymentMethod);
      setTimelineOpen(true);
      if (res.compensationTriggered) {
        setFeedback({
          kind: 'error',
          text: `Thanh toán mô phỏng bị từ chối (${res.payment.paymentCode}). Saga bù trừ đã tự động hủy đơn và giải phóng VIN về kho.`,
        });
      } else {
        setFeedback({
          kind: 'success',
          text: `Đặt cọc Sandbox thành công (${res.payment.paymentCode} · ${res.payment.providerTransactionRef ?? 'SANDBOX'}). Đơn đã chuyển sang Đã đặt cọc.`,
        });
      }
      onOrderUpdated();
    },
    onError: (err) => {
      setFeedback({
        kind: 'error',
        text: extractApiErrorMessage(err, 'Không thể xử lý thanh toán đặt cọc Sandbox.'),
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelMyOrderApi(order.id, 'Khách hàng hủy đơn chờ cọc trên Customer Portal.'),
    onSuccess: () => {
      clearPersistedKey(order.id, paymentMethod);
      setConfirmCancel(false);
      setTimelineOpen(true);
      setFeedback({ kind: 'success', text: 'Đã hủy đơn hàng và giải phóng xe giữ chỗ (nếu có).' });
      onOrderUpdated();
    },
    onError: (err) => {
      setFeedback({
        kind: 'error',
        text: extractApiErrorMessage(err, 'Không thể hủy đơn hàng.'),
      });
    },
  });

  const statusMeta = STATUS_META[order.status] ?? {
    label: order.status,
    badgeClass: 'border-[#BFC3C9]/30 bg-[#1E2025] text-[#BFC3C9]',
  };

  const holdExpired =
    Boolean(order.reservationExpiresAtUtc) &&
    new Date(order.reservationExpiresAtUtc!).getTime() <= Date.now();

  const methodSelectId = `pay-method-${order.id}`;
  const idemInputId = `idem-key-${order.id}`;
  const timelineRegionId = `order-timeline-${order.id}`;

  return (
    <motion.article
      layout="position"
      transition={LAYOUT_GRID_TRANSITION}
      data-highlight={isHighlighted}
      className={styles.record}
    >
      {/* Top bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#BFC3C9]/12 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CopyCodePill code={order.orderCode} label="mã đơn hàng" />
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={order.status}
                {...SPEC_SWAP_MOTION}
                className={`rounded border px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.12em] uppercase ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </motion.span>
            </AnimatePresence>
            <span className="rounded border border-[#BFC3C9]/18 bg-[#08090B] px-2.5 py-0.5 text-[10px] tracking-[0.12em] text-[#BFC3C9] uppercase">
              {order.fulfillmentType === 'InStock' ? 'Xe sẵn kho' : 'Đặt sản xuất 3D'}
            </span>
            {order.vin && (
              <span className="rounded border border-[#16A34A]/35 bg-[#16A34A]/10 px-2.5 py-0.5 font-mono-tabular text-[10px] text-[#22C55E]">
                VIN: {order.vin}
              </span>
            )}
          </div>
          <h2 className="font-display mt-2 text-xl font-semibold text-[#F5F5F5]">
            {order.brandName} {order.modelName} — {order.variantName}
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-[#8D929C]">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-[#BFC3C9]" aria-hidden="true" />
              {order.showroomName} ({order.showroomCode})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {formatDateTimeVn(order.createdAtUtc)}
            </span>
            {order.status === 'PendingDeposit' && order.reservationExpiresAtUtc && (
              <span className={`font-mono-tabular text-[11px] ${holdExpired ? 'text-[#F87171]' : 'text-[#F59E0B]'}`}>
                {holdExpired
                  ? 'Hết hạn giữ VIN'
                  : `Giữ VIN đến ${formatDateTimeVn(order.reservationExpiresAtUtc)}`}
              </span>
            )}
            {order.shareCode && (
              <Link
                href={`/configurator/share/${order.shareCode}`}
                className="inline-flex items-center gap-1 font-mono-tabular text-[#D71920] hover:underline"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                3D Config: {order.shareCode}
              </Link>
            )}
          </div>
        </div>

        <div className="sm:text-right">
          <p className="text-[10px] tracking-[0.16em] text-[#8D929C] uppercase">Tổng giá trị đơn hàng</p>
          <p className="font-mono-tabular mt-0.5 text-xl font-semibold text-[#F5F5F5]">
            {formatVnd(order.grandTotal)}
          </p>
          <p className="font-mono-tabular mt-0.5 text-xs text-[#D71920]">
            Đặt cọc yêu cầu: {formatVnd(order.depositAmount)}
          </p>
        </div>
      </div>

      {/* Configured Options Snapshot */}
      {order.items.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {order.items.map((item) => (
            <span
              key={item.optionCode}
              className="rounded border border-[#BFC3C9]/14 bg-[#08090B] px-2.5 py-1 text-[11px] text-[#BFC3C9]"
            >
              {item.optionName}{' '}
              <span className="font-mono-tabular text-[#8D929C]">
                ({item.isIncludedFree ? '0 ₫ · Gói' : `+${formatVnd(item.effectivePriceDelta)}`})
              </span>
            </span>
          ))}
        </div>
      )}

      {/* Backend-confirmed Feedback banner */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            key={`${feedback.kind}-${feedback.text}`}
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            {...STATUS_FEEDBACK_MOTION}
            className={`mt-4 flex items-start gap-2.5 rounded border p-3.5 text-xs ${
              feedback.kind === 'success'
                ? 'border-[#16A34A]/50 bg-[#16A34A]/10 text-[#22C55E]'
                : 'border-[#D71920]/50 bg-[#D71920]/10 text-[#F87171]'
            }`}
          >
            {feedback.kind === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sandbox Deposit Checkout Panel when PendingDeposit */}
      <AnimatePresence initial={false}>
        {order.status === 'PendingDeposit' && (
          <motion.div
            key="deposit-panel"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto', transition: TRANSITION_MODERATE }}
            exit={{ opacity: 0, height: 0, transition: { duration: 0.2, ease: EASE_FAST } }}
            className="overflow-hidden"
          >
            <div className={`${styles.deposit} mt-5`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                  <h3 className="font-bold text-[#F5F5F5]">
                    Thanh toán đặt cọc
                  </h3>
                </div>
                <span className="rounded bg-[#D97706]/20 px-2 py-0.5 font-mono-tabular text-[10px] text-[#F59E0B] uppercase">
                  Thanh toán mô phỏng
                </span>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-[#BFC3C9]">
                Tiền đặt cọc theo đơn hàng{' '}
                <strong className="font-mono-tabular text-[#F5F5F5]">{formatVnd(order.depositAmount)}</strong>
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <label htmlFor={methodSelectId} className="block text-[10px] tracking-[0.14em] text-[#8D929C] uppercase">
                    Phương thức mô phỏng
                  </label>
                  <select
                    id={methodSelectId}
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    disabled={payMutation.isPending}
                    className="mt-1.5 h-10 w-full rounded border border-[#BFC3C9]/20 bg-[#141518] px-3 text-xs text-[#F5F5F5] outline-none focus:border-[#D71920]"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={idemInputId} className="block text-[10px] tracking-[0.14em] text-[#8D929C] uppercase">
                    Idempotency-Key bảo vệ giao dịch
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      id={idemInputId}
                      type="text"
                      readOnly
                      value={idempotencyKey}
                      className="h-10 w-full rounded border border-[#BFC3C9]/15 bg-[#08090B] px-3 font-mono-tabular text-[11px] text-[#BFC3C9]"
                    />
                    <motion.button
                      type="button"
                      whileTap={TAP_BUTTON}
                      disabled={payMutation.isPending}
                      aria-label="Tạo Idempotency-Key mới"
                      onClick={() => {
                        clearPersistedKey(order.id, paymentMethod);
                        setIdempotencyKey(getOrCreatePersistedKey(order.id, order.orderCode, paymentMethod));
                      }}
                      title="Tạo Idempotency-Key mới"
                      className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded border border-[#BFC3C9]/20 text-[#BFC3C9] transition-colors hover:border-[#F5F5F5] hover:text-[#F5F5F5] disabled:opacity-45"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    </motion.button>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  disabled={payMutation.isPending || cancelMutation.isPending || holdExpired}
                  onClick={() => payMutation.mutate('Success')}
                  className={`${styles.button} ${styles.primary}`}
                >
                  {payMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{payMutation.isPending ? 'Đang xử lý...' : `Thanh toán cọc ${formatVnd(order.depositAmount)}`}</span>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  disabled={payMutation.isPending || cancelMutation.isPending || holdExpired}
                  onClick={() => payMutation.mutate('Fail')}
                  className={styles.button}
                >
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Mô phỏng từ chối
                </motion.button>

                <div className="ml-auto">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {confirmCancel ? (
                      <motion.div
                        key="confirm-cancel-group"
                        {...STATUS_FEEDBACK_MOTION}
                        className="flex items-center gap-2"
                      >
                        <span className="text-[11px] text-[#F87171]">Xác nhận hủy đơn?</span>
                        <motion.button
                          type="button"
                          whileTap={TAP_BUTTON}
                          disabled={cancelMutation.isPending}
                          onClick={() => cancelMutation.mutate()}
                          className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#D71920] px-3 py-1.5 text-[11px] font-semibold text-white uppercase disabled:opacity-50"
                        >
                          {cancelMutation.isPending && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                          Đồng ý hủy
                        </motion.button>
                        <button
                          type="button"
                          disabled={cancelMutation.isPending}
                          onClick={() => setConfirmCancel(false)}
                          className="cursor-pointer rounded border border-[#BFC3C9]/20 px-3 py-1.5 text-[11px] text-[#BFC3C9] uppercase hover:text-white"
                        >
                          Quay lại
                        </button>
                      </motion.div>
                    ) : (
                      <motion.button
                        key="trigger-cancel-btn"
                        type="button"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        disabled={payMutation.isPending || cancelMutation.isPending}
                        onClick={() => setConfirmCancel(true)}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[#8D929C] uppercase transition-colors hover:text-[#F87171]"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Hủy đơn chờ cọc
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expandable Order Timeline & Saga Telemetry Disclosure */}
      <div className="mt-5 border-t border-[#BFC3C9]/12 pt-4">
        <button
          type="button"
          aria-expanded={timelineOpen}
          aria-controls={timelineRegionId}
          onClick={() => setTimelineOpen((v) => !v)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[4px] py-1 text-left transition-colors hover:text-white"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[11px] font-semibold tracking-[0.14em] text-[#BFC3C9] uppercase">
              Lịch sử đơn hàng ({order.history.length} mốc)
            </span>
            {order.sagaState && (
              <span className="rounded border border-[#BFC3C9]/18 bg-[#08090B] px-2 py-0.5 font-mono-tabular text-[10px] text-[#D2D6DC]">
                Saga: {order.sagaState.currentState}
              </span>
            )}
          </div>
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 text-[#8D929C] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              timelineOpen ? 'rotate-180 text-[#F5F5F5]' : ''
            }`}
          />
        </button>

        <AnimatePresence initial={false}>
          {timelineOpen && (
            <motion.div
              id={timelineRegionId}
              key="timeline-disclosure"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1, transition: TRANSITION_MODERATE }}
              exit={{ height: 0, opacity: 0, transition: { duration: 0.2, ease: EASE_FAST } }}
              className="overflow-hidden"
            >
              <div className="mt-3.5 grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  <ol className="space-y-2.5">
                    {order.history.map((h) => (
                      <li key={h.id} className="flex items-start gap-2.5 text-xs">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D71920]" aria-hidden="true" />
                        <div className="flex-1">
                          <span className="font-mono-tabular text-[11px] text-[#F5F5F5]">
                            {h.fromStatus} → {h.toStatus}
                          </span>
                          <span className="mx-2 text-[#727780]">·</span>
                          <span className="text-[#BFC3C9]">{h.reason}</span>
                          <p className="mt-0.5 text-[10px] text-[#8D929C]">
                            {formatDateTimeVn(h.changedAtUtc)} · {h.actorName}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                {order.sagaState && (
                  <div className="rounded border border-[#BFC3C9]/12 bg-[#08090B] p-3.5 lg:col-span-4">
                    <p className="text-[10px] font-semibold tracking-[0.18em] text-[#8D929C] uppercase">
                      Order Saga Telemetry
                    </p>
                    <dl className="mt-2 space-y-1.5 text-[11px]">
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#8D929C]">Saga State</dt>
                        <dd className="font-mono-tabular text-[#F5F5F5]">{order.sagaState.currentState}</dd>
                      </div>
                      {order.paymentCode && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#8D929C]">Mã giao dịch</dt>
                          <dd className="font-mono-tabular text-[#22C55E]">{order.paymentCode}</dd>
                        </div>
                      )}
                      {order.sagaState.compensationReason && (
                        <div className="border-t border-[#BFC3C9]/10 pt-1.5 text-[#F87171]">
                          Bù trừ: {order.sagaState.compensationReason}
                        </div>
                      )}
                      {order.sagaState.requiresReconciliation && (
                        <div className="border-t border-[#D97706]/30 pt-1.5 text-[#F59E0B]">
                          Cần đối soát Kế toán: {order.sagaState.reconciliationNote}
                        </div>
                      )}
                    </dl>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.article>
  );
}

function QuotationCard({
  quotation,
  onOrderCreated,
}: {
  quotation: QuotationDto;
  onOrderCreated: (orderId: string) => void;
}) {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const isExpired = new Date(quotation.expiresAtUtc).getTime() <= Date.now();

  const convertMutation = useMutation({
    mutationFn: () =>
      createOrderApi({
        showroomId: quotation.showroomId,
        quotationId: quotation.id,
        fulfillmentType: 'InStock',
        allowMadeToOrderFallback: true,
      }),
    onSuccess: (order) => {
      setErrorMsg(null);
      onOrderCreated(order.id);
    },
    onError: (err) => {
      setErrorMsg(extractApiErrorMessage(err, 'Không thể chuyển báo giá thành đơn hàng.'));
    },
  });

  return (
    <motion.article
      layout="position"
      transition={LAYOUT_GRID_TRANSITION}
      className={styles.record}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CopyCodePill code={quotation.quotationCode} label="mã báo giá" />
            <span
              className={`rounded border px-2 py-0.5 text-[10px] ${
                isExpired
                  ? 'border-[#D71920]/50 bg-[#D71920]/15 text-[#F87171]'
                  : 'border-[#BFC3C9]/20 bg-[#08090B] text-[#BFC3C9]'
              }`}
            >
              {isExpired ? 'Đã hết hạn' : `Hiệu lực đến ${formatDateTimeVn(quotation.expiresAtUtc)}`}
            </span>
          </div>
          <h2 className="font-display mt-2 text-lg font-semibold text-[#F5F5F5]">
            {quotation.brandName} {quotation.modelName} — {quotation.variantName}
          </h2>
          <p className="mt-1 text-xs text-[#8D929C]">
            {quotation.showroomName} ({quotation.showroomCode})
            {quotation.shareCode ? ` · Config ${quotation.shareCode}` : ''}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="font-mono-tabular text-lg font-semibold text-[#F5F5F5]">{formatVnd(quotation.grandTotal)}</p>
          <p className="font-mono-tabular text-xs text-[#BFC3C9]">Đặt cọc: {formatVnd(quotation.depositAmount)}</p>
        </div>
      </div>

      <AnimatePresence>
        {errorMsg && (
          <motion.p key="quote-err" role="alert" {...STATUS_FEEDBACK_MOTION} className="mt-3 text-xs text-[#F87171]">
            {errorMsg}
          </motion.p>
        )}
      </AnimatePresence>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#BFC3C9]/12 pt-4">
        <span className="text-[11px] text-[#8D929C]">{quotation.items.length} tùy chọn đã khóa giá</span>
        <motion.button
          type="button"
          whileTap={TAP_BUTTON}
          disabled={convertMutation.isPending || isExpired}
          onClick={() => convertMutation.mutate()}
          className={`${styles.button} ${styles.primary}`}
        >
          {convertMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          <span>
            {isExpired
              ? 'Báo giá đã hết hạn'
              : convertMutation.isPending
                ? 'Đang giữ xe & tạo đơn...'
                : 'Đặt cọc giữ xe từ báo giá này'}
          </span>
        </motion.button>
      </div>
    </motion.article>
  );
}

export function OrdersPage() {
  const { user, isRestoringSession, openAuthModal } = useAuthStore();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname() ?? '/orders';
  const queryClient = useQueryClient();
  const [tabDirection, setTabDirection] = useState<1 | -1>(1);

  const activeTab = searchParams.get('tab') === 'quotations' ? 'quotations' : 'orders';
  const highlightedOrderId = searchParams.get('highlight');

  const updateParams = (record: Record<string, string>) => {
    const nextTab = record.tab === 'quotations' ? 'quotations' : 'orders';
    setTabDirection(nextTab === 'quotations' ? 1 : -1);
    const qs = new URLSearchParams(record).toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const ordersQuery = useQuery({
    queryKey: ['sales', 'my-orders', user?.id ?? 'anon'],
    queryFn: fetchMyOrders,
    enabled: Boolean(user),
  });

  const quotationsQuery = useQuery({
    queryKey: ['sales', 'my-quotations', user?.id ?? 'anon'],
    queryFn: fetchMyQuotations,
    enabled: Boolean(user),
  });

  const handleRefresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['sales'] });
    void queryClient.invalidateQueries({ queryKey: ['inventory'] });
  };

  const pendingCount = useMemo(
    () => ordersQuery.data?.filter((o) => o.status === 'PendingDeposit').length ?? 0,
    [ordersQuery.data],
  );

  const isRefreshing = ordersQuery.isFetching || quotationsQuery.isFetching;

  if (isRestoringSession) {
    return (
      <CustomerPageFrame title="Đơn hàng & Báo giá">
        <p role="status" className={styles.status}>Đang khôi phục phiên đăng nhập…</p>
      </CustomerPageFrame>
    );
  }

  if (!user) {
    return (
      <CustomerPageFrame title="Đơn hàng & Báo giá">
        <section className={styles.access}>
          <FileText className="mb-3 h-7 w-7 text-[#ff818d]" aria-hidden="true" />
          <h2 className="text-xl font-bold">Theo dõi đơn hàng của tôi</h2>
          <p>Đăng nhập AUTO360 để xem tiến độ giữ xe, báo giá và trạng thái đặt cọc.</p>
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
        title="Đơn hàng & Báo giá"
        description="Theo dõi trạng thái giữ xe và đặt cọc, hoặc tiếp tục từ báo giá đã nhận."
        actions={
          <>
            <motion.button
              type="button"
              whileTap={TAP_BUTTON}
              onClick={handleRefresh}
              className={styles.button}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Làm mới
            </motion.button>
            <Link
              href="/configurator"
              className={`${styles.button} ${styles.primary}`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Cấu hình xe mới
            </Link>
          </>
        }
      >
      <div>
        {/* Gliding Tabs */}
        <LayoutGroup id="orders-tabs">
          <div
            className={styles.actions}
            role="tablist"
            aria-label="Danh mục đơn hàng và báo giá"
          >
            {[
              { id: 'orders' as const, label: `Đơn hàng (${ordersQuery.data?.length ?? 0})`, badge: pendingCount > 0 ? `${pendingCount} chờ cọc` : null },
              { id: 'quotations' as const, label: `Báo giá đã nhận (${quotationsQuery.data?.length ?? 0})`, badge: null },
            ].map((t) => {
              const active = activeTab === t.id;
              return (
                <motion.button
                  key={t.id}
                  type="button"
                  role="tab"
                  whileTap={TAP_BUTTON}
                  aria-selected={active}
                  onClick={() => updateParams({ tab: t.id })}
                  className={styles.button}
                >
                  <span className="relative z-10">{t.label}</span>
                  {t.badge && (
                    <span className="relative z-10 rounded bg-[#D71920] px-1.5 py-0.5 font-mono-tabular text-[10px] text-white">
                      {t.badge}
                    </span>
                  )}
                </motion.button>
              );
            })}
          </div>
        </LayoutGroup>

        {/* Directional Tab Content */}
        <div className="mt-6">
          <AnimatePresence mode="wait" initial={false} custom={tabDirection}>
            {activeTab === 'orders' ? (
              <motion.div
                key="orders-tabpanel"
                role="tabpanel"
                custom={tabDirection}
                variants={STEP_SLIDE_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                className="space-y-5"
              >
                {ordersQuery.isLoading ? (
                  <div className="space-y-4">
                    {[0, 1].map((i) => (
                      <div key={i} className="h-56 animate-pulse rounded-[6px] border border-[#BFC3C9]/12 bg-[#141518]" />
                    ))}
                  </div>
                ) : ordersQuery.isError ? (
                  <ErrorPanel
                    title="Không thể tải danh sách đơn hàng"
                    detail="Kết nối tới Sales Service đang gián đoạn. Vui lòng thử làm mới lại."
                    onRetry={() => void ordersQuery.refetch()}
                    retrying={ordersQuery.isFetching}
                  />
                ) : ordersQuery.data && ordersQuery.data.length > 0 ? (
                  ordersQuery.data.map((order, idx) => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      isHighlighted={highlightedOrderId === order.id}
                      defaultExpanded={highlightedOrderId ? highlightedOrderId === order.id : idx === 0}
                      onOrderUpdated={handleRefresh}
                    />
                  ))
                ) : (
                  <EmptyPanel
                    title="Bạn chưa có đơn đặt xe nào"
                    detail="Hãy tùy biến chiếc xe trong mơ tại Showroom 3D, chọn chi nhánh và tiến hành đặt cọc giữ xe VIN."
                    action={
                      <Link
                        href="/configurator"
                        className={`${styles.button} ${styles.primary}`}
                      >
                        Khám phá Showroom 3D
                      </Link>
                    }
                  />
                )}
              </motion.div>
            ) : (
              <motion.div
                key="quotations-tabpanel"
                role="tabpanel"
                custom={tabDirection}
                variants={STEP_SLIDE_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                className="space-y-4"
              >
                {quotationsQuery.isLoading ? (
                  <div className="space-y-4">
                    {[0, 1].map((i) => (
                      <div key={i} className="h-44 animate-pulse rounded-[6px] border border-[#BFC3C9]/12 bg-[#141518]" />
                    ))}
                  </div>
                ) : quotationsQuery.isError ? (
                  <ErrorPanel
                    title="Không thể tải danh sách báo giá"
                    detail="Kết nối tới Sales Service đang gián đoạn. Vui lòng thử làm mới lại."
                    onRetry={() => void quotationsQuery.refetch()}
                    retrying={quotationsQuery.isFetching}
                  />
                ) : quotationsQuery.data && quotationsQuery.data.length > 0 ? (
                  quotationsQuery.data.map((q) => (
                    <QuotationCard
                      key={q.id}
                      quotation={q}
                      onOrderCreated={(orderId) => {
                        handleRefresh();
                        updateParams({ tab: 'orders', highlight: orderId });
                      }}
                    />
                  ))
                ) : (
                  <EmptyPanel
                    title="Chưa có báo giá nào được lưu"
                    detail="Bạn có thể nhận báo giá khóa giá 7 ngày trực tiếp từ trang Cấu hình 3D."
                    action={
                      <Link
                        href="/configurator"
                        className={`${styles.button} ${styles.primary}`}
                      >
                        Mở Studio 3D
                      </Link>
                    }
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </CustomerPageFrame>
  );
}
