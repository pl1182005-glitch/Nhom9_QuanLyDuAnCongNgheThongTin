'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Edit3,
  Loader2,
  RefreshCw,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  CarDetailResponse,
  CarVariantDetail,
  CompatibilityEvaluationResult,
  OptionGroupDto,
  OptionItemDto,
  SavedConfigurationDto,
} from '../../services/apiClient';
import type { UserProfile } from '../../services/apiClient';
import { CONTACT_PRICE_LABEL, formatVnd, hasConfirmedPricing } from '../../utils/formatters';
import { CustomerDialog } from '../ui/CustomerDialog';
import { isRasterPhoto } from '../ui/ShowroomPrimitives';
import {
  getReviewConfirmationState,
  groupSelectedOptionsForReview,
  resolveShareCodeStatus,
} from '../../views/configurationReviewLogic';

export interface ConfigurationReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  car: CarDetailResponse;
  activeVariant: CarVariantDetail;
  groups: readonly OptionGroupDto[];
  selectedCodes: readonly string[];
  activePaintOption: OptionItemDto | null;
  paintHex: string;
  activePaintFinishLabel: string;
  previewPaintLabel?: string | null;
  previewPaintHex?: string | null;
  previewPaintSecondaryHex?: string | null;
  carImage?: string | null;
  currentEvaluation: CompatibilityEvaluationResult | null;
  isEvaluating: boolean;
  evalError: string | null;
  savedResult: SavedConfigurationDto | null;
  initialShareCode?: string | null;
  isDirtySinceShare: boolean;
  configName: string;
  onConfigNameChange: (val: string) => void;
  isSaving: boolean;
  saveError: string | null;
  copiedCode: boolean;
  copyError: boolean;
  user: UserProfile | null;
  onAutoResolve: () => void;
  onRetryEvaluate: () => void;
  onSave: () => void;
  onCopyShareLink: (code: string) => Promise<void>;
  onOpenLogin: () => void;
  onProceedToCheckout: () => void;
}

export function ConfigurationReviewModal({
  isOpen,
  onClose,
  car,
  activeVariant,
  groups,
  selectedCodes,
  activePaintOption,
  paintHex,
  activePaintFinishLabel,
  previewPaintLabel,
  previewPaintHex,
  previewPaintSecondaryHex,
  carImage,
  currentEvaluation,
  isEvaluating,
  evalError,
  savedResult,
  initialShareCode,
  isDirtySinceShare,
  configName,
  onConfigNameChange,
  isSaving,
  saveError,
  copiedCode,
  copyError,
  user,
  onAutoResolve,
  onRetryEvaluate,
  onSave,
  onCopyShareLink,
  onOpenLogin,
  onProceedToCheckout,
}: ConfigurationReviewModalProps) {
  const [saveSectionOpen, setSaveSectionOpen] = useState(false);

  if (!isOpen) return null;

  const reviewState = getReviewConfirmationState({
    isEvaluating,
    evalError,
    currentEvaluation,
  });

  const shareStatus = resolveShareCodeStatus({
    savedResult,
    initialShareCode,
    isDirtySinceShare,
  });

  const groupedOptions = groupSelectedOptionsForReview(
    groups,
    currentEvaluation,
    selectedCodes,
  );

  const hasVerifiedPrice =
    currentEvaluation !== null &&
    (reviewState.status === 'ready' || reviewState.status === 'conflict');

  const pricingConfirmed = hasConfirmedPricing(
    currentEvaluation?.basePrice ?? activeVariant.basePrice,
    currentEvaluation?.depositAmount ?? activeVariant.depositAmount,
  );
  const canProceedCheckout = reviewState.canConfirm && pricingConfirmed;

  const showSaveBox =
    saveSectionOpen ||
    Boolean(shareStatus.activeShareCode) ||
    Boolean(shareStatus.staleShareCode) ||
    Boolean(saveError);

  return (
    <CustomerDialog
      titleId="config-review-title"
      onDismiss={onClose}
      size="checkout"
      busy={isSaving}
    >
      <div
        data-testid="config-review-slip"
        className="overflow-hidden rounded-[8px] bg-[#F5F6F8] text-[#0E1013]"
      >
        {/* Top Dark Obsidian Title Strip matching Đường Đua editorial accent */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-[#D71920] bg-[#101216] px-5 py-4 text-[#F7F7F7]">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#FF384E] uppercase">
              Phiếu xem lại cấu hình
            </p>
            <h2
              id="config-review-title"
              className="font-display mt-0.5 text-lg font-bold tracking-tight text-white sm:text-xl"
            >
              {car.brandName} {car.name}
            </h2>
            <p className="font-mono-tabular mt-0.5 text-xs text-[#C6C6C8]">
              {activeVariant.name} · {activeVariant.trimCode} · {activeVariant.horsepower} HP ·{' '}
              {activeVariant.drivetrain}
            </p>
          </div>
          <button
            type="button"
            data-dialog-focus
            onClick={onClose}
            aria-label="Đóng phiếu xem lại cấu hình"
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded border border-white/18 bg-white/8 text-white transition-colors hover:border-[#D71920] hover:bg-[#D71920]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {/* Vehicle Summary + Paint Identity on Light Card */}
          <div className="grid grid-cols-1 gap-4 rounded-[6px] border border-[#DCE1EA] bg-white p-4 sm:grid-cols-12 sm:items-center">
            <div className="relative overflow-hidden rounded-[4px] border border-[#E2E6EE] bg-[#14161A] sm:col-span-5">
              {isRasterPhoto(carImage) ? (
                <img
                  src={carImage!}
                  alt={`${car.brandName} ${car.name}`}
                  className="aspect-[16/10] w-full object-cover object-center"
                />
              ) : (
                <div className="flex aspect-[16/10] w-full items-center justify-center bg-[#14161A] px-3 text-center text-xs font-semibold text-[#C6C6C8]">
                  {car.brandName} {car.name}
                </div>
              )}
              <span
                data-testid="review-illustrative-badge"
                className="absolute bottom-2 left-2 rounded-[3px] border border-white/25 bg-[#0D0F13]/85 px-2 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-white uppercase backdrop-blur-sm"
              >
                Ảnh minh họa
              </span>
            </div>

            <div className="space-y-2.5 sm:col-span-7">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.1em] text-[#6B7280] uppercase">
                  Phiên bản cấu hình
                </p>
                <p className="text-sm font-bold text-[#0E1013]">{activeVariant.name}</p>
              </div>

              <div className="space-y-2 rounded-[5px] border border-[#E2E6EE] bg-[#F8F9FB] p-2.5">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="h-8 w-8 shrink-0 rounded-[4px] border border-[#CBD2DF] shadow-inner"
                    style={{ backgroundColor: paintHex }}
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                      Màu sơn cấu hình sẽ lưu
                    </p>
                    <p className="truncate text-xs font-bold text-[#0E1013]">
                      {activePaintOption?.name ?? 'Sơn tiêu chuẩn'} · {activePaintFinishLabel}
                    </p>
                  </div>
                </div>
                {previewPaintLabel && (
                  <div
                    data-testid="review-preview-paint-note"
                    className="flex items-center gap-2 rounded-[4px] border border-[#F59E0B]/45 bg-[#FFFBEB] px-2.5 py-1.5 text-[11px] text-[#78350F]"
                  >
                    {previewPaintHex && (
                      <span
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 rounded-[3px] border border-[#B45309]/40"
                        style={{
                          background: previewPaintSecondaryHex
                            ? `linear-gradient(135deg, ${previewPaintHex} 50%, ${previewPaintSecondaryHex} 50%)`
                            : previewPaintHex,
                        }}
                      />
                    )}
                    <span className="min-w-0 leading-snug">
                      Đang xem thử màu: <strong>{previewPaintLabel}</strong> (Xem thử · không thay đổi giá hay cấu hình lưu)
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Live Server Evaluation Status Banner */}
          {reviewState.status === 'updating' && (
            <div
              role="status"
              data-testid="review-status-updating"
              className="flex items-center gap-2.5 rounded-[6px] border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-xs font-semibold text-[#1E3A8A]"
            >
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
              <span>Đang cập nhật giá theo phiên bản và tùy chọn hiện tại…</span>
            </div>
          )}

          {reviewState.status === 'error' && (
            <div
              role="alert"
              data-testid="review-status-error"
              className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]"
            >
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{evalError}</span>
              </div>
              <button
                type="button"
                onClick={onRetryEvaluate}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#D71920]/40 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#B9141A] hover:bg-[#FEE2E2]"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Thử tính lại giá
              </button>
            </div>
          )}

          {reviewState.status === 'conflict' && (
            <div
              role="alert"
              data-testid="review-status-conflict"
              className="rounded-[6px] border border-[#F59E0B]/60 bg-[#FFFBEB] p-3.5 text-xs text-[#78350F]"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                <div className="flex-1">
                  <p className="font-bold">Cấu hình đang có xung đột hoặc thiếu trang bị đi kèm</p>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                    {reviewState.conflicts.map((c, idx) => (
                      <li key={idx}>{c.message}</li>
                    ))}
                  </ul>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onAutoResolve}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#D71920] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#B9141A]"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Tự động điều chỉnh hợp lệ
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#D1D5DB] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#0E1013] hover:border-[#0E1013]"
                    >
                      Quay lại chỉnh sửa
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {reviewState.status === 'ready' && (
            <div
              role="status"
              data-testid="review-status-ready"
              className="flex items-center gap-2 rounded-[6px] border border-[#BBF7D0] bg-[#ECFDF3] px-3.5 py-2 text-xs font-semibold text-[#166534]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
              <span>Đã xác thực tính tương thích và giá cấu hình mới nhất từ máy chủ.</span>
            </div>
          )}

          {/* Grouped Selected Options */}
          <section
            aria-label="Danh sách tùy chọn đã chọn"
            className="rounded-[6px] border border-[#DCE1EA] bg-white p-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E6EE] pb-2.5">
              <h3 className="text-xs font-bold tracking-[0.08em] text-[#374151] uppercase">
                Trang bị & tùy chọn theo nhóm
              </h3>
              <span className="font-mono-tabular text-xs font-semibold text-[#6B7280]">
                {groupedOptions.reduce((sum, g) => sum + g.items.length, 0)} hạng mục
              </span>
            </div>

            {groupedOptions.length === 0 ? (
              <p className="py-3 text-xs text-[#6B7280]">
                Đang sử dụng trang bị tiêu chuẩn theo phiên bản.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {groupedOptions.map((grp) => (
                  <div key={grp.groupCode} className="space-y-1.5">
                    <p className="text-[11px] font-bold tracking-[0.06em] text-[#4B5565] uppercase">
                      {grp.groupName}
                    </p>
                    <ul className="divide-y divide-[#F0F2F6] rounded-[4px] border border-[#E5E7EB] bg-[#FAFBFD]">
                      {grp.items.map((item) => (
                        <li
                          key={item.code}
                          className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {item.hexColor && (
                              <span
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0 rounded-[3px] border border-[#CBD2DF]"
                                style={{ backgroundColor: item.hexColor }}
                              />
                            )}
                            <div className="min-w-0">
                              <span className="font-semibold text-[#0E1013]">{item.name}</span>
                              {item.isIncludedFree && item.includedByPackageCode && (
                                <span className="ml-2 inline-block rounded bg-[#ECFDF3] px-1.5 py-0.5 text-[10px] font-semibold text-[#15803D]">
                                  Bao gồm trong {item.includedByPackageCode}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="font-mono-tabular shrink-0 text-right font-semibold">
                            {item.isIncludedFree ? (
                              <span className="text-[#15803D]">
                                <span className="mr-1.5 text-[10px] text-[#9CA3AF] line-through">
                                  +{formatVnd(item.retailPriceDelta)}
                                </span>
                                0 ₫
                              </span>
                            ) : item.effectivePriceDelta === 0 ? (
                              <span className="text-[#6B7280]">Tiêu chuẩn</span>
                            ) : (
                              <span className="text-[#0E1013]">
                                +{formatVnd(item.effectivePriceDelta)}
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Server-Verified Configuration Totals Breakdown */}
          <section
            aria-label="Tổng hợp giá cấu hình"
            className="rounded-[6px] border border-[#DCE1EA] bg-white p-4"
          >
            <h3 className="border-b border-[#E2E6EE] pb-2.5 text-xs font-bold tracking-[0.08em] text-[#374151] uppercase">
              Tổng hợp chi phí cấu hình
            </h3>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 text-[#4B5565]">
                <dt>Giá cơ bản ({activeVariant.name})</dt>
                <dd className="font-mono-tabular font-semibold text-[#0E1013]">
                  {hasVerifiedPrice
                    ? currentEvaluation!.basePrice > 0
                      ? formatVnd(currentEvaluation!.basePrice)
                      : CONTACT_PRICE_LABEL
                    : reviewState.status === 'updating'
                      ? 'Đang cập nhật…'
                      : 'Chưa xác định'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 text-[#4B5565]">
                <dt>{pricingConfirmed ? 'Tổng giá tùy chọn đã chọn' : 'Tổng giá tùy chọn tham khảo'}</dt>
                <dd className="font-mono-tabular font-semibold text-[#0E1013]">
                  {hasVerifiedPrice
                    ? `+${formatVnd(currentEvaluation!.optionsTotal)}`
                    : reviewState.status === 'updating'
                      ? 'Đang cập nhật…'
                      : 'Chưa xác định'}
                </dd>
              </div>
              {hasVerifiedPrice && currentEvaluation!.packageSavings > 0 && (
                <div className="flex items-center justify-between gap-2 text-[#15803D]">
                  <dt>Khoản giảm từ gói trang bị</dt>
                  <dd className="font-mono-tabular font-semibold">
                    −{formatVnd(currentEvaluation!.packageSavings)}
                  </dd>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-2 border-t border-[#E2E6EE] pt-2.5">
                <dt className="font-bold text-[#0E1013]">Tổng giá cấu hình (xác thực máy chủ)</dt>
                <dd
                  data-testid="review-grand-total"
                  className="font-mono-tabular text-lg font-bold text-[#D71920]"
                >
                  {hasVerifiedPrice
                    ? pricingConfirmed
                      ? formatVnd(currentEvaluation!.grandTotal)
                      : CONTACT_PRICE_LABEL
                    : reviewState.status === 'updating'
                      ? 'Đang đồng bộ…'
                      : 'Chưa xác nhận'}
                </dd>
              </div>
              {hasVerifiedPrice && (
                <div className="flex items-center justify-between gap-2 text-[#4B5565]">
                  <dt>Đặt cọc dự kiến khi lập đơn</dt>
                  <dd className="font-mono-tabular font-semibold text-[#0E1013]">
                    {pricingConfirmed ? formatVnd(currentEvaluation!.depositAmount) : CONTACT_PRICE_LABEL}
                  </dd>
                </div>
              )}
            </dl>
            {!pricingConfirmed ? (
              <div
                role="status"
                data-testid="review-price-contact-notice"
                className="mt-3 flex items-start gap-2 rounded-[4px] border border-[#F59E0B]/55 bg-[#FFFBEB] px-3 py-2.5 text-[11px] leading-relaxed text-[#78350F]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                <span>
                  Mẫu xe này hiện ở trạng thái <strong>Liên hệ</strong> (chưa công bố giá bán và mức đặt cọc xác nhận tại Việt Nam). Luồng lập báo giá và đặt cọc trực tuyến sẽ mở ngay khi có bảng giá chính thức; bạn vẫn có thể <strong>Lưu / chia sẻ cấu hình 3D</strong> hoặc <strong>Đặt lịch lái thử / tư vấn</strong>.
                </span>
              </div>
            ) : (
              <p className="mt-3 rounded-[4px] border border-[#E5E7EB] bg-[#F8F9FB] px-3 py-2 text-[11px] leading-relaxed text-[#4B5565]">
                Lưu ý: <strong>Tổng giá cấu hình</strong> chỉ hiển thị bản cấu hình 3D để xem lại,
                lưu hoặc chia sẻ; chưa phải <strong>báo giá chính thức (hiệu lực 7 ngày)</strong>{' '}
                và chưa tạo yêu cầu giữ xe hay đặt cọc.
              </p>
            )}
          </section>

          {/* Save & Share Section */}
          {showSaveBox && (
            <section
              aria-label="Lưu hoặc chia sẻ cấu hình"
              className="rounded-[6px] border border-[#DCE1EA] bg-white p-4"
            >
              {shareStatus.staleShareCode && (
                <p
                  role="alert"
                  data-testid="review-stale-share-warning"
                  className="mb-3 rounded border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]"
                >
                  Cấu hình đã chỉnh sửa so với mã chia sẻ cũ{' '}
                  <strong className="font-mono-tabular">{shareStatus.staleShareCode}</strong>. Hãy
                  lưu lại để tạo mã chia sẻ mới khớp lựa chọn hiện tại.
                </p>
              )}

              {saveError && (
                <p
                  role="alert"
                  className="mb-3 rounded border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
                >
                  {saveError}
                </p>
              )}

              {shareStatus.activeShareCode ? (
                <div
                  role="status"
                  data-testid="review-share-ready"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-[#BBF7D0] bg-[#ECFDF3] p-3"
                >
                  <div>
                    <p className="text-[11px] font-semibold text-[#166534]">
                      Mã chia sẻ cấu hình hiệu lực
                    </p>
                    <p className="font-mono-tabular text-sm font-bold text-[#14532D]">
                      {shareStatus.activeShareCode}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void onCopyShareLink(shareStatus.activeShareCode!)}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded border border-[#15803D]/35 bg-white px-3 text-xs font-semibold text-[#14532D] hover:bg-[#DCFCE7]"
                    >
                      {copiedCode ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copiedCode
                        ? 'Đã sao chép link'
                        : copyError
                          ? 'Không thể tự sao chép'
                          : 'Sao chép link'}
                    </button>
                    {user && (
                      <Link
                        href="/garage"
                        onClick={onClose}
                        className="inline-flex min-h-9 items-center rounded border border-[#CBD2DF] bg-white px-3 text-xs font-semibold text-[#0E1013] hover:border-[#0E1013]"
                      >
                        Mở Garage
                      </Link>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <label
                    htmlFor="review-config-name"
                    className="block text-[11px] font-semibold text-[#374151]"
                  >
                    Đặt tên cấu hình để lưu vào Garage hoặc tạo mã chia sẻ
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="review-config-name"
                      type="text"
                      value={configName}
                      onChange={(e) => onConfigNameChange(e.target.value)}
                      placeholder={`${car.brandName} ${car.name} – ${activeVariant.name}`}
                      className="h-10 flex-1 rounded border border-[#CBD2DF] bg-white px-3 text-xs text-[#0E1013] placeholder:text-[#9CA3AF] focus:border-[#D71920] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isSaving || !reviewState.canConfirm}
                      onClick={onSave}
                      className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded bg-[#0E1013] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#D71920] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {user ? (
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isSaving
                        ? 'Đang lưu…'
                        : user
                          ? 'Lưu vào Garage'
                          : 'Tạo mã chia sẻ'}
                    </button>
                  </div>
                  {!user && (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#4B5565]">
                      <span>Đăng nhập tài khoản để lưu cấu hình vào Garage cá nhân.</span>
                      <button
                        type="button"
                        onClick={onOpenLogin}
                        className="cursor-pointer font-semibold text-[#D71920] hover:underline"
                      >
                        Đăng nhập ngay
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE1EA] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="review-edit-btn"
                onClick={onClose}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded border border-[#CBD2DF] bg-white px-3.5 text-xs font-semibold text-[#0E1013] hover:border-[#0E1013]"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                Chỉnh sửa cấu hình
              </button>
              <button
                type="button"
                data-testid="review-save-share-btn"
                onClick={() => setSaveSectionOpen((v) => !v)}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded border border-[#CBD2DF] bg-white px-3.5 text-xs font-semibold text-[#0E1013] hover:border-[#D71920] hover:text-[#B9141A]"
              >
                {user ? (
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Lưu hoặc chia sẻ
              </button>
              <Link
                href={`/test-drive?model=${encodeURIComponent(car.slug)}`}
                onClick={onClose}
                data-testid="review-test-drive-link"
                className="inline-flex min-h-10 items-center gap-1.5 rounded border border-[#CBD2DF] bg-white px-3.5 text-xs font-semibold text-[#0E1013] hover:border-[#D71920] hover:text-[#B9141A]"
              >
                <Calendar className="h-3.5 w-3.5 text-[#D71920]" aria-hidden="true" />
                Đặt lịch lái thử
              </Link>
            </div>

            <button
              type="button"
              data-testid="review-proceed-checkout-btn"
              disabled={!canProceedCheckout}
              onClick={onProceedToCheckout}
              className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded bg-[#D71920] px-4 text-xs font-semibold tracking-[0.06em] text-white uppercase transition-colors hover:bg-[#B9141A] disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
            >
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              <span>{pricingConfirmed ? 'Tiếp tục báo giá & đặt cọc' : 'Chưa mở báo giá & đặt cọc'}</span>
              {pricingConfirmed && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </CustomerDialog>
  );
}
