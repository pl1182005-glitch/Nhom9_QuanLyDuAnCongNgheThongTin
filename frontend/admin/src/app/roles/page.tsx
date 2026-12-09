import { AdminProtectedPage } from '../../components/AdminPortalProvider';
import { RolesAndUsersView } from '../../views/GovernanceViews';

export default function RolesPage() {
  return (
    <AdminProtectedPage requiredPermission={['user.manage', 'role.manage', 'audit.view']}>
      <RolesAndUsersView />
    </AdminProtectedPage>
  );
}
