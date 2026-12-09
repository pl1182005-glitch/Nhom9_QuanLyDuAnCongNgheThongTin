import { AdminProtectedPage } from '../../components/AdminPortalProvider';
import { Assets3DView } from '../../views/CatalogViews';

export default function Assets3DPage() {
  return (
    <AdminProtectedPage requiredPermission="asset3d.view">
      <Assets3DView />
    </AdminProtectedPage>
  );
}
