import { AdminProtectedPage } from '../../components/AdminPortalProvider';
import { AppointmentsView } from '../../views/OperationsViews';

export default function AppointmentsPage() {
  return (
    <AdminProtectedPage requiredPermission="appointment.manage">
      <AppointmentsView />
    </AdminProtectedPage>
  );
}
