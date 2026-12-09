import { AdminProtectedPage } from '../../components/AdminPortalProvider';
import { InventoryView } from '../../views/OperationsViews';

export default function InventoryPage() {
  return (
    <AdminProtectedPage requiredPermission="inventory.view">
      <InventoryView />
    </AdminProtectedPage>
  );
}
