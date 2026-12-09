import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { AdminPortalProvider } from '../components/AdminPortalProvider';
import '../index.css';

export const metadata: Metadata = {
  title: 'AUTO360 – Quản trị showroom',
  description: 'Cổng quản trị showroom ô tô cao cấp AUTO360',
};

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <AntdRegistry>
          <AdminPortalProvider>{children}</AdminPortalProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
