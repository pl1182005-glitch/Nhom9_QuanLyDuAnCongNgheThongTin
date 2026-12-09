import { AdminProtectedPage } from '../../components/AdminPortalProvider';
import { CarsView } from '../../views/CatalogViews';

export default function CarsPage() {
  return (
    <AdminProtectedPage requiredPermission="vehicle.view">
      <CarsView />
    </AdminProtectedPage>
  );
}
