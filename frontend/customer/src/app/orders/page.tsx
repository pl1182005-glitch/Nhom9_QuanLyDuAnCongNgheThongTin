import { ClientSuspenseBoundary } from '../../components/layout/ClientSuspenseBoundary';
import { OrdersPage } from '../../views/OrdersPage';

export default function Page() {
  return (
    <ClientSuspenseBoundary fallbackText="Đang tải đơn hàng AUTO360...">
      <OrdersPage />
    </ClientSuspenseBoundary>
  );
}
