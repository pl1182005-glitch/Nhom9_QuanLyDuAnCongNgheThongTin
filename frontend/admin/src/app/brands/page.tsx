import { AdminProtectedPage } from '../../components/AdminPortalProvider';
import { BrandsView } from '../../views/CatalogViews';

export default function BrandsPage() {
  return (
    <AdminProtectedPage requiredPermission="brand.view">
      <BrandsView />
    </AdminProtectedPage>
  );
}
