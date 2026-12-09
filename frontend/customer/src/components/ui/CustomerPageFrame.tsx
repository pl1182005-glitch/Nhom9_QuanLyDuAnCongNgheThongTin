import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './CustomerJourneys.module.css';

export function CustomerPageFrame({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.page}>
      <div className={styles.panel}>
        <nav className={styles.breadcrumbs} aria-label="Đường dẫn trang">
          <Link href="/">AUTO360</Link>
          <ChevronRight aria-hidden="true" />
          <span aria-current="page">{title}</span>
        </nav>
        <header className={styles.pageHeading}>
          <div>
            <h1>{title}</h1>
            {description && <p>{description}</p>}
          </div>
          {actions && <div className={styles.actions}>{actions}</div>}
        </header>
        {children}
      </div>
    </div>
  );
}
