import { AdminProtectedPage } from '../../components/AdminPortalProvider';
import { OptionsView } from '../../views/CatalogViews';

export default function OptionsPage() {
  return (
    <AdminProtectedPage requiredPermission="option.view">
      <OptionsView />
    </AdminProtectedPage>
  );
}
