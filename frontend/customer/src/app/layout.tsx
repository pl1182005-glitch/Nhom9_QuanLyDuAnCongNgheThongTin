import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '../index.css';
import '../duong-dua.css';
import { CustomerShell } from './CustomerShell';

export const metadata: Metadata = {
  title: 'AUTO360 – Showroom ô tô & Cấu hình 3D',
  description: 'Khám phá kho xe AUTO360, so sánh thông số, cấu hình xe 3D và đặt lịch lái thử.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body className="antialiased">
        <CustomerShell>{children}</CustomerShell>
      </body>
    </html>
  );
}
