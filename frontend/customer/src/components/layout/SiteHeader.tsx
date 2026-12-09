'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, CircleDot, MapPin, Menu, Phone, UserRound, X } from 'lucide-react';
import { fetchShowrooms } from '../../services/apiClient';
import { ADMIN_PORTAL_PATH, isAdminPortalUser, useAuthStore } from '../../stores/authStore';
import { useCompareStore } from '../../stores/compareStore';
import { NotificationBell } from './NotificationBell';

const primaryLinks = [
  { href: '/', label: 'Trang chủ' },
  { href: '/cars', label: 'Kho xe' },
  { href: '/test-drive', label: 'Lái thử' },
];

const MENU_CLOSE_MS = 180;

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/');
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function RacingMark() {
  return <span className="race-mark" aria-hidden="true"><i /><i /><i /></span>;
}

export function SiteHeader() {
  const pathname = usePathname();
  const menuDialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const restoreFocusRef = useRef(true);
  const [isMenuClosing, setIsMenuClosing] = useState(false);
  const user = useAuthStore((state) => state.user);
  const openAuthModal = useAuthStore((state) => state.openAuthModal);
  const logout = useAuthStore((state) => state.logout);
  const compareCount = useCompareStore((state) => state.compareSlugs.length);
  const showrooms = useQuery({ queryKey: ['showrooms'], queryFn: fetchShowrooms });
  const showroom = showrooms.data?.find((item) => item.code === 'SR-HCM-Q1') ?? showrooms.data?.[0];
  const phoneHref = showroom?.phone ? `tel:${showroom.phone.replace(/[^+\d]/g, '')}` : undefined;

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  function clearCloseTimer() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function openMenu() {
    const dialog = menuDialog.current;
    if (!dialog) return;
    clearCloseTimer();
    setIsMenuClosing(false);
    restoreFocusRef.current = true;
    if (!dialog.open) dialog.showModal();
    trigger.current?.setAttribute('aria-expanded', 'true');
    dialog.querySelector<HTMLElement>('[data-menu-focus]')?.focus();
  }

  function closeMenu(options?: { immediate?: boolean; restoreFocus?: boolean }) {
    const { immediate = false, restoreFocus = true } = options ?? {};
    const dialog = menuDialog.current;
    if (!dialog || !dialog.open) return;
    restoreFocusRef.current = restoreFocus;

    if (immediate || prefersReducedMotion()) {
      clearCloseTimer();
      setIsMenuClosing(false);
      dialog.close();
      return;
    }

    if (closeTimerRef.current !== null) return;
    setIsMenuClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setIsMenuClosing(false);
      if (dialog.open) dialog.close();
    }, MENU_CLOSE_MS);
  }

  function openLogin() {
    closeMenu({ immediate: true, restoreFocus: false });
    openAuthModal('login');
  }

  function menuLink(href: string, label: string, count?: number) {
    return (
      <Link
        href={href}
        aria-current={isActive(pathname, href) ? 'page' : undefined}
        onClick={() => closeMenu({ immediate: true, restoreFocus: false })}
        className="race-menu-link"
      >
        <span>{label}</span>
        {count ? <span className="race-count">{count}</span> : <ChevronRight size={15} aria-hidden="true" />}
      </Link>
    );
  }

  return (
    <>
      <header className="race-header">
        <Link href="/" className="race-wordmark" aria-label="AUTO360 – Trang chủ" onClick={() => closeMenu({ immediate: true, restoreFocus: false })}>
          <RacingMark /> <span>AUTO360</span>
        </Link>
        <nav className="race-nav" aria-label="Điều hướng chính">
          {primaryLinks.map(({ href, label }) => (
            <Link href={href} key={href} aria-current={isActive(pathname, href) ? 'page' : undefined}><span>{label}</span></Link>
          ))}
        </nav>
        <div className="race-header-actions">
          {phoneHref && (
            <a className="race-header-phone" href={phoneHref} aria-label={`Gọi ${showroom?.phone}`}>
              <Phone size={15} aria-hidden="true" /> {showroom?.phone}
            </a>
          )}
          {!user && (
            <button className="race-icon-button race-header-account" type="button" aria-label="Đăng nhập" onClick={openLogin}>
              <UserRound size={17} aria-hidden="true" />
            </button>
          )}
          <NotificationBell />
          <button ref={trigger} className="race-icon-button race-menu-trigger" type="button" aria-haspopup="dialog"
            aria-expanded="false" aria-controls="customer-menu" aria-label="Mở menu điều hướng" onClick={openMenu}>
            <Menu size={20} aria-hidden="true" />
          </button>
        </div>
      </header>

      <dialog
        ref={menuDialog}
        id="customer-menu"
        className="race-menu"
        aria-labelledby="customer-menu-title"
        data-closing={isMenuClosing ? 'true' : undefined}
        onCancel={(event) => {
          event.preventDefault();
          closeMenu();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu();
        }}
        onClose={() => {
          clearCloseTimer();
          setIsMenuClosing(false);
          trigger.current?.setAttribute('aria-expanded', 'false');
          if (restoreFocusRef.current) {
            trigger.current?.focus();
          }
          restoreFocusRef.current = true;
        }}
      >
        <div className="race-menu-frame">
          <div className="race-menu-heading">
            <h2 id="customer-menu-title"><CircleDot size={18} aria-hidden="true" />Menu</h2>
            <button
              type="button"
              autoFocus
              data-menu-focus
              className="race-icon-button"
              onClick={() => closeMenu()}
              aria-label="Đóng menu điều hướng"
            >
              <X size={22} aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Điều hướng showroom" className="race-menu-nav">
            {menuLink('/', 'Trang chủ')}
            {menuLink('/cars', 'Kho xe')}
            {menuLink('/garage', 'Garage')}
            {menuLink('/compare', 'So sánh', compareCount)}
            <Link className="race-menu-link" href="/#brands" onClick={() => closeMenu({ immediate: true, restoreFocus: false })}>Hãng xe <ChevronRight size={15} aria-hidden="true" /></Link>
            <div className="race-menu-divider" aria-hidden="true"><RacingMark /></div>
            {menuLink('/configurator', 'Cấu hình 3D')}
            {menuLink('/test-drive', 'Đặt lịch lái thử')}
            {menuLink('/orders', 'Đơn hàng')}
            {menuLink('/news', 'Tin tức & ưu đãi')}
          </nav>
          <div className="race-menu-account">
            {user ? (
              <>
                <span>{user.fullName}</span>
                {isAdminPortalUser(user) && <a className="race-button" href={ADMIN_PORTAL_PATH} onClick={() => closeMenu({ immediate: true, restoreFocus: false })}>Quản trị</a>}
                <button type="button" className="race-button" onClick={() => { closeMenu({ immediate: true }); void logout(); }}>Đăng xuất</button>
              </>
            ) : (
              <button className="race-button race-button-primary" type="button" onClick={openLogin}>Đăng nhập / Đăng ký</button>
            )}
          </div>
          {showroom && (
            <address className="race-menu-contact">
              <MapPin size={18} aria-hidden="true" />
              <div>
                <strong>{showroom.name}</strong>
                <p>{showroom.address}</p>
                {showroom.openingHours && <p>{showroom.openingHours}</p>}
                {phoneHref && <a href={phoneHref}><Phone size={14} aria-hidden="true" />{showroom.phone}</a>}
              </div>
            </address>
          )}
        </div>
      </dialog>
    </>
  );
}
