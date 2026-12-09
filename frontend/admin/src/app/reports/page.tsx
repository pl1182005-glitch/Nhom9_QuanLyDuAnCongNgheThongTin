import { AdminProtectedPage } from '../../components/AdminPortalProvider';
import { ReportsView } from '../../views/GovernanceViews';

export default function ReportsPage() {
  return (
    <AdminProtectedPage requiredPermission="report.view">
      <ReportsView />
    </AdminProtectedPage>
  );
}
