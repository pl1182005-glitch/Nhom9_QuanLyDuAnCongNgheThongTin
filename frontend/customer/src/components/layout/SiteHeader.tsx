import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import { Car, ChevronDown, GitCompareArrows, Layers, LogOut, Menu, User, X } from 'lucide-react';
import { fetchBrands, fetchCatalogLookups } from '../../services/apiClient';
import { useAuthStore } from '../../stores/authStore';
import { useCompareStore } from '../../stores/compareStore';

export function SiteHeader() {
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!megaOpen && !mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMegaOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [megaOpen, mobileOpen]);

  const { user, openAuthModal, logout } = useAuthStore();
  const compareCount = useCompareStore((s) => s.compareSlugs.length);

  const brandsQuery = useQuery({ queryKey: ['catalog', 'brands'], queryFn: fetchBrands });
  const lookupsQuery = useQuery({ queryKey: ['catalog', 'lookups'], queryFn: fetchCatalogLookups });

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-xs font-medium tracking-[0.16em] uppercase transition ${
      isActive ? 'text-[#F5F5F5]' : 'text-[#BFC3C9] hover:text-[#F5F5F5]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#BFC3C9]/14 bg-[#08090B]/92 backdrop-blur-md">
      <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-5 lg:px-10">
        {/* Brand Crest */}
        <Link
          to="/"
          onClick={() => {
            setMegaOpen(false);
            setMobileOpen(false);
          }}
          className="flex items-center gap-3"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-[#D71920]" />
          <div className="flex flex-col">
            <span className="font-display text-sm font-semibold tracking-[0.32em] text-[#F5F5F5] uppercase">
              AUTO360
            </span>
            <span className="text-[9px] tracking-[0.22em] text-[#727780] uppercase">
              Virtual Car Studio
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-7 lg:flex">
          <button
            type="button"
            aria-expanded={megaOpen}
            onClick={() => setMegaOpen((o) => !o)}
            className="flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] text-[#BFC3C9] uppercase transition hover:text-[#F5F5F5]"
          >
            <span>Thương hiệu</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${megaOpen ? 'rotate-180' : ''}`} />
          </button>
          <NavLink to="/cars" className={navLinkClass} onClick={() => setMegaOpen(false)}>
            Danh mục xe
          </NavLink>
          <NavLink to="/configurator" className={navLinkClass} onClick={() => setMegaOpen(false)}>
            Showroom 3D
          </NavLink>
          <NavLink to="/compare" className={navLinkClass} onClick={() => setMegaOpen(false)}>
            <span className="inline-flex items-center gap-1.5">
              <GitCompareArrows className="h-3.5 w-3.5" />
              So sánh
              {compareCount > 0 && (
                <span className="rounded bg-[#D71920] px-1.5 py-0.5 font-mono-tabular text-[10px] text-[#F5F5F5]">
                  {compareCount}
                </span>
              )}
            </span>
          </NavLink>
          <NavLink to="/garage" className={navLinkClass} onClick={() => setMegaOpen(false)}>
            Garage của tôi
          </NavLink>
        </nav>

        {/* Right Actions */}
        <div className="hidden items-center gap-3 lg:flex">
          <Link
            to="/configurator/porsche-911-carrera"
            className="inline-flex items-center gap-2 rounded bg-[#D71920] px-4 py-2 text-[11px] font-semibold tracking-[0.16em] text-[#F5F5F5] uppercase transition hover:bg-[#b8141a]"
          >
            <Layers className="h-3.5 w-3.5" />
            Cấu hình 3D
          </Link>

          {user ? (
            <div className="flex items-center gap-2 rounded border border-[#BFC3C9]/20 bg-[#141518] px-3 py-1.5">
              <User className="h-3.5 w-3.5 text-[#D71920]" />
              <span className="max-w-[140px] truncate text-xs text-[#F5F5F5]">{user.fullName}</span>
              <button
                type="button"
                onClick={() => void logout()}
                title="Đăng xuất"
                className="ml-1 text-[#727780] transition hover:text-[#F5F5F5]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="rounded border border-[#BFC3C9]/25 px-4 py-2 text-[11px] font-medium tracking-[0.14em] text-[#F5F5F5] uppercase transition hover:border-[#F5F5F5]"
            >
              Đăng nhập
            </button>
          )}
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          className="rounded border border-[#BFC3C9]/20 p-2 text-[#F5F5F5] lg:hidden"
          aria-label="Mở menu điều hướng"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Desktop Mega Menu Drawer */}
      <AnimatePresence>
        {megaOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="hidden border-t border-[#BFC3C9]/14 bg-[#0D0F13]/98 shadow-2xl backdrop-blur-xl lg:block"
          >
            <div className="mx-auto grid max-w-[1440px] grid-cols-12 gap-8 px-10 py-8">
              <div className="col-span-8">
                <p className="text-[11px] font-semibold tracking-[0.2em] text-[#727780] uppercase">
                  8 Thương hiệu Đẳng cấp Quốc tế
                </p>
                <div className="mt-4 grid grid-cols-4 gap-3">
                  {brandsQuery.data?.map((brand) => (
                    <button
                      key={brand.id}
                      type="button"
                      onClick={() => {
                        setMegaOpen(false);
                        navigate(`/cars?brand=${brand.slug}`);
                      }}
                      className="group rounded border border-[#BFC3C9]/12 bg-[#141518] p-4 text-left transition hover:border-[#D71920]/70"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] tracking-[0.14em] text-[#727780] uppercase">
                          {brand.country}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-[#D71920]">
                          {brand.modelCount}
                        </span>
                      </div>
                      <p className="font-display mt-1.5 text-base font-semibold text-[#F5F5F5] group-hover:text-white">
                        {brand.name}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
              <div className="col-span-4 border-l border-[#BFC3C9]/12 pl-8">
                <p className="text-[11px] font-semibold tracking-[0.2em] text-[#727780] uppercase">
                  Khám phá theo Kiểu dáng
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {lookupsQuery.data?.bodyTypes.map((bt) => (
                    <button
                      key={bt.id}
                      type="button"
                      onClick={() => {
                        setMegaOpen(false);
                        navigate(`/cars?bodyType=${bt.slug}`);
                      }}
                      className="rounded border border-[#BFC3C9]/20 px-3 py-1.5 text-xs text-[#BFC3C9] transition hover:border-[#F5F5F5] hover:text-[#F5F5F5]"
                    >
                      {bt.name}
                    </button>
                  ))}
                </div>
                <div className="mt-6 rounded border border-[#BFC3C9]/12 bg-[#141518] p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F5F5]">
                    <Car className="h-4 w-4 text-[#D71920]" />
                    <span>Trải nghiệm Virtual Car Studio 3D</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#BFC3C9]">
                    Tùy biến màu sơn PBR thời gian thực, mâm xe, nội thất da Nappa và tính giá tự động.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setMegaOpen(false);
                      navigate('/configurator/porsche-911-carrera');
                    }}
                    className="mt-3 text-[11px] font-semibold tracking-[0.16em] text-[#D71920] uppercase hover:underline"
                  >
                    Mở Studio 3D ngay →
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-t border-[#BFC3C9]/14 bg-[#0D0F13] px-5 py-5 lg:hidden"
          >
            <div className="flex flex-col gap-4">
              <NavLink to="/" className={navLinkClass} onClick={() => setMobileOpen(false)}>Trang chủ</NavLink>
              <NavLink to="/cars" className={navLinkClass} onClick={() => setMobileOpen(false)}>Danh mục xe</NavLink>
              <NavLink to="/configurator" className={navLinkClass} onClick={() => setMobileOpen(false)}>Showroom 3D</NavLink>
              <NavLink to="/compare" className={navLinkClass} onClick={() => setMobileOpen(false)}>So sánh ({compareCount})</NavLink>
              <NavLink to="/garage" className={navLinkClass} onClick={() => setMobileOpen(false)}>Garage của tôi</NavLink>
              <div className="border-t border-[#BFC3C9]/14 pt-4">
                {user ? (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#F5F5F5]">{user.fullName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        void logout();
                      }}
                      className="text-xs text-[#D71920] uppercase"
                    >
                      Đăng xuất
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      openAuthModal('login');
                    }}
                    className="w-full rounded bg-[#D71920] py-2.5 text-xs font-semibold tracking-[0.16em] text-[#F5F5F5] uppercase"
                  >
                    Đăng nhập / Đăng ký
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
