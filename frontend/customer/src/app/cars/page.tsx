import { ClientSuspenseBoundary } from '../../components/layout/ClientSuspenseBoundary';
import { CatalogPage } from '../../views/CatalogPage';

export default function Page() {
  return (
    <ClientSuspenseBoundary fallbackText="Đang tải danh mục AUTO360...">
      <CatalogPage />
    </ClientSuspenseBoundary>
  );
}
