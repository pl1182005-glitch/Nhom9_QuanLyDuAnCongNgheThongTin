import { AdminProtectedPage } from '../../components/AdminPortalProvider';
import { ShowroomsView } from '../../views/OperationsViews';

export default function ShowroomsPage() {
  return (
    <AdminProtectedPage requiredPermission="showroom.manage">
      <ShowroomsView />
    </AdminProtectedPage>
  );
}
