import { ClientSuspenseBoundary } from '../../components/layout/ClientSuspenseBoundary';
import { TestDrivePage } from '../../views/TestDrivePage';

export default function TestDriveRoute() {
  return (
    <ClientSuspenseBoundary fallbackText="Đang tải lịch lái thử AUTO360...">
      <TestDrivePage />
    </ClientSuspenseBoundary>
  );
}
