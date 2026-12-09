import { ClientSuspenseBoundary } from '../../../../components/layout/ClientSuspenseBoundary';
import { ConfiguratorPage } from '../../../../views/ConfiguratorPage';

export default async function Page({
  params,
}: {
  params: Promise<{ shareCode: string }>;
}) {
  const { shareCode } = await params;
  return (
    <ClientSuspenseBoundary fallbackText="Đang tải cấu hình chia sẻ...">
      <ConfiguratorPage shareCode={shareCode} />
    </ClientSuspenseBoundary>
  );
}
