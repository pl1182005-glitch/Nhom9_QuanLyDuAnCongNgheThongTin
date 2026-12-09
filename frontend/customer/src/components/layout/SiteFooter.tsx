'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCompareStore } from '../../stores/compareStore';

export function SiteFooter() {
  const pathname = usePathname();
  const compareCount = useCompareStore((state) => state.compareSlugs.length);

  return (
    <footer className="race-footer">
      <div>
        <Link href="/" className="race-footer-name">Showroom AUTO360</Link>
        <Link href="/#brands">Hãng xe</Link>
      </div>
      <nav aria-label="Liên kết nhanh">
        <Link href="/test-drive" aria-current={pathname === '/test-drive' ? 'page' : undefined}>Đặt lịch</Link>
        <Link href="/orders" aria-current={pathname === '/orders' ? 'page' : undefined}>Đơn hàng</Link>
        <Link href="/compare" aria-current={pathname === '/compare' ? 'page' : undefined}>So sánh{compareCount > 0 && <span className="race-count">{compareCount}</span>}</Link>
      </nav>
    </footer>
  );
}
