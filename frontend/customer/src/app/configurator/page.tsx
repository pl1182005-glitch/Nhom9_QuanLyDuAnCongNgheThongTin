import { ClientSuspenseBoundary } from '../../components/layout/ClientSuspenseBoundary';
import { ConfiguratorPage } from '../../views/ConfiguratorPage';

export default function Page() {
  return (
    <ClientSuspenseBoundary fallbackText="Đang tải AUTO360 3D Studio...">
      <ConfiguratorPage />
    </ClientSuspenseBoundary>
  );
}
