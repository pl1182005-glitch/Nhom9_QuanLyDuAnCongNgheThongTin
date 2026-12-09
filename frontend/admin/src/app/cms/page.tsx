import { AdminProtectedPage } from '../../components/AdminPortalProvider';
import { CmsView } from '../../views/GovernanceViews';

export default function CmsPage() {
  return (
    <AdminProtectedPage requiredPermission={['cms.manage', 'system.manage']}>
      <CmsView />
    </AdminProtectedPage>
  );
}
