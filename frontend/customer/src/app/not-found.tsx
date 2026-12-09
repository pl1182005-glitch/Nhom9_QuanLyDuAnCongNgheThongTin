import Link from 'next/link';
import { CustomerPageFrame } from '../components/ui/CustomerPageFrame';
import styles from '../components/ui/CustomerJourneys.module.css';

export default function NotFound() {
  return (
    <CustomerPageFrame title="Không tìm thấy trang" description="Đường dẫn này có thể đã thay đổi.">
      <div className={styles.actions}>
        <Link href="/cars" className={`${styles.button} ${styles.primary}`}>Về kho xe</Link>
        <Link href="/" className={styles.button}>Về trang chủ</Link>
      </div>
    </CustomerPageFrame>
  );
}
