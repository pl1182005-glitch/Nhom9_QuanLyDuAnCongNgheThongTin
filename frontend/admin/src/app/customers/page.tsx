import { AdminProtectedPage } from '../../components/AdminPortalProvider';
import { CustomersView } from '../../views/OperationsViews';

export default function CustomersPage() {
  return (
    <AdminProtectedPage requiredPermission={['customer.manage', 'user.manage']}>
      <CustomersView />
    </AdminProtectedPage>
  );
}
