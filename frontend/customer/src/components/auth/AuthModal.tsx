import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AxiosError } from 'axios';
import { X } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';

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
    if (!isAuthModalOpen) {
      setPassword('');
      setErrorMsg(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAuthModalOpen, closeAuthModal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (authModalTab === 'login') {
        await login(email.trim(), password);
      } else {
        await registerAndLogin(email.trim(), password, fullName.trim(), phoneNumber.trim() || undefined);
      }
      setPassword('');
    } catch (err) {
      const ax = err as AxiosError<{ detail?: string; title?: string }>;
      setErrorMsg(ax.response?.data?.detail ?? ax.response?.data?.title ?? 'Không thể xác thực tài khoản.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isAuthModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={closeAuthModal}
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded border border-[#BFC3C9]/20 bg-[#141518] p-7 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.22em] text-[#D71920] uppercase">
                  AUTO360 ID
                </p>
                <h2 className="font-display mt-1 text-xl font-semibold text-[#F5F5F5]">
                  {authModalTab === 'login' ? 'Đăng nhập tài khoản' : 'Tạo tài khoản Khách hàng'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeAuthModal}
                className="rounded p-1.5 text-[#727780] transition hover:text-[#F5F5F5]"
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-1 rounded bg-[#08090B] p-1">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  openAuthModal('login');
                }}
                className={`rounded py-2 text-xs font-semibold tracking-[0.12em] uppercase transition ${
                  authModalTab === 'login'
                    ? 'bg-[#1E2025] text-[#F5F5F5]'
                    : 'text-[#727780] hover:text-[#BFC3C9]'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  openAuthModal('register');
                }}
                className={`rounded py-2 text-xs font-semibold tracking-[0.12em] uppercase transition ${
                  authModalTab === 'register'
                    ? 'bg-[#1E2025] text-[#F5F5F5]'
                    : 'text-[#727780] hover:text-[#BFC3C9]'
                }`}
              >
                Đăng ký
              </button>
            </div>

            {errorMsg && (
              <div className="mt-4 rounded border border-[#D71920]/50 bg-[#D71920]/10 px-3.5 py-2.5 text-xs text-[#F5F5F5]">
                {errorMsg}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
              {authModalTab === 'register' && (
                <>
                  <div>
                    <label className="block text-[11px] tracking-[0.14em] text-[#BFC3C9] uppercase">
                      Họ và tên
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nguyễn Văn Minh"
                      className="mt-1.5 w-full rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D71920]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] tracking-[0.14em] text-[#BFC3C9] uppercase">
                      Số điện thoại (tùy chọn)
                    </label>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="0909 123 456"
                      className="mt-1.5 w-full rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D71920]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-[11px] tracking-[0.14em] text-[#BFC3C9] uppercase">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="khachhang1@auto360.local"
                  className="mt-1.5 w-full rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D71920]"
                />
              </div>

              <div>
                <label className="block text-[11px] tracking-[0.14em] text-[#BFC3C9] uppercase">
                  Mật khẩu
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 8 ký tự (gồm chữ hoa, số, ký tự đặc biệt)"
                  className="mt-1.5 w-full rounded border border-[#BFC3C9]/20 bg-[#08090B] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none focus:border-[#D71920]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 w-full rounded bg-[#D71920] py-3 text-xs font-semibold tracking-[0.18em] text-[#F5F5F5] uppercase transition hover:bg-[#b8141a] disabled:opacity-50"
              >
                {submitting
                  ? 'Đang xử lý...'
                  : authModalTab === 'login'
                    ? 'Đăng nhập vào AUTO360'
                    : 'Hoàn tất đăng ký'}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
