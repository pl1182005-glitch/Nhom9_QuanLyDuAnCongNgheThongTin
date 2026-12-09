'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAnimate } from 'motion/react';
import { Loader2, MapPin, Phone } from 'lucide-react';
import { triggerNotificationsRefresh } from '../components/layout/NotificationBell';
import { CustomerPageFrame } from '../components/ui/CustomerPageFrame';
import styles from '../components/ui/CustomerJourneys.module.css';
import { EASE_FAST } from '../lib/motionTokens';
import {
  bookAppointmentApi,
  cancelMyAppointmentApi,
  extractApiErrorMessage,
  fetchAppointmentSlots,
  fetchCars,
  fetchMyAppointments,
  fetchShowrooms,
} from '../services/apiClient';
import { useAuthStore } from '../stores/authStore';

function tomorrowIso(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  Pending: { label: 'Chờ xác nhận', cls: 'border-amber-400/40 bg-amber-400/10 text-amber-200' },
  Confirmed: { label: 'Đã xác nhận', cls: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200' },
  Completed: { label: 'Hoàn tất', cls: 'border-sky-400/40 bg-sky-400/10 text-sky-200' },
  Cancelled: { label: 'Đã hủy', cls: 'border-[#D71920]/40 bg-[#D71920]/10 text-[#FF686E]' },
  NoShow: { label: 'Vắng mặt', cls: 'border-[#BFC3C9]/30 bg-[#1E2025] text-[#BFC3C9]' },
};

export function TestDrivePage() {
  const searchParams = useSearchParams();
  const rawInitialModel = searchParams?.get('model') ?? '';
  const initialModel =
    rawInitialModel === 'audi-a8l'
      ? 'audi-rs7'
      : rawInitialModel === 'audi-rs-q8'
        ? 'audi-r8'
        : rawInitialModel === 'bmw-i7'
          ? 'bmw-m2'
          : rawInitialModel === 'bmw-xm'
            ? 'bmw-m5-g90'
            : rawInitialModel === 'mercedes-g580-eq'
              ? 'mercedes-amg-g63'
              : rawInitialModel === 'mercedes-amg-gt-coupe'
                ? 'mercedes-amg-sl63'
                : rawInitialModel;
  const { user, openAuthModal } = useAuthStore();
  const qc = useQueryClient();

  const [showroomId, setShowroomId] = useState<string>('');
  const [scheduledDate, setScheduledDate] = useState<string>(tomorrowIso);
  const [slotId, setSlotId] = useState<string>('');
  const [appointmentType, setAppointmentType] = useState<'TestDrive' | 'Consultation'>('TestDrive');
  const [modelSlug, setModelSlug] = useState<string>(initialModel);
  const [customerPhone, setCustomerPhone] = useState<string>(user?.phoneNumber || '');
  const [notes, setNotes] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ slot?: string; phone?: string }>({});
  const [recentlyBookedCode, setRecentlyBookedCode] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const [slotGroupScope, animateSlotGroup] = useAnimate<HTMLDivElement>();
  const [phoneScope, animatePhone] = useAnimate<HTMLDivElement>();

  const shakeElement = useCallback(
    (el: HTMLElement | null, animateFn: typeof animatePhone) => {
      if (!el || prefersReducedMotion()) return;
      void animateFn(el, { x: [0, -3.5, 3.5, -2.5, 2.5, -1, 1, 0] }, { duration: 0.36, ease: EASE_FAST });
    },
    [],
  );

  const showroomsQ = useQuery({ queryKey: ['showrooms'], queryFn: fetchShowrooms });
  const carsQ = useQuery({ queryKey: ['catalog', 'cars-dropdown'], queryFn: () => fetchCars({ page: 1, pageSize: 40 }) });

  useEffect(() => {
    if (!showroomId && showroomsQ.data && showroomsQ.data.length > 0) {
      setShowroomId(showroomsQ.data[0].id);
    }
  }, [showroomId, showroomsQ.data]);

  useEffect(() => {
    if (user?.phoneNumber && !customerPhone) {
      setCustomerPhone(user.phoneNumber);
    }
  }, [user?.phoneNumber, customerPhone]);

  useEffect(() => {
    if (!recentlyBookedCode) return;
    const t = window.setTimeout(() => setRecentlyBookedCode(null), 5000);
    return () => window.clearTimeout(t);
  }, [recentlyBookedCode]);

  const selectedShowroom = useMemo(
    () => showroomsQ.data?.find((sr) => sr.id === showroomId) ?? null,
    [showroomsQ.data, showroomId],
  );

  useEffect(() => {
    setModelSlug(initialModel);
  }, [initialModel]);

  const slotsQ = useQuery({
    queryKey: ['appointments', 'slots', showroomId, scheduledDate],
    queryFn: () => fetchAppointmentSlots(showroomId, scheduledDate),
    enabled: Boolean(showroomId && scheduledDate),
  });

  const myAptsQ = useQuery({
    queryKey: ['appointments', 'my', user?.id],
    queryFn: fetchMyAppointments,
    enabled: Boolean(user),
  });

  const bookMut = useMutation({
    mutationFn: bookAppointmentApi,
    onSuccess: (created) => {
      // Backend-confirmed booking success ONLY after HTTP 2xx
      setFieldErrors({});
      setRecentlyBookedCode(created.appointmentCode);
      setFeedback({
        type: 'success',
        text: `Đặt lịch thành công (${created.appointmentCode}) cho ngày ${created.scheduledDate} (${created.timeSlot}) tại ${created.showroomName}.`,
      });
      setSlotId('');
      setNotes('');
      void qc.invalidateQueries({ queryKey: ['appointments'] });
      triggerNotificationsRefresh();
    },
    onError: (err) => {
      setFeedback({ type: 'error', text: extractApiErrorMessage(err, 'Không thể đặt lịch hẹn. Vui lòng thử lại.') });
    },
  });

  const cancelMut = useMutation({
    mutationFn: (id: string) => cancelMyAppointmentApi(id, 'Khách hàng hủy từ cổng trực tuyến'),
    onSuccess: () => {
      setConfirmCancelId(null);
      setFeedback({ type: 'success', text: 'Đã hủy lịch hẹn thành công.' });
      void qc.invalidateQueries({ queryKey: ['appointments'] });
    },
    onError: (err) => {
      setConfirmCancelId(null);
      setFeedback({ type: 'error', text: extractApiErrorMessage(err, 'Không thể hủy lịch hẹn.') });
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!user) {
      openAuthModal('login');
      return;
    }

    const nextErrors: { slot?: string; phone?: string } = {};
    if (!showroomId || !slotId) {
      nextErrors.slot = 'Vui lòng chọn một khung giờ khả dụng bên trên.';
    }
    if (customerPhone.trim().length < 8) {
      nextErrors.phone = 'Số điện thoại liên hệ phải có tối thiểu 8 ký tự.';
    }

    if (nextErrors.slot || nextErrors.phone) {
      setFieldErrors(nextErrors);
      setFeedback({
        type: 'error',
        text: nextErrors.slot ?? nextErrors.phone ?? 'Vui lòng kiểm tra lại thông tin đặt lịch.',
      });
      if (nextErrors.slot) shakeElement(slotGroupScope.current, animateSlotGroup);
      if (nextErrors.phone) shakeElement(phoneScope.current, animatePhone);
      return;
    }

    setFieldErrors({});
    bookMut.mutate({
      showroomId,
      appointmentSlotId: slotId,
      scheduledDate,
      appointmentType,
      modelSlug: modelSlug || null,
      customerPhone: customerPhone.trim(),
      notes: notes.trim() || null,
    });
  }

  const selectedModel = carsQ.data?.items.find((car) => car.slug === modelSlug);
  const selectedPhoto = selectedModel?.thumbnailUrl || '/duong-dua/catalog-showroom.jpg';

  return (
    <CustomerPageFrame
      title="Đặt lịch lái thử"
      description="Chọn mẫu xe, showroom và khung giờ còn trống để lái thử hoặc tư vấn cùng AUTO360."
      actions={<Link href="/cars" className={styles.button}>Xem danh mục xe</Link>}
    >
      <div className={styles.workflow}>
        <form
          onSubmit={handleSubmit}
          className={`${styles.workflowCard} ${styles.bookingForm}`}
          aria-labelledby="test-drive-form-title"
          noValidate
        >
          <h2 id="test-drive-form-title">Thông tin lịch hẹn</h2>
          <div className={styles.fields}>
            <label className={styles.spanFields}>
              Mẫu xe quan tâm
              <select id="apt-model" className="mt-1.5 block w-full px-3" value={modelSlug}
                onChange={(e) => setModelSlug(e.target.value)}>
                <option value="">Chọn mẫu xe (tùy chọn)</option>
                {carsQ.data?.items.map((car) => (
                  <option key={car.id} value={car.slug}>{car.brandName} {car.name}</option>
                ))}
              </select>
            </label>
            {carsQ.isError && (
              <p role="alert" className={styles.spanFields}>
                Không tải được mẫu xe.{' '}
                <button type="button" onClick={() => void carsQ.refetch()} className={styles.textLink}>Thử lại</button>
              </p>
            )}
            <label>
              Nhu cầu
              <select id="apt-service" className="mt-1.5 block w-full px-3" value={appointmentType}
                onChange={(e) => setAppointmentType(e.target.value === 'Consultation' ? 'Consultation' : 'TestDrive')}>
                <option value="TestDrive">Lái thử xe</option>
                <option value="Consultation">Tư vấn cấu hình</option>
              </select>
            </label>
            <label>
              Showroom
              <select id="apt-showroom" className="mt-1.5 block w-full px-3" value={showroomId}
                disabled={showroomsQ.isLoading || showroomsQ.isError}
                onChange={(e) => {
                  setShowroomId(e.target.value);
                  setSlotId('');
                  setFieldErrors((prev) => ({ ...prev, slot: undefined }));
                }}>
                <option value="" disabled>{showroomsQ.isLoading ? 'Đang tải showroom…' : 'Chọn showroom'}</option>
                {showroomsQ.data?.map((showroom) => (
                  <option key={showroom.id} value={showroom.id}>{showroom.name}</option>
                ))}
              </select>
            </label>
            {showroomsQ.isError && (
              <p role="alert" className={styles.spanFields}>
                Không tải được showroom.{' '}
                <button type="button" onClick={() => void showroomsQ.refetch()} className={styles.textLink}>Thử lại</button>
              </p>
            )}
            <label>
              Ngày hẹn
              <input id="apt-date" type="date" min={tomorrowIso()} className="mt-1.5 block w-full px-3"
                value={scheduledDate}
                onChange={(e) => {
                  setScheduledDate(e.target.value);
                  setSlotId('');
                  setFieldErrors((prev) => ({ ...prev, slot: undefined }));
                }} />
            </label>
            <div ref={slotGroupScope}>
              <label htmlFor="apt-slot">Khung giờ</label>
              <select id="apt-slot" className="mt-1.5 block w-full px-3" value={slotId}
                disabled={!showroomId || !scheduledDate || slotsQ.isLoading || slotsQ.isError}
                aria-invalid={Boolean(fieldErrors.slot)}
                aria-describedby={fieldErrors.slot ? 'apt-slot-error' : undefined}
                onChange={(e) => {
                  setSlotId(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, slot: undefined }));
                }}>
                <option value="">{slotsQ.isLoading ? 'Đang tải khung giờ…' : 'Chọn khung giờ'}</option>
                {slotsQ.data?.map((slot) => (
                  <option key={slot.id} value={slot.id} disabled={slot.remainingCapacity <= 0}>
                    {slot.timeSlot} · {slot.remainingCapacity > 0 ? `Còn ${slot.remainingCapacity} suất` : 'Hết suất'}
                  </option>
                ))}
              </select>
              {slotsQ.isError ? (
                <p role="alert" className="mt-1 text-sm text-[#ff818d]">
                  Không tải được khung giờ.{' '}
                  <button type="button" onClick={() => void slotsQ.refetch()} className={styles.textLink}>Thử lại</button>
                </p>
              ) : slotsQ.data?.length === 0 ? (
                <p role="status" className="mt-1 text-sm text-[#c6c6c8]">Chưa có khung giờ trong ngày này.</p>
              ) : null}
              {fieldErrors.slot && (
                <p id="apt-slot-error" className="mt-1 text-sm text-[#ff818d]">{fieldErrors.slot}</p>
              )}
            </div>
            <div className={styles.spanFields} ref={phoneScope}>
              <label htmlFor="apt-phone">Số điện thoại xác nhận</label>
              <input id="apt-phone" type="tel" autoComplete="tel" required
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={fieldErrors.phone ? 'apt-phone-error' : undefined}
                className="mt-1.5 block w-full px-3"
                value={customerPhone}
                onChange={(e) => {
                  setCustomerPhone(e.target.value);
                  if (e.target.value.trim().length >= 8) {
                    setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                  }
                }} />
              {fieldErrors.phone && (
                <p id="apt-phone-error" className="mt-1 text-sm text-[#ff818d]">{fieldErrors.phone}</p>
              )}
            </div>
            <label className={styles.spanFields}>
              Ghi chú (tùy chọn)
              <textarea id="apt-notes" className="mt-1.5 block w-full px-3 py-2"
                value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </div>
          {feedback && (
            <p role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`mt-4 border-l-2 p-3 text-sm ${feedback.type === 'success'
                ? 'border-emerald-400/60 bg-emerald-400/10 text-emerald-100'
                : 'border-[#ff384e] bg-[#35191e] text-[#ffccd1]'}`}>
              {feedback.text}
            </p>
          )}
          <div className={styles.formFoot}>
            <p className="text-sm text-[#c6c6c8]">Lịch hẹn được showroom xác nhận sau khi gửi.</p>
            <button type="submit" className={`${styles.button} ${styles.primary}`} disabled={bookMut.isPending}>
              {bookMut.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {!user ? 'Đăng nhập để đặt lịch' : bookMut.isPending ? 'Đang gửi yêu cầu…' : 'Xác nhận đặt lịch'}
            </button>
          </div>
        </form>

        <aside className={styles.bookingGuide} aria-label="Showroom và lịch hẹn">
          <figure>
            <img src={selectedPhoto} alt="" onError={(e) => {
              if (e.currentTarget.getAttribute('src') !== '/duong-dua/catalog-showroom.jpg') {
                e.currentTarget.src = '/duong-dua/catalog-showroom.jpg';
              }
            }} />
            <figcaption>
              {selectedModel ? `${selectedModel.brandName} ${selectedModel.name}` : selectedShowroom?.name ?? 'Showroom AUTO360'}
            </figcaption>
          </figure>
          {selectedShowroom && (
            <section className={styles.workflowCard}>
              <h2>{selectedShowroom.name}</h2>
              <address className="mt-2 text-sm not-italic text-[#c6c6c8]">
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-[#ff818d]" aria-hidden="true" />
                  {selectedShowroom.address}, {selectedShowroom.city}
                </p>
                {selectedShowroom.phone && (
                  <a className={`${styles.textLink} mt-1 inline-flex items-center gap-2`}
                    href={`tel:${selectedShowroom.phone.replace(/[^+0-9]/g, '')}`}>
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />{selectedShowroom.phone}
                  </a>
                )}
              </address>
            </section>
          )}
          <section className={styles.workflowCard} aria-labelledby="my-appointments-title">
            <h2 id="my-appointments-title">Lịch hẹn của tôi</h2>
            {!user ? (
              <>
                <p className="mt-2 text-sm text-[#c6c6c8]">Đăng nhập để theo dõi và quản lý lịch hẹn.</p>
                <button type="button" onClick={() => openAuthModal('login')} className={`${styles.button} mt-3`}>
                  Đăng nhập ngay
                </button>
              </>
            ) : myAptsQ.isLoading ? (
              <p role="status" className="mt-2">Đang tải lịch hẹn…</p>
            ) : myAptsQ.isError ? (
              <p role="alert" className="mt-2">
                Không tải được lịch hẹn.{' '}
                <button type="button" onClick={() => void myAptsQ.refetch()} className={styles.textLink}>Thử lại</button>
              </p>
            ) : !myAptsQ.data?.length ? (
              <p className="mt-2 text-sm text-[#c6c6c8]">Bạn chưa đặt lịch hẹn nào tại AUTO360.</p>
            ) : (
              <ul className="mt-3 grid gap-2">
                {myAptsQ.data.map((apt) => {
                  const badge = STATUS_BADGE[apt.status] ?? STATUS_BADGE.Pending;
                  const canCancel = apt.status === 'Pending' || apt.status === 'Confirmed';
                  return (
                    <li key={apt.id} className={`${styles.record} text-sm`} data-highlight={recentlyBookedCode === apt.appointmentCode}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong>{apt.appointmentCode}</strong>
                        <span className={`rounded-sm border px-2 py-0.5 text-xs ${badge.cls}`}>{badge.label}</span>
                      </div>
                      <p className="mt-1"><strong>{apt.modelName || apt.showroomName}</strong></p>
                      <p className="text-[#c6c6c8]">{apt.timeSlot} · {apt.scheduledDate}{apt.modelName && ` · ${apt.showroomName}`}</p>
                      {canCancel && (
                        <div className={`${styles.actions} mt-2`}>
                          {confirmCancelId === apt.id ? (
                            <>
                              <button type="button" disabled={cancelMut.isPending} onClick={() => cancelMut.mutate(apt.id)}
                                className={`${styles.button} ${styles.primary}`}>Đồng ý hủy</button>
                              <button type="button" disabled={cancelMut.isPending} onClick={() => setConfirmCancelId(null)}
                                className={styles.button}>Giữ lịch</button>
                            </>
                          ) : (
                            <button type="button" onClick={() => setConfirmCancelId(apt.id)} className={styles.textLink}>
                              Hủy lịch hẹn này
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </CustomerPageFrame>
  );
}
