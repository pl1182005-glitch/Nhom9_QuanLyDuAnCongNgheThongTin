'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  SPEC_SWAP_MOTION,
  STATUS_FEEDBACK_MOTION,
  STEP_SLIDE_VARIANTS,
  TAP_BUTTON,
  TAP_CARD,
  TRANSITION_SPRING_TACTILE,
} from '../../lib/motionTokens';
import {
  createOrderApi,
  createQuotationApi,
  extractApiErrorMessage,
  fetchInventoryAvailability,
  fetchShowrooms,
  type OrderDto,
  type QuotationDto,
} from '../../services/apiClient';
import { CONTACT_PRICE_LABEL, formatVnd, hasConfirmedPricing } from '../../utils/formatters';
import { CustomerDialog } from '../ui/CustomerDialog';
import styles from '../ui/CustomerJourneys.module.css';

interface CheckoutDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  carVariantId: string;
  shareCode: string | null;
  selectedOptionCodes: string[];
  basePrice: number;
  optionsTotal: number;
  packageSavings: number;
  grandTotal: number;
  depositAmount: number;
}

const CHECKOUT_STEPS = [
  { id: 1 as const, label: 'Showroom & VIN' },
  { id: 2 as const, label: 'Báo giá / Đặt cọc' },
  { id: 3 as const, label: 'Xác nhận' },
];

export function CheckoutDrawerModal({
  isOpen,
  onClose,
  brandName,
  modelName,
  modelSlug,
  variantName,
  carVariantId,
  shareCode,
  selectedOptionCodes,
  basePrice,
  optionsTotal,
  packageSavings,
  grandTotal,
  depositAmount,
}: CheckoutDrawerModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [{ step, direction }, setStepState] = useState<{ step: 1 | 2 | 3; direction: 1 | -1 }>({
    step: 1,
    direction: 1,
  });
  const [selectedShowroomId, setSelectedShowroomId] = useState<string>('');
  const [fulfillmentType, setFulfillmentType] = useState<'InStock' | 'MadeToOrder'>('InStock');
  const [allowFallback, setAllowFallback] = useState(true);
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdQuotation, setCreatedQuotation] = useState<QuotationDto | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderDto | null>(null);

  const optionSignature = selectedOptionCodes.join('|');

  const goToStep = (next: 1 | 2 | 3) => {
    setStepState((prev) => ({
      step: next,
      direction: next >= prev.step ? 1 : -1,
    }));
  };

  const showroomsQuery = useQuery({
    queryKey: ['inventory', 'showrooms'],
    queryFn: fetchShowrooms,
    enabled: isOpen,
  });

  const availabilityQuery = useQuery({
    queryKey: ['inventory', 'availability', modelSlug],
    queryFn: () => fetchInventoryAvailability(modelSlug),
    enabled: isOpen && Boolean(modelSlug),
  });

  // Reset transient modal state whenever modal opens or target vehicle/configuration changes
  useEffect(() => {
    if (isOpen) {
      setStepState({ step: 1, direction: 1 });
      setErrorMsg(null);
      setCreatedQuotation(null);
      setCreatedOrder(null);
    }
  }, [isOpen, carVariantId, modelSlug, shareCode, optionSignature]);

  useEffect(() => {
    if (isOpen && !selectedShowroomId && showroomsQuery.data && showroomsQuery.data.length > 0) {
      setSelectedShowroomId(showroomsQuery.data[0].id);
    }
  }, [isOpen, selectedShowroomId, showroomsQuery.data]);

  const availabilityByShowroom = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of availabilityQuery.data ?? []) {
      map.set(row.showroomId, row.availableCount);
    }
    return map;
  }, [availabilityQuery.data]);

  const selectedShowroom = useMemo(
    () => showroomsQuery.data?.find((s) => s.id === selectedShowroomId) ?? null,
    [showroomsQuery.data, selectedShowroomId],
  );

  const activeShowroomStock = selectedShowroomId ? (availabilityByShowroom.get(selectedShowroomId) ?? 0) : 0;

  const quotationMutation = useMutation({
    mutationFn: () =>
      createQuotationApi({
        showroomId: selectedShowroomId,
        ...(shareCode
          ? { shareCode }
          : { carVariantId, selectedOptionCodes }),
        notes: notes.trim() || undefined,
      }),
    onSuccess: (q) => {
      // Advance to Confirmation ONLY after backend HTTP 2xx confirms quotation creation
      setErrorMsg(null);
      setCreatedQuotation(q);
      void queryClient.invalidateQueries({ queryKey: ['sales'] });
      goToStep(3);
    },
    onError: (err) => {
      setErrorMsg(extractApiErrorMessage(err, 'Không thể tạo báo giá từ máy chủ Sales.'));
    },
  });

  const orderMutation = useMutation({
    mutationFn: () =>
      createOrderApi({
        showroomId: selectedShowroomId,
        ...(createdQuotation && createdQuotation.showroomId === selectedShowroomId
          ? { quotationId: createdQuotation.id }
          : shareCode
            ? { shareCode }
            : { carVariantId, selectedOptionCodes }),
        fulfillmentType,
        allowMadeToOrderFallback: allowFallback,
        customerPhone: customerPhone.trim() || undefined,
        notes: notes.trim() || undefined,
      }),
    onSuccess: (order) => {
      // Advance to Confirmation ONLY after backend HTTP 2xx confirms order & VIN reservation
      setErrorMsg(null);
      setCreatedOrder(order);
      void queryClient.invalidateQueries({ queryKey: ['sales'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory'] });
      goToStep(3);
    },
    onError: (err) => {
      setErrorMsg(extractApiErrorMessage(err, 'Không thể tạo đơn đặt cọc. Vui lòng kiểm tra tồn kho hoặc thử lại.'));
    },
  });

  const isBusy = quotationMutation.isPending || orderMutation.isPending;
  const pricingConfirmed = hasConfirmedPricing(basePrice, depositAmount);

  if (!isOpen) return null;

  return (
    <CustomerDialog titleId="checkout-modal-title" onDismiss={onClose} size="checkout" busy={isBusy}>
          <div className={styles.modalSurface}>
            <div className={styles.modalHeading}>
              <div>
                <p>Báo giá và đặt cọc</p>
                <h2 id="checkout-modal-title" className="mt-1">
                  {brandName} {modelName} — {variantName}
                </h2>
                {shareCode && (
                  <p className="mt-1 font-mono-tabular text-[11px] text-[#22C55E]">
                    Sử dụng cấu hình đã lưu: {shareCode}
                  </p>
                )}
              </div>
              <motion.button
                data-dialog-focus
                type="button"
                whileTap={TAP_BUTTON}
                disabled={isBusy}
                onClick={onClose}
                aria-label="Đóng hộp thoại đặt cọc"
                className={styles.close}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </motion.button>
            </div>

            {/* Step Progression Rail */}
            <LayoutGroup id="checkout-step-bar">
              <ol aria-label="Tiến trình đặt xe" className="mt-4 grid grid-cols-3 gap-2">
                {CHECKOUT_STEPS.map((s) => {
                  const isCurrent = step === s.id;
                  const isCompleted = step > s.id;
                  const canJumpBack = !isBusy && s.id < step && step !== 3;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        disabled={!canJumpBack}
                        onClick={() => {
                          if (canJumpBack) {
                            setErrorMsg(null);
                            goToStep(s.id);
                          }
                        }}
                        className={`relative flex w-full items-center gap-2 rounded-[4px] border px-3 py-2 text-left text-[11px] font-semibold transition-colors ${
                          isCurrent
                            ? 'border-[#D71920]/70 bg-[#171A21] text-[#F5F5F5]'
                            : isCompleted
                              ? 'border-[#16A34A]/40 bg-[#16A34A]/10 text-[#86EFAC]'
                              : 'border-[#BFC3C9]/14 bg-[#121419] text-[#727780]'
                        } ${canJumpBack ? 'cursor-pointer hover:border-[#BFC3C9]/50' : 'cursor-default'}`}
                      >
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono-tabular text-[10px] ${
                            isCurrent
                              ? 'bg-[#D71920] text-white'
                              : isCompleted
                                ? 'bg-[#16A34A] text-white'
                                : 'bg-[#1E2025] text-[#8D929C]'
                          }`}
                        >
                          {isCompleted ? <Check className="h-3 w-3" aria-hidden="true" /> : s.id}
                        </span>
                        <span className="truncate">{s.label}</span>
                        {isCurrent && (
                          <motion.span
                            layoutId="checkout-step-active-line"
                            transition={TRANSITION_SPRING_TACTILE}
                            className="pointer-events-none absolute right-2 bottom-0 left-2 h-[2px] rounded-full bg-[#D71920]"
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </LayoutGroup>

            {/* Contact-only Pricing Guard Banner */}
            {!pricingConfirmed && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded border border-[#F59E0B]/50 bg-[#D97706]/12 p-3 text-xs text-[#FCD34D]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Phiên bản này hiện chưa có giá bán và tiền cọc công bố chính thức. Không thể lập báo giá hoặc đặt cọc trực tuyến.
                </span>
              </div>
            )}

            {/* Error Alert Banner */}
            <AnimatePresence>
              {errorMsg && (
                <motion.div
                  key="checkout-error"
                  role="alert"
                  {...STATUS_FEEDBACK_MOTION}
                  className="mt-4 flex items-start gap-2 rounded border border-[#D71920]/50 bg-[#D71920]/10 p-3 text-xs text-[#F87171]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Directional Animated Step Panels */}
            <div className="mt-5">
              <AnimatePresence mode="wait" initial={false} custom={direction}>
                {step === 1 && (
                  <motion.div
                    key="checkout-step-1"
                    custom={direction}
                    variants={STEP_SLIDE_VARIANTS}
                    initial="enter"
                    animate="center"
                    exit="exit"
                  >
                    {/* Showroom Selection */}
                    <div>
                      <p className="text-[11px] font-semibold tracking-[0.16em] text-[#BFC3C9] uppercase">
                        1. Chọn Showroom nhận xe & Kiểm tra tồn kho VIN
                      </p>

                      {showroomsQuery.isError ? (
                        <div className="mt-3 flex items-center justify-between gap-3 rounded border border-[#D71920]/45 bg-[#D71920]/10 p-3 text-xs text-[#F87171]">
                          <span className="inline-flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                            Không thể tải danh sách showroom từ Inventory Service.
                          </span>
                          <motion.button
                            type="button"
                            whileTap={TAP_BUTTON}
                            onClick={() => void showroomsQuery.refetch()}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#F87171]/40 px-2.5 py-1 text-[11px] text-[#F5F5F5] uppercase"
                          >
                            <RefreshCw className="h-3 w-3" aria-hidden="true" />
                            Thử lại
                          </motion.button>
                        </div>
                      ) : (
                        <LayoutGroup id="checkout-showroom-cards">
                          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                            {showroomsQuery.data?.map((sr) => {
                              const modelCount = availabilityByShowroom.get(sr.id) ?? 0;
                              const isSelected = selectedShowroomId === sr.id;
                              return (
                                <motion.button
                                  key={sr.id}
                                  type="button"
                                  whileTap={TAP_CARD}
                                  disabled={isBusy}
                                  aria-pressed={isSelected}
                                  onClick={() => setSelectedShowroomId(sr.id)}
                                  className={`relative cursor-pointer overflow-hidden rounded-[4px] border p-3 text-left transition-colors ${
                                    isSelected
                                      ? 'border-[#D71920] bg-[#1E2025]'
                                      : 'border-[#BFC3C9]/14 bg-[#141518] hover:border-[#BFC3C9]/40'
                                  }`}
                                >
                                  {isSelected && (
                                    <motion.span
                                      layoutId="checkout-showroom-active"
                                      transition={TRANSITION_SPRING_TACTILE}
                                      className="pointer-events-none absolute top-0 right-0 left-0 h-[2px] bg-[#D71920]"
                                    />
                                  )}
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-mono-tabular text-[10px] text-[#8D929C]">{sr.code}</span>
                                    {availabilityQuery.isLoading ? (
                                      <span className="h-4 w-12 animate-pulse rounded bg-[#1E2025]" />
                                    ) : availabilityQuery.isError ? (
                                      <span className="rounded bg-[#1E2025] px-1.5 py-0.5 text-[9px] text-[#BFC3C9] uppercase">
                                        Chưa rõ kho
                                      </span>
                                    ) : (
                                      <span
                                        className={`rounded px-1.5 py-0.5 font-mono-tabular text-[9px] font-semibold uppercase ${
                                          modelCount > 0
                                            ? 'bg-[#16A34A]/15 text-[#22C55E]'
                                            : 'bg-[#D97706]/15 text-[#F59E0B]'
                                        }`}
                                      >
                                        {modelCount > 0 ? `${modelCount} xe sẵn` : 'Đặt 3D'}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-1.5 text-xs font-semibold text-[#F5F5F5]">{sr.city}</p>
                                  <p className="mt-0.5 line-clamp-1 text-[10px] text-[#8D929C]">{sr.name}</p>
                                </motion.button>
                              );
                            })}
                          </div>
                        </LayoutGroup>
                      )}

                      {showroomsQuery.isLoading && (
                        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          {[0, 1, 2].map((i) => (
                            <div key={i} className="h-20 animate-pulse rounded bg-[#141518]" />
                          ))}
                        </div>
                      )}
                      {availabilityQuery.isError && !showroomsQuery.isError && (
                        <div className="mt-2 flex items-center justify-between text-[11px] text-[#F59E0B]">
                          <span>Không thể kiểm tra số lượng VIN sẵn kho lúc này.</span>
                          <button
                            type="button"
                            onClick={() => void availabilityQuery.refetch()}
                            className="cursor-pointer underline hover:text-[#F5F5F5]"
                          >
                            Tải lại tồn kho
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Fulfillment Mode */}
                    <div className="mt-5">
                      <p className="text-[11px] font-semibold tracking-[0.16em] text-[#BFC3C9] uppercase">
                        2. Hình thức Phân bổ Xe
                      </p>
                      <LayoutGroup id="checkout-fulfillment">
                        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <motion.button
                            type="button"
                            whileTap={TAP_CARD}
                            disabled={isBusy}
                            aria-pressed={fulfillmentType === 'InStock'}
                            onClick={() => setFulfillmentType('InStock')}
                            className={`relative cursor-pointer overflow-hidden rounded-[4px] border p-3.5 text-left transition-colors ${
                              fulfillmentType === 'InStock'
                                ? 'border-[#D71920] bg-[#1E2025]'
                                : 'border-[#BFC3C9]/14 bg-[#141518] hover:border-[#BFC3C9]/38'
                            }`}
                          >
                            {fulfillmentType === 'InStock' && (
                              <motion.span
                                layoutId="checkout-fulfillment-rail"
                                transition={TRANSITION_SPRING_TACTILE}
                                className="pointer-events-none absolute top-0 bottom-0 left-0 w-[3px] bg-[#D71920]"
                              />
                            )}
                            <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F5F5]">
                              <Building2 className="h-3.5 w-3.5 text-[#D71920]" aria-hidden="true" />
                              <span>Giữ xe sẵn kho (Khóa VIN 30 phút)</span>
                            </div>
                            <div className="mt-1 text-[11px] text-[#8D929C]">
                              <AnimatePresence mode="popLayout" initial={false}>
                                <motion.p key={`stock-${selectedShowroomId}-${activeShowroomStock}`} {...SPEC_SWAP_MOTION}>
                                  {activeShowroomStock > 0
                                    ? `Hiện còn ${activeShowroomStock} xe mẫu này tại chi nhánh đã chọn.`
                                    : 'Chi nhánh hiện chưa có sẵn VIN mẫu này — có thể tự chuyển sang Made-to-Order.'}
                                </motion.p>
                              </AnimatePresence>
                            </div>
                          </motion.button>
                          <motion.button
                            type="button"
                            whileTap={TAP_CARD}
                            disabled={isBusy}
                            aria-pressed={fulfillmentType === 'MadeToOrder'}
                            onClick={() => setFulfillmentType('MadeToOrder')}
                            className={`relative cursor-pointer overflow-hidden rounded-[4px] border p-3.5 text-left transition-colors ${
                              fulfillmentType === 'MadeToOrder'
                                ? 'border-[#D71920] bg-[#1E2025]'
                                : 'border-[#BFC3C9]/14 bg-[#141518] hover:border-[#BFC3C9]/38'
                            }`}
                          >
                            {fulfillmentType === 'MadeToOrder' && (
                              <motion.span
                                layoutId="checkout-fulfillment-rail"
                                transition={TRANSITION_SPRING_TACTILE}
                                className="pointer-events-none absolute top-0 bottom-0 left-0 w-[3px] bg-[#D71920]"
                              />
                            )}
                            <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F5F5]">
                              <FileText className="h-3.5 w-3.5 text-[#BFC3C9]" aria-hidden="true" />
                              <span>Đặt sản xuất 3D (Made-to-Order)</span>
                            </div>
                            <p className="mt-1 text-[11px] text-[#8D929C]">
                              Đặt riêng theo đúng cấu hình màu sơn, nội thất & trang bị cá nhân hóa của bạn.
                            </p>
                          </motion.button>
                        </div>
                      </LayoutGroup>
                      <AnimatePresence initial={false}>
                        {fulfillmentType === 'InStock' && (
                          <motion.label
                            key="fallback-checkbox"
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            className="mt-2.5 flex cursor-pointer items-center gap-2 text-[11px] text-[#BFC3C9]"
                          >
                            <input
                              type="checkbox"
                              checked={allowFallback}
                              onChange={(e) => setAllowFallback(e.target.checked)}
                              className="accent-[#D71920]"
                            />
                            Tự động chuyển sang Đặt sản xuất (Made-to-Order) nếu VIN sẵn kho vừa được khách khác giữ
                          </motion.label>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Footer Step 1 */}
                    <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#BFC3C9]/14 pt-4">
                      <div>
                        <p className="text-[10px] tracking-[0.12em] text-[#8D929C] uppercase">Tổng ước tính</p>
                        <p className="font-mono-tabular text-base font-semibold text-[#F5F5F5]">
                          {pricingConfirmed ? formatVnd(grandTotal) : CONTACT_PRICE_LABEL}
                        </p>
                      </div>
                      <motion.button
                        type="button"
                        whileTap={TAP_BUTTON}
                        disabled={!selectedShowroomId || !pricingConfirmed}
                        onClick={() => {
                          setErrorMsg(null);
                          goToStep(2);
                        }}
                        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[4px] bg-[#D71920] px-5 text-xs font-semibold tracking-[0.12em] text-white uppercase transition-colors hover:bg-[#b8141a] disabled:opacity-45"
                      >
                        <span>Tiếp tục báo giá & đặt cọc</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </motion.button>
                    </div>
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div
                    key="checkout-step-2"
                    custom={direction}
                    variants={STEP_SLIDE_VARIANTS}
                    initial="enter"
                    animate="center"
                    exit="exit"
                  >
                    {/* Selected Showroom Recap */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#BFC3C9]/14 bg-[#141518] px-3.5 py-2.5 text-xs">
                      <div className="flex items-center gap-2 text-[#D2D6DC]">
                        <Building2 className="h-4 w-4 text-[#D71920]" aria-hidden="true" />
                        <span>
                          <strong className="text-[#F5F5F5]">{selectedShowroom?.name ?? 'Showroom'}</strong>
                          {' · '}
                          {fulfillmentType === 'InStock' ? 'Giữ xe sẵn kho' : 'Đặt sản xuất 3D'}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setErrorMsg(null);
                          goToStep(1);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#D71920] hover:underline disabled:opacity-45"
                      >
                        <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                        Đổi chi nhánh
                      </button>
                    </div>

                    {/* Contact & Notes */}
                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="checkout-phone" className="block text-[10px] tracking-[0.14em] text-[#8D929C] uppercase">
                          Số điện thoại liên hệ (Tùy chọn)
                        </label>
                        <input
                          id="checkout-phone"
                          type="tel"
                          maxLength={32}
                          disabled={isBusy}
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="090x xxx xxx"
                          className="mt-1 h-10 w-full rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3 text-xs text-[#F5F5F5] outline-none focus:border-[#D71920]"
                        />
                      </div>
                      <div>
                        <label htmlFor="checkout-notes" className="block text-[10px] tracking-[0.14em] text-[#8D929C] uppercase">
                          Ghi chú cho Tư vấn viên Showroom
                        </label>
                        <input
                          id="checkout-notes"
                          type="text"
                          maxLength={600}
                          disabled={isBusy}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Vd: Muốn nhận xe vào cuối tháng..."
                          className="mt-1 h-10 w-full rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3 text-xs text-[#F5F5F5] outline-none focus:border-[#D71920]"
                        />
                      </div>
                    </div>

                    {/* Authoritative Price Summary */}
                    <div className="mt-4 rounded-[4px] border border-[#BFC3C9]/14 bg-[#141518] p-4 text-xs">
                      <div className="flex justify-between text-[#BFC3C9]">
                        <span>Giá cơ bản + Tùy chọn ({selectedOptionCodes.length} mục)</span>
                        <span className="font-mono-tabular text-[#F5F5F5]">
                          {pricingConfirmed ? formatVnd(basePrice + optionsTotal) : CONTACT_PRICE_LABEL}
                        </span>
                      </div>
                      {packageSavings > 0 && pricingConfirmed && (
                        <div className="mt-1 flex justify-between text-[#22C55E]">
                          <span>Tiết kiệm từ Gói trang bị</span>
                          <span className="font-mono-tabular">−{formatVnd(packageSavings)}</span>
                        </div>
                      )}
                      <div className="mt-2.5 flex items-end justify-between border-t border-[#BFC3C9]/12 pt-2.5">
                        <div>
                          <span className="text-[10px] tracking-[0.14em] text-[#8D929C] uppercase">Tổng cộng xác thực</span>
                          <p className="font-mono-tabular text-lg font-semibold text-[#F5F5F5]">
                            {pricingConfirmed ? formatVnd(grandTotal) : CONTACT_PRICE_LABEL}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] tracking-[0.14em] text-[#D71920] uppercase">Tiền đặt cọc Sandbox</span>
                          <p className="font-mono-tabular text-base font-semibold text-[#D71920]">
                            {pricingConfirmed ? formatVnd(depositAmount) : CONTACT_PRICE_LABEL}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Backend Authoritative Actions */}
                    <div className="mt-5 flex flex-wrap gap-2.5">
                      <motion.button
                        type="button"
                        whileTap={TAP_BUTTON}
                        disabled={isBusy || !selectedShowroomId || !pricingConfirmed}
                        onClick={() => {
                          setErrorMsg(null);
                          quotationMutation.mutate();
                        }}
                        className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[4px] border border-[#BFC3C9]/25 bg-[#141518] px-4 py-3 text-xs font-semibold tracking-[0.12em] text-[#F5F5F5] uppercase transition-colors hover:border-[#F5F5F5] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {quotationMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>{quotationMutation.isPending ? 'Đang lập báo giá...' : 'Nhận Báo giá (7 ngày)'}</span>
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={TAP_BUTTON}
                        disabled={isBusy || !selectedShowroomId || !pricingConfirmed}
                        onClick={() => {
                          setErrorMsg(null);
                          orderMutation.mutate();
                        }}
                        className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[4px] bg-[#D71920] px-4 py-3 text-xs font-semibold tracking-[0.12em] text-[#F5F5F5] uppercase transition-colors hover:bg-[#b8141a] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {orderMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>{orderMutation.isPending ? 'Đang giữ xe & khởi tạo...' : 'Đặt cọc giữ xe (Sandbox)'}</span>
                      </motion.button>
                    </div>
                  </motion.div>
                )}

                {step === 3 && (createdOrder || createdQuotation) && (
                  <motion.div
                    key={createdOrder ? `checkout-step-3-order-${createdOrder.id}` : `checkout-step-3-quote-${createdQuotation?.id}`}
                    custom={direction}
                    variants={STEP_SLIDE_VARIANTS}
                    initial="enter"
                    animate="center"
                    exit="exit"
                  >
                    {createdOrder ? (
                      <motion.div
                        {...STATUS_FEEDBACK_MOTION}
                        role="status"
                        className="rounded-[6px] border border-[#16A34A]/45 bg-[#16A34A]/10 p-5"
                      >
                        <div className="flex items-start gap-3">
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#22C55E]" aria-hidden="true" />
                          <div className="flex-1">
                            <p className="text-xs font-semibold tracking-[0.12em] text-[#22C55E] uppercase">
                              Khởi tạo đơn hàng thành công (Đã xác thực máy chủ)
                            </p>
                            <h3 className="font-display mt-1 text-lg font-semibold text-[#F5F5F5]">
                              Mã đơn: <span className="font-mono-tabular text-[#22C55E]">{createdOrder.orderCode}</span>
                            </h3>
                            <p className="mt-1.5 text-xs leading-relaxed text-[#D2D6DC]">
                              {createdOrder.vin
                                ? `Đã khóa số khung VIN ${createdOrder.vin} tại ${createdOrder.showroomName}.`
                                : `Đơn đặt sản xuất 3D đã được ghi nhận tại ${createdOrder.showroomName}.`}
                            </p>
                            <dl className="mt-4 grid grid-cols-2 gap-3 rounded-[4px] border border-[#BFC3C9]/14 bg-[#0D0F13] p-3.5 text-xs">
                              <div>
                                <dt className="text-[10px] text-[#8D929C] uppercase">Tổng giá khóa cứng</dt>
                                <dd className="font-mono-tabular mt-0.5 font-semibold text-[#F5F5F5]">
                                  {formatVnd(createdOrder.grandTotal)}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-[10px] text-[#8D929C] uppercase">Đặt cọc yêu cầu</dt>
                                <dd className="font-mono-tabular mt-0.5 font-semibold text-[#D71920]">
                                  {formatVnd(createdOrder.depositAmount)}
                                </dd>
                              </div>
                            </dl>
                          </div>
                        </div>

                        <div className="mt-5 flex flex-wrap gap-2.5">
                          <motion.button
                            type="button"
                            whileTap={TAP_BUTTON}
                            onClick={() => {
                              const target = `/orders?highlight=${encodeURIComponent(createdOrder.id)}`;
                              onClose();
                              router.push(target);
                            }}
                            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[4px] bg-[#D71920] px-5 text-xs font-semibold tracking-[0.12em] text-white uppercase transition-colors hover:bg-[#b8141a]"
                          >
                            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                            <span>Đi tới thanh toán cọc ngay</span>
                          </motion.button>
                          <motion.button
                            type="button"
                            whileTap={TAP_BUTTON}
                            onClick={onClose}
                            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[4px] border border-[#BFC3C9]/24 bg-[#141518] px-5 text-xs font-semibold text-[#F5F5F5] hover:border-[#F5F5F5]"
                          >
                            Đóng
                          </motion.button>
                        </div>
                      </motion.div>
                    ) : createdQuotation ? (
                      <motion.div
                        {...STATUS_FEEDBACK_MOTION}
                        role="status"
                        className="rounded-[6px] border border-[#16A34A]/45 bg-[#16A34A]/10 p-5"
                      >
                        <div className="flex items-start gap-3">
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#22C55E]" aria-hidden="true" />
                          <div className="flex-1">
                            <p className="text-xs font-semibold tracking-[0.12em] text-[#22C55E] uppercase">
                              Đã lập Báo giá thành công (Hiệu lực 7 ngày)
                            </p>
                            <h3 className="font-display mt-1 text-lg font-semibold text-[#F5F5F5]">
                              Mã báo giá:{' '}
                              <span className="font-mono-tabular text-[#22C55E]">{createdQuotation.quotationCode}</span>
                            </h3>
                            <p className="mt-1 text-xs text-[#D2D6DC]">
                              Showroom {createdQuotation.showroomName} đã khóa bảng giá chính thức cho cấu hình của bạn.
                            </p>
                            <dl className="mt-4 grid grid-cols-2 gap-3 rounded-[4px] border border-[#BFC3C9]/14 bg-[#0D0F13] p-3.5 text-xs">
                              <div>
                                <dt className="text-[10px] text-[#8D929C] uppercase">Tổng giá khóa cứng</dt>
                                <dd className="font-mono-tabular mt-0.5 font-semibold text-[#F5F5F5]">
                                  {formatVnd(createdQuotation.grandTotal)}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-[10px] text-[#8D929C] uppercase">Tiền đặt cọc</dt>
                                <dd className="font-mono-tabular mt-0.5 font-semibold text-[#D71920]">
                                  {formatVnd(createdQuotation.depositAmount)}
                                </dd>
                              </div>
                            </dl>
                          </div>
                        </div>

                        <div className="mt-5 flex flex-wrap gap-2.5">
                          <motion.button
                            type="button"
                            whileTap={TAP_BUTTON}
                            disabled={orderMutation.isPending}
                            onClick={() => {
                              setErrorMsg(null);
                              orderMutation.mutate();
                            }}
                            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[4px] bg-[#D71920] px-5 text-xs font-semibold tracking-[0.12em] text-white uppercase transition-colors hover:bg-[#b8141a] disabled:opacity-50"
                          >
                            {orderMutation.isPending ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                            )}
                            <span>
                              {orderMutation.isPending ? 'Đang tạo đơn giữ xe...' : 'Đặt cọc giữ xe từ báo giá này'}
                            </span>
                          </motion.button>
                          <Link
                            href="/orders?tab=quotations"
                            onClick={onClose}
                            className="inline-flex min-h-11 items-center justify-center rounded-[4px] border border-[#BFC3C9]/24 bg-[#141518] px-4 text-xs font-semibold text-[#F5F5F5] transition-colors hover:border-[#F5F5F5]"
                          >
                            Xem trong Báo giá
                          </Link>
                        </div>
                      </motion.div>
                    ) : null}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
    </CustomerDialog>
  );
}
