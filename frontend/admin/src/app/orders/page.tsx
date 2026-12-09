import { AdminProtectedPage } from '../../components/AdminPortalProvider';
import { OrdersView } from '../../views/OperationsViews';

export default function OrdersPage() {
  return (
    <AdminProtectedPage requiredPermission={['order.view', 'payment.view']}>
      <OrdersView />
    </AdminProtectedPage>
  );
}
