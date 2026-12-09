'use client';

import { useEffect, useState } from 'react';
import { AxiosError } from 'axios';
import { X } from 'lucide-react';
import { CustomerDialog } from '../ui/CustomerDialog';
import styles from '../ui/CustomerJourneys.module.css';
import { ADMIN_PORTAL_PATH, isAdminPortalUser, useAuthStore } from '../../stores/authStore';

export function AuthModal() {
  const { isAuthModalOpen, authModalTab, closeAuthModal, openAuthModal, login, registerAndLogin } =
    useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthModalOpen) return;
    setPassword('');
    setErrorMsg(null);
  }, [isAuthModalOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (authModalTab === 'login') {
        const loggedInUser = await login(email.trim(), password);
        setPassword('');
        if (isAdminPortalUser(loggedInUser)) {
          window.location.replace(ADMIN_PORTAL_PATH);
          return;
        }
      } else {
        await registerAndLogin(email.trim(), password, fullName.trim(), phoneNumber.trim() || undefined);
        setPassword('');
      }
    } catch (err) {
      const ax = err as AxiosError<{ detail?: string; title?: string }>;
      setErrorMsg(ax.response?.data?.detail ?? ax.response?.data?.title ?? 'Không thể xác thực tài khoản.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isAuthModalOpen) return null;

  return (
    <CustomerDialog titleId="customer-auth-title" onDismiss={closeAuthModal}>
      <div className={styles.modalSurface}>
            <div className={styles.modalHeading}>
              <div>
                <p className="text-[10px] font-semibold tracking-[0.22em] text-[#D71920] uppercase">
                  AUTO360 ID
                </p>
                <h2 id="customer-auth-title">
                  {authModalTab === 'login' ? 'Đăng nhập tài khoản' : 'Tạo tài khoản Khách hàng'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeAuthModal}
                className={styles.close}
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Chọn cách xác thực">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  openAuthModal('login');
                }}
                aria-pressed={authModalTab === 'login'}
                className={styles.button}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  openAuthModal('register');
                }}
                aria-pressed={authModalTab === 'register'}
                className={styles.button}
              >
                Đăng ký
              </button>
            </div>

            {errorMsg && (
              <div role="alert" className="mt-4 rounded border border-[#D71920]/50 bg-[#D71920]/10 px-3.5 py-2.5 text-sm text-[#F5F5F5]">
                {errorMsg}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
              {authModalTab === 'register' && (
                <>
                  <div>
                    <label htmlFor="auth-name" className="block">
                      Họ và tên
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      required
                      minLength={2}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nguyễn Văn Minh"
                      className="mt-1.5 w-full rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D71920]"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-phone" className="block">
                      Số điện thoại (tùy chọn)
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      autoComplete="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="0909 123 456"
                      className="mt-1.5 w-full rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D71920]"
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-email" className="block">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  data-dialog-focus
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ten@vidu.vn"
                  className="mt-1.5 w-full rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D71920]"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block">
                  Mật khẩu
                </label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={authModalTab === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={authModalTab === 'login' ? undefined : 8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={authModalTab === 'login'
                    ? 'Nhập mật khẩu'
                    : 'Tối thiểu 8 ký tự (gồm chữ hoa, số, ký tự đặc biệt)'}
                  className="mt-1.5 w-full rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D71920]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`${styles.button} ${styles.primary} mt-2 w-full`}
              >
                {submitting
                  ? 'Đang xử lý...'
                  : authModalTab === 'login'
                    ? 'Đăng nhập vào AUTO360'
                    : 'Hoàn tất đăng ký'}
              </button>
            </form>
      </div>
    </CustomerDialog>
  );
}
