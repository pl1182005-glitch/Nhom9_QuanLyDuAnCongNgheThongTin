'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ApiOutlined,
  ArrowRightOutlined,
  CalendarOutlined,
  CarOutlined,
  DatabaseOutlined,
  DollarOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  ShoppingCartOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Empty, Skeleton, Tag } from 'antd';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AdminViewFrame } from './components/AdminPagePrimitives';
import {
  computeGlobalAttentionOrders,
  computeSyncSummary,
  diffChangedKeys,
  resolveKpiState,
  type KpiVisualState,
} from './dashboardLogic';
import {
  getAdminAppointments,
  getAdminOrders,
  getBrandsSummary,
  getCatalogSummary,
  getGatewayHealth,
  getGatewayInfo,
  getInventoryVehicles,
  getSalesReportSummary,
} from './services/adminApi';
import { hasAnyPermission, type AdminUserProfile } from './services/adminSession';
import { adminColors } from './theme/auto360AdminTheme';

const formatCount = new Intl.NumberFormat('vi-VN');
const formatTime = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
const formatVnd = (n: number) =>
  n >= 1_000_000_000
    ? `${(n / 1_000_000_000).toFixed(2)} tỷ`
    : n >= 1_000_000
      ? `${Math.round(n / 1_000_000)} triệu`
      : `${formatCount.format(n)} ₫`;

const ORDER_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  PendingDeposit: { label: 'Chờ đặt cọc', color: 'gold' },
  DepositPaid: { label: 'Đã đặt cọc', color: 'cyan' },
  Processing: { label: 'Đang xử lý', color: 'blue' },
  Preparing: { label: 'Chuẩn bị xe', color: 'geekblue' },
  ReadyForDelivery: { label: 'Sẵn sàng giao', color: 'purple' },
  Delivered: { label: 'Đã bàn giao', color: 'green' },
  Cancelled: { label: 'Đã hủy', color: 'red' },
  Refunded: { label: 'Đã hoàn cọc', color: 'magenta' },
};

export function useGatewayHealth() {
  return useQuery({
    queryKey: ['admin', 'gateway-health'],
    queryFn: ({ signal }) => getGatewayHealth(signal),
    retry: false,
    networkMode: 'always',
    refetchInterval: 30_000,
  });
}

type GatewayQuery = ReturnType<typeof useGatewayHealth>;
type StatusTone = 'success' | 'warning' | 'error' | 'info';

function gatewayStatus(gateway: GatewayQuery): { tone: StatusTone; label: string; detail: string } {
  if (gateway.isPending) return { tone: 'info', label: 'Đang kiểm tra Gateway', detail: 'Đang kiểm tra' };
  if (gateway.isError) return { tone: 'error', label: 'Không kết nối được Gateway', detail: 'Không kết nối' };
  if (!gateway.data) return { tone: 'warning', label: 'Gateway đang gặp sự cố', detail: 'Có sự cố' };
  return { tone: 'success', label: 'Gateway hoạt động', detail: 'Hoạt động' };
}

function StatusLabel({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return <span className="admin-status-label" data-tone={tone}><span aria-hidden="true" />{children}</span>;
}

export function GatewayStatus({ gateway }: { gateway: GatewayQuery }) {
  const { tone, label } = gatewayStatus(gateway);
  return <div className="admin-header-status" role="status"><StatusLabel tone={tone}>{label}</StatusLabel></div>;
}

function DataError({ title, onRetry, retrying }: { title: string; onRetry: () => void; retrying: boolean }) {
  return (
    <Alert
      type="error"
      showIcon
      title={title}
      action={<Button size="small" loading={retrying} onClick={onRetry}>Thử lại</Button>}
    />
  );
}

function StaleBanner({
  message,
  onRetry,
  retrying,
}: {
  message: string;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <div className="admin-stale-strip" role="status">
      <span>{message}</span>
      <Button size="small" loading={retrying} onClick={onRetry}>
        Thử lại
      </Button>
    </div>
  );
}

interface PriorityKpiCardProps {
  kpiKey: string;
  href: string;
  title: string;
  state: KpiVisualState;
  valueText: string;
  badgeText: string;
  badgeVariant: 'alert' | 'calm' | 'error' | 'stale' | 'loading';
  footNote: string;
  ctaLabel: string;
  icon: ReactNode;
  highlightAlert?: boolean;
  changedParity?: 'a' | 'b';
  onRetry: () => void;
  retrying: boolean;
  valueCompact?: boolean;
}

function PriorityKpiCard({
  kpiKey,
  href,
  title,
  state,
  valueText,
  badgeText,
  badgeVariant,
  footNote,
  ctaLabel,
  icon,
  highlightAlert = false,
  changedParity,
  onRetry,
  retrying,
  valueCompact = false,
}: PriorityKpiCardProps) {
  const badgeClass =
    badgeVariant === 'calm'
      ? 'admin-priority-badge admin-priority-badge--calm'
      : badgeVariant === 'error'
        ? 'admin-priority-badge admin-priority-badge--error'
        : badgeVariant === 'stale'
          ? 'admin-priority-badge admin-priority-badge--stale'
          : badgeVariant === 'loading'
            ? 'admin-priority-badge admin-priority-badge--loading'
            : 'admin-priority-badge';

  const changedClass = changedParity ? `admin-kpi-changed admin-kpi-changed--${changedParity}` : '';
  const stateClass =
    state === 'error'
      ? 'admin-priority-card--error'
      : highlightAlert
        ? 'admin-priority-card--alert'
        : '';

  return (
    <article
      className={`admin-priority-card ${stateClass} ${changedClass}`.trim()}
      data-kpi={kpiKey}
      data-kpi-state={state}
      data-kpi-changed={changedParity ? 'true' : undefined}
    >
      <div className="admin-priority-top">
        <div className="admin-priority-heading">
          <h3 className="admin-priority-label">
            <Link href={href} className="admin-priority-card-link">
              {title}
            </Link>
          </h3>
          <span className={badgeClass}>{badgeText}</span>
        </div>
        <span className="admin-metric-icon" aria-hidden="true">{icon}</span>
      </div>

      <div
        className={`admin-priority-value ${state === 'error' ? 'admin-priority-value--error' : ''} ${valueCompact ? 'admin-priority-value--compact' : ''}`.trim()}
      >
        {state === 'loading' ? (
          <Skeleton.Input active size="small" style={{ width: 96, height: 28 }} />
        ) : state === 'error' ? (
          'Không tải được'
        ) : (
          valueText
        )}
      </div>

      <div className="admin-priority-foot">
        <span>{footNote}</span>
        {state === 'error' || state === 'stale' ? (
          <Button
            size="small"
            className="admin-priority-retry"
            loading={retrying}
            onClick={onRetry}
          >
            Thử lại
          </Button>
        ) : (
          <span className="admin-priority-cta" aria-hidden="true">
            {ctaLabel} <ArrowRightOutlined />
          </span>
        )}
      </div>
    </article>
  );
}

export function Dashboard({
  gateway,
  accessToken,
  user,
}: {
  gateway: GatewayQuery;
  accessToken: string;
  user: AdminUserProfile;
}) {
  const isSuperAdmin = user.roles.includes('SuperAdmin');
  const canViewReports = hasAnyPermission(user, ['report.view']);
  const canViewOrders = hasAnyPermission(user, ['order.view']);
  const canViewAppointments = hasAnyPermission(user, ['appointment.manage']);
  const canViewInventory = hasAnyPermission(user, ['inventory.view']);

  // Live API queries (zero fabricated numbers)
  const salesReport = useQuery({
    queryKey: ['admin', 'dashboard-sales-report'],
    queryFn: () => getSalesReportSummary(accessToken),
    enabled: canViewReports,
    retry: false,
  });
  const recentOrders = useQuery({
    queryKey: ['admin', 'dashboard-orders'],
    queryFn: () => getAdminOrders(accessToken, { page: 1, pageSize: 6 }),
    enabled: canViewOrders,
    retry: false,
  });
  const pendingAppointments = useQuery({
    queryKey: ['admin', 'dashboard-appointments'],
    queryFn: () => getAdminAppointments(accessToken, { status: 'Pending', page: 1, pageSize: 5 }),
    enabled: canViewAppointments,
    retry: false,
  });
  const inventoryVehicles = useQuery({
    queryKey: ['admin', 'dashboard-inventory'],
    queryFn: () => getInventoryVehicles(accessToken),
    enabled: canViewInventory,
    retry: false,
  });
  const summary = useQuery({
    queryKey: ['admin', 'catalog-summary'],
    queryFn: ({ signal }) => getCatalogSummary(signal),
    networkMode: 'always',
    retry: false,
  });
  const brands = useQuery({
    queryKey: ['admin', 'brands'],
    queryFn: ({ signal }) => getBrandsSummary(signal),
    networkMode: 'always',
    retry: false,
  });
  const routing = useQuery({
    queryKey: ['admin', 'gateway-info'],
    queryFn: ({ signal }) => getGatewayInfo(accessToken, signal),
    enabled: isSuperAdmin,
    retry: false,
  });

  const health = gatewayStatus(gateway);
  const refreshing =
    gateway.isFetching ||
    summary.isFetching ||
    brands.isFetching ||
    routing.isFetching ||
    salesReport.isFetching ||
    recentOrders.isFetching ||
    pendingAppointments.isFetching ||
    inventoryVehicles.isFetching;

  const syncSummary = computeSyncSummary([
    {
      enabled: canViewReports,
      isPending: salesReport.isPending,
      isSuccess: salesReport.isSuccess,
      isError: salesReport.isError,
      dataUpdatedAt: salesReport.dataUpdatedAt,
    },
    {
      enabled: canViewOrders,
      isPending: recentOrders.isPending,
      isSuccess: recentOrders.isSuccess,
      isError: recentOrders.isError,
      dataUpdatedAt: recentOrders.dataUpdatedAt,
    },
    {
      enabled: canViewAppointments,
      isPending: pendingAppointments.isPending,
      isSuccess: pendingAppointments.isSuccess,
      isError: pendingAppointments.isError,
      dataUpdatedAt: pendingAppointments.dataUpdatedAt,
    },
    {
      enabled: canViewInventory,
      isPending: inventoryVehicles.isPending,
      isSuccess: inventoryVehicles.isSuccess,
      isError: inventoryVehicles.isError,
      dataUpdatedAt: inventoryVehicles.dataUpdatedAt,
    },
    {
      enabled: true,
      isPending: summary.isPending,
      isSuccess: summary.isSuccess,
      isError: summary.isError,
      dataUpdatedAt: summary.dataUpdatedAt,
    },
    {
      enabled: true,
      isPending: brands.isPending,
      isSuccess: brands.isSuccess,
      isError: brands.isError,
      dataUpdatedAt: brands.dataUpdatedAt,
    },
  ]);

  // Orders KPI: derive global counts from salesReport when report.view exists; label page-1 scope explicitly otherwise
  const ordersState = canViewReports
    ? resolveKpiState({
        isPending: salesReport.isPending,
        isError: salesReport.isError,
        data: salesReport.data,
      })
    : resolveKpiState({
        isPending: recentOrders.isPending,
        isError: recentOrders.isError,
        data: recentOrders.data,
      });

  const activeOrderTotal = canViewReports
    ? salesReport.data?.activeOrders ?? 0
    : recentOrders.data?.totalCount ?? 0;
  const globalOrderTotal = canViewReports
    ? salesReport.data?.totalOrders ?? 0
    : recentOrders.data?.totalCount ?? 0;
  const recentPageAttentionCount = (recentOrders.data?.items ?? []).filter(
    (o) => o.status === 'PendingDeposit' || o.status === 'DepositPaid' || o.status === 'Processing',
  ).length;
  const attentionOrderCount = canViewReports
    ? computeGlobalAttentionOrders(salesReport.data)
    : recentPageAttentionCount;

  // Appointments KPI
  const appointmentsState = resolveKpiState({
    isPending: pendingAppointments.isPending,
    isError: pendingAppointments.isError,
    data: pendingAppointments.data,
  });
  const pendingAptCount = pendingAppointments.data?.totalCount ?? 0;

  // Inventory KPI
  const inventoryState = resolveKpiState({
    isPending: inventoryVehicles.isPending,
    isError: inventoryVehicles.isError,
    data: inventoryVehicles.data,
  });
  const availableVins = (inventoryVehicles.data ?? []).filter((v) => v.status === 'Available').length;
  const reservedVins = (inventoryVehicles.data ?? []).filter((v) => v.status === 'Reserved').length;
  const totalVins = inventoryVehicles.data?.length ?? 0;

  // Deposits KPI
  const depositsState = resolveKpiState({
    isPending: salesReport.isPending,
    isError: salesReport.isError,
    data: salesReport.data,
  });
  const totalDepositCollected = salesReport.data?.totalDepositCollected ?? 0;
  const totalOrderValue = salesReport.data?.totalOrderValue ?? 0;

  // Settled KPI diff detection (highlights ONLY KPIs whose value actually changed after initial load)
  const settledKpiValues = useMemo(() => {
    const next: Record<string, string> = {};
    if (canViewOrders && (ordersState === 'ready' || ordersState === 'stale')) {
      next.orders = `${activeOrderTotal}|${attentionOrderCount}|${globalOrderTotal}`;
    }
    if (canViewAppointments && (appointmentsState === 'ready' || appointmentsState === 'stale')) {
      next.appointments = `${pendingAptCount}`;
    }
    if (canViewInventory && (inventoryState === 'ready' || inventoryState === 'stale')) {
      next.inventory = `${availableVins}|${reservedVins}|${totalVins}`;
    }
    if (canViewReports && (depositsState === 'ready' || depositsState === 'stale')) {
      next.deposits = `${totalDepositCollected}|${totalOrderValue}`;
    }
    return next;
  }, [
    canViewOrders,
    ordersState,
    activeOrderTotal,
    attentionOrderCount,
    globalOrderTotal,
    canViewAppointments,
    appointmentsState,
    pendingAptCount,
    canViewInventory,
    inventoryState,
    availableVins,
    reservedVins,
    totalVins,
    canViewReports,
    depositsState,
    totalDepositCollected,
    totalOrderValue,
  ]);

  const prevKpiValuesRef = useRef<Record<string, string>>({});
  const highlightTimersRef = useRef<Record<string, number>>({});
  const [changedKpis, setChangedKpis] = useState<Record<string, 'a' | 'b'>>({});
  const [refreshAnnouncement, setRefreshAnnouncement] = useState('');

  useEffect(() => {
    const changed = diffChangedKeys(prevKpiValuesRef.current, settledKpiValues);
    prevKpiValuesRef.current = { ...prevKpiValuesRef.current, ...settledKpiValues };
    if (changed.length === 0) return;

    setChangedKpis((prev) => {
      const next = { ...prev };
      for (const key of changed) {
        next[key] = prev[key] === 'a' ? 'b' : 'a';
      }
      return next;
    });

    for (const key of changed) {
      if (highlightTimersRef.current[key] !== undefined) {
        window.clearTimeout(highlightTimersRef.current[key]);
      }
      highlightTimersRef.current[key] = window.setTimeout(() => {
        setChangedKpis((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        delete highlightTimersRef.current[key];
      }, 3000);
    }
  }, [settledKpiValues]);

  useEffect(
    () => () => {
      Object.values(highlightTimersRef.current).forEach((timerId) => window.clearTimeout(timerId));
    },
    [],
  );

  // Brands Chart + single-play initial reveal latch
  const brandRows = useMemo(
    () =>
      [...(brands.data ?? [])].sort(
        (a, b) => b.modelCount - a.modelCount || a.name.localeCompare(b.name, 'vi'),
      ),
    [brands.data],
  );
  const maxModelCount = Math.max(1, ...brandRows.map((brand) => brand.modelCount));
  const chartHeight = Math.max(264, brandRows.length * 30 + 28);
  const [chartHasRevealed, setChartHasRevealed] = useState(false);

  useEffect(() => {
    if (!chartHasRevealed && brandRows.length > 0) {
      setChartHasRevealed(true);
    }
  }, [brandRows.length, chartHasRevealed]);

  const catalog =
    summary.isPending && !summary.data && brands.isPending && !brands.data
      ? ({ tone: 'info', label: 'Đang tải' } as const)
      : summary.isSuccess && brands.isSuccess
        ? ({ tone: 'success', label: 'Sẵn sàng' } as const)
        : summary.isError && brands.isError
          ? ({ tone: 'error', label: 'Lỗi dữ liệu' } as const)
          : ({ tone: 'warning', label: 'Tải một phần' } as const);

  async function refresh() {
    const beforeSnapshot = { ...prevKpiValuesRef.current };
    const results = await Promise.allSettled([
      gateway.refetch(),
      summary.refetch(),
      brands.refetch(),
      isSuperAdmin ? routing.refetch() : Promise.resolve(),
      canViewReports ? salesReport.refetch() : Promise.resolve(),
      canViewOrders ? recentOrders.refetch() : Promise.resolve(),
      canViewAppointments ? pendingAppointments.refetch() : Promise.resolve(),
      canViewInventory ? inventoryVehicles.refetch() : Promise.resolve(),
    ]);

    const failed = results.filter(
      (r) =>
        r.status === 'rejected' ||
        (r.status === 'fulfilled' &&
          r.value &&
          typeof r.value === 'object' &&
          'isError' in r.value &&
          Boolean((r.value as { isError?: boolean }).isError)),
    ).length;

    const latestChanged = diffChangedKeys(beforeSnapshot, prevKpiValuesRef.current);
    const stamp = formatTime.format(Date.now());
    if (failed > 0) {
      setRefreshAnnouncement(`Làm mới lúc ${stamp} hoàn tất với ${failed} nguồn dữ liệu chưa phản hồi.`);
    } else if (latestChanged.length > 0) {
      setRefreshAnnouncement(`Đã cập nhật ${latestChanged.length} chỉ số vận hành lúc ${stamp}.`);
    } else {
      setRefreshAnnouncement(`Dữ liệu vận hành đã đồng bộ lúc ${stamp}.`);
    }
  }

  const quickShortcuts = [
    { href: '/orders/', title: 'Báo giá & đơn hàng', desc: 'Chuyển trạng thái & đặt cọc', perm: ['order.view', 'payment.view'], icon: ShoppingCartOutlined },
    { href: '/appointments/', title: 'Lịch lái thử', desc: 'Duyệt lịch & khung giờ', perm: ['appointment.manage'], icon: CalendarOutlined },
    { href: '/inventory/', title: 'Kho xe VIN', desc: 'Nhập kho & giữ chỗ VIN', perm: ['inventory.view'], icon: DatabaseOutlined },
    { href: '/cars/', title: 'Mẫu xe & phiên bản', desc: 'Giá bán & xuất bản', perm: ['vehicle.view'], icon: CarOutlined },
    { href: '/roles/', title: 'Nhân sự & phân quyền', desc: 'RBAC & AuditLogs', perm: ['user.manage', 'role.manage', 'audit.view'], icon: SafetyCertificateOutlined },
    { href: '/reports/', title: 'Báo cáo KPI', desc: 'Doanh thu & xuất CSV', perm: ['report.view'], icon: DollarOutlined },
  ].filter((item) => hasAnyPermission(user, item.perm));

  const shownAppointments = (pendingAppointments.data?.items ?? []).slice(0, 3);
  const shownOrders = (recentOrders.data?.items ?? []).slice(0, 4);
  const hasVisibleKpis = canViewOrders || canViewAppointments || canViewInventory || canViewReports;

  return (
    <AdminViewFrame animated={false}>
      {/* Cluster 1: Compact Operational Header + 4-KPI Row */}
      <div className="admin-dash-cluster admin-dash-cluster--1">
        <header className="admin-overview">
          <div>
            <h1>Tổng quan vận hành</h1>
            <p>Theo dõi đơn hàng, lịch lái thử chờ duyệt, tồn kho VIN và tình trạng kết nối hệ thống AUTO360.</p>
          </div>
          <div className="admin-overview-actions">
            {syncSummary.latestUpdatedAt > 0 && (
              <time dateTime={new Date(syncSummary.latestUpdatedAt).toISOString()}>
                Cập nhật lúc {formatTime.format(syncSummary.latestUpdatedAt)}
              </time>
            )}
            <span className="admin-sync-scope" data-testid="dashboard-sync-scope">
              <StatusLabel tone={syncSummary.tone}>{syncSummary.label}</StatusLabel>
            </span>
            <Button
              type="primary"
              data-testid="dashboard-refresh-btn"
              icon={<ReloadOutlined aria-hidden="true" />}
              loading={refreshing}
              onClick={() => void refresh()}
            >
              Làm mới dữ liệu
            </Button>
          </div>
        </header>

        <div
          className="sr-only"
          role="status"
          aria-live="polite"
          data-testid="dashboard-refresh-status"
        >
          {refreshAnnouncement}
        </div>

        {hasVisibleKpis && (
          <section aria-labelledby="admin-priority-title">
            <div className="admin-panel-heading" style={{ marginBottom: 12 }}>
              <h2 id="admin-priority-title">Chỉ số vận hành hôm nay</h2>
              <span>Nhấn thẻ để mở trực tiếp phân hệ xử lý</span>
            </div>
            <div className="admin-priority-grid" data-testid="dashboard-kpi-grid">
              {canViewOrders && (
                <PriorityKpiCard
                  kpiKey="orders"
                  href="/orders/"
                  title={canViewReports ? 'Đơn hàng hiệu lực' : 'Đơn hàng ghi nhận'}
                  state={ordersState}
                  valueText={formatCount.format(activeOrderTotal)}
                  badgeVariant={
                    ordersState === 'error'
                      ? 'error'
                      : ordersState === 'stale'
                        ? 'stale'
                        : ordersState === 'loading'
                          ? 'loading'
                          : attentionOrderCount > 0
                            ? 'alert'
                            : 'calm'
                  }
                  badgeText={
                    ordersState === 'error'
                      ? 'Lỗi tải dữ liệu'
                      : ordersState === 'stale'
                        ? 'Dữ liệu cũ · Lỗi cập nhật'
                        : ordersState === 'loading'
                          ? 'Đang tải…'
                          : canViewReports
                            ? attentionOrderCount > 0
                              ? `${formatCount.format(attentionOrderCount)} cần xử lý`
                              : 'Ổn định'
                            : attentionOrderCount > 0
                              ? `Gần đây (trang 1): ${formatCount.format(attentionOrderCount)} chờ`
                              : 'Ổn định (trang 1)'
                  }
                  footNote={
                    ordersState === 'error'
                      ? 'Không lấy được thống kê đơn hàng'
                      : ordersState === 'loading'
                        ? 'Đang đồng bộ đơn hàng…'
                        : canViewReports
                          ? `Tổng ${formatCount.format(globalOrderTotal)} đơn hệ thống`
                          : `Phạm vi danh sách gần đây · ${formatCount.format(globalOrderTotal)} đơn`
                  }
                  ctaLabel="Xử lý"
                  icon={<ShoppingCartOutlined />}
                  highlightAlert={
                    (ordersState === 'ready' || ordersState === 'stale') && attentionOrderCount > 0
                  }
                  changedParity={changedKpis.orders}
                  onRetry={() => void (canViewReports ? salesReport.refetch() : recentOrders.refetch())}
                  retrying={canViewReports ? salesReport.isFetching : recentOrders.isFetching}
                />
              )}

              {canViewAppointments && (
                <PriorityKpiCard
                  kpiKey="appointments"
                  href="/appointments/"
                  title="Lịch lái thử chờ duyệt"
                  state={appointmentsState}
                  valueText={formatCount.format(pendingAptCount)}
                  badgeVariant={
                    appointmentsState === 'error'
                      ? 'error'
                      : appointmentsState === 'stale'
                        ? 'stale'
                        : appointmentsState === 'loading'
                          ? 'loading'
                          : pendingAptCount > 0
                            ? 'alert'
                            : 'calm'
                  }
                  badgeText={
                    appointmentsState === 'error'
                      ? 'Lỗi tải dữ liệu'
                      : appointmentsState === 'stale'
                        ? 'Dữ liệu cũ · Lỗi cập nhật'
                        : appointmentsState === 'loading'
                          ? 'Đang tải…'
                          : pendingAptCount > 0
                            ? 'Cần xác nhận'
                            : 'Đã duyệt hết'
                  }
                  footNote={
                    appointmentsState === 'error'
                      ? 'Không lấy được lịch lái thử'
                      : appointmentsState === 'loading'
                        ? 'Đang đồng bộ lịch hẹn…'
                        : pendingAptCount > 0
                          ? 'Phân công & xác nhận lịch hẹn'
                          : 'Không có lịch tồn đọng'
                  }
                  ctaLabel="Mở lịch"
                  icon={<CalendarOutlined />}
                  highlightAlert={
                    (appointmentsState === 'ready' || appointmentsState === 'stale') && pendingAptCount > 0
                  }
                  changedParity={changedKpis.appointments}
                  onRetry={() => void pendingAppointments.refetch()}
                  retrying={pendingAppointments.isFetching}
                />
              )}

              {canViewInventory && (
                <PriorityKpiCard
                  kpiKey="inventory"
                  href="/inventory/"
                  title="Xe VIN sẵn sàng giao"
                  state={inventoryState}
                  valueText={formatCount.format(availableVins)}
                  badgeVariant={
                    inventoryState === 'error'
                      ? 'error'
                      : inventoryState === 'stale'
                        ? 'stale'
                        : inventoryState === 'loading'
                          ? 'loading'
                          : 'calm'
                  }
                  badgeText={
                    inventoryState === 'error'
                      ? 'Lỗi tải dữ liệu'
                      : inventoryState === 'stale'
                        ? 'Dữ liệu cũ · Lỗi cập nhật'
                        : inventoryState === 'loading'
                          ? 'Đang tải…'
                          : `Tổng ${formatCount.format(totalVins)} VIN`
                  }
                  footNote={
                    inventoryState === 'error'
                      ? 'Không lấy được tồn kho VIN'
                      : inventoryState === 'loading'
                        ? 'Đang đồng bộ kho VIN…'
                        : `Đang giữ chỗ: ${formatCount.format(reservedVins)} VIN`
                  }
                  ctaLabel="Kho VIN"
                  icon={<DatabaseOutlined />}
                  changedParity={changedKpis.inventory}
                  onRetry={() => void inventoryVehicles.refetch()}
                  retrying={inventoryVehicles.isFetching}
                />
              )}

              {canViewReports && (
                <PriorityKpiCard
                  kpiKey="deposits"
                  href="/reports/"
                  title="Tiền cọc đã thu"
                  state={depositsState}
                  valueText={formatVnd(totalDepositCollected)}
                  valueCompact
                  badgeVariant={
                    depositsState === 'error'
                      ? 'error'
                      : depositsState === 'stale'
                        ? 'stale'
                        : depositsState === 'loading'
                          ? 'loading'
                          : 'calm'
                  }
                  badgeText={
                    depositsState === 'error'
                      ? 'Lỗi tải dữ liệu'
                      : depositsState === 'stale'
                        ? 'Dữ liệu cũ · Lỗi cập nhật'
                        : depositsState === 'loading'
                          ? 'Đang tải…'
                          : 'Đối soát trực tiếp'
                  }
                  footNote={
                    depositsState === 'error'
                      ? 'Không lấy được tổng tiền cọc'
                      : depositsState === 'loading'
                        ? 'Đang tổng hợp doanh thu…'
                        : `Giá trị đơn: ${formatVnd(totalOrderValue)}`
                  }
                  ctaLabel="Báo cáo"
                  icon={<DollarOutlined />}
                  changedParity={changedKpis.deposits}
                  onRetry={() => void salesReport.refetch()}
                  retrying={salesReport.isFetching}
                />
              )}
            </div>
          </section>
        )}
      </div>

      {/* Band 2: 2-Column Command Workspace (Stacks KPI -> Hàng đợi -> Biểu đồ -> Lối tắt & Trạng thái hệ thống on mobile/tablet) */}
      <div className="admin-command-grid">
        {/* Cluster 2: Hàng đợi cần xử lý + Biểu đồ thương hiệu */}
        <div className="admin-command-col admin-dash-cluster admin-dash-cluster--2">
          {(canViewAppointments || canViewOrders) && (
            <Card data-testid="dashboard-queue-card">
              <div className="admin-panel-heading">
                <h2>Hàng đợi cần xử lý</h2>
                <span className="admin-mono">Sales &amp; Appointment Service</span>
              </div>

              <div className="admin-queue-subsections">
                {canViewAppointments && (
                  <section
                    className="admin-queue-subsection"
                    data-testid="queue-appointments"
                    aria-labelledby="queue-apt-heading"
                  >
                    <div className="admin-queue-subsection-head">
                      <div className="admin-queue-subsection-title">
                        <h3 id="queue-apt-heading">Lịch lái thử chờ duyệt</h3>
                        <span className="admin-mono">
                          {pendingAppointments.isPending && !pendingAppointments.data
                            ? 'Đang tải…'
                            : pendingAptCount > shownAppointments.length
                              ? `Hiển thị ${shownAppointments.length}/${pendingAptCount} lịch`
                              : `${pendingAptCount} lịch chờ`}
                        </span>
                      </div>
                      <Link href="/appointments/" className="admin-subsection-link">
                        Mở Lịch lái thử <ArrowRightOutlined aria-hidden="true" />
                      </Link>
                    </div>

                    {pendingAppointments.isError && pendingAppointments.data && (
                      <StaleBanner
                        message="Dữ liệu lịch lái thử có thể đã cũ · Không thể cập nhật"
                        onRetry={() => void pendingAppointments.refetch()}
                        retrying={pendingAppointments.isFetching}
                      />
                    )}

                    {pendingAppointments.isPending && !pendingAppointments.data ? (
                      <div className="admin-queue-skeleton">
                        <Skeleton active paragraph={{ rows: 1 }} />
                        <Skeleton active paragraph={{ rows: 1 }} />
                      </div>
                    ) : pendingAppointments.isError && !pendingAppointments.data ? (
                      <DataError
                        title="Không tải được hàng đợi lịch lái thử"
                        onRetry={() => void pendingAppointments.refetch()}
                        retrying={pendingAppointments.isFetching}
                      />
                    ) : shownAppointments.length === 0 ? (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="Không có lịch lái thử nào đang chờ duyệt."
                      />
                    ) : (
                      <div className="admin-queue-list">
                        {shownAppointments.map((apt) => (
                          <div key={apt.id} className="admin-queue-row admin-queue-row--urgent">
                            <div className="admin-queue-row-main">
                              <strong className="admin-queue-title-line">
                                <span className="admin-mono">{apt.appointmentCode}</span>
                                <span className="admin-queue-sep" aria-hidden="true">·</span>
                                <span>{apt.customerName}</span>
                              </strong>
                              <span>
                                Lịch lái thử {apt.scheduledDate} ({apt.timeSlot}) · {apt.showroomCode}
                                {apt.modelName ? ` · ${apt.modelName}` : ''}
                              </span>
                            </div>
                            <div className="admin-queue-row-right">
                              <Tag color="gold" style={{ margin: 0 }}>Chờ xác nhận</Tag>
                              <Link href="/appointments/">
                                <Button size="small" type="primary">Duyệt lịch</Button>
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {canViewOrders && (
                  <section
                    className="admin-queue-subsection"
                    data-testid="queue-orders"
                    aria-labelledby="queue-ord-heading"
                  >
                    <div className="admin-queue-subsection-head">
                      <div className="admin-queue-subsection-title">
                        <h3 id="queue-ord-heading">Đơn hàng gần đây</h3>
                        <span className="admin-mono">
                          {recentOrders.isPending && !recentOrders.data
                            ? 'Đang tải…'
                            : (recentOrders.data?.totalCount ?? 0) > shownOrders.length
                              ? `Hiển thị ${shownOrders.length}/${recentOrders.data?.totalCount ?? 0} đơn`
                              : `${recentOrders.data?.totalCount ?? 0} đơn`}
                        </span>
                      </div>
                      <Link href="/orders/" className="admin-subsection-link">
                        Mở Đơn hàng <ArrowRightOutlined aria-hidden="true" />
                      </Link>
                    </div>

                    {recentOrders.isError && recentOrders.data && (
                      <StaleBanner
                        message="Dữ liệu đơn hàng gần đây có thể đã cũ · Không thể cập nhật"
                        onRetry={() => void recentOrders.refetch()}
                        retrying={recentOrders.isFetching}
                      />
                    )}

                    {recentOrders.isPending && !recentOrders.data ? (
                      <div className="admin-queue-skeleton">
                        <Skeleton active paragraph={{ rows: 1 }} />
                        <Skeleton active paragraph={{ rows: 1 }} />
                      </div>
                    ) : recentOrders.isError && !recentOrders.data ? (
                      <DataError
                        title="Không tải được danh sách đơn hàng gần đây"
                        onRetry={() => void recentOrders.refetch()}
                        retrying={recentOrders.isFetching}
                      />
                    ) : shownOrders.length === 0 ? (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="Chưa có đơn hàng nào được ghi nhận."
                      />
                    ) : (
                      <div className="admin-queue-list">
                        {shownOrders.map((ord) => {
                          const meta = ORDER_STATUS_LABELS[ord.status] ?? { label: ord.status, color: 'default' };
                          return (
                            <div key={ord.id} className="admin-queue-row">
                              <div className="admin-queue-row-main">
                                <strong className="admin-queue-title-line">
                                  <span className="admin-mono">{ord.orderCode}</span>
                                  <span className="admin-queue-sep" aria-hidden="true">·</span>
                                  <span>{ord.customerName}</span>
                                </strong>
                                <span>
                                  {ord.brandName} {ord.modelName} · {ord.showroomCode} ·{' '}
                                  <span className="admin-mono-nowrap">{formatVnd(ord.grandTotal)}</span>
                                </span>
                              </div>
                              <div className="admin-queue-row-right">
                                <Tag color={meta.color} style={{ margin: 0 }}>{meta.label}</Tag>
                                <Link href="/orders/">
                                  <Button size="small">Mở đơn</Button>
                                </Link>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}
              </div>
            </Card>
          )}

          <Card data-testid="dashboard-brand-chart">
            <section aria-labelledby="admin-chart-title">
              <div className="admin-panel-heading">
                <h2 id="admin-chart-title">Phân bố mẫu xe theo thương hiệu</h2>
                {brandRows.length > 0 && (
                  <span className="admin-mono">{formatCount.format(brandRows.length)} thương hiệu</span>
                )}
              </div>

              {brands.isError && brandRows.length > 0 && (
                <StaleBanner
                  message="Biểu đồ thương hiệu đang dùng dữ liệu đã lưu · Không thể làm mới"
                  onRetry={() => void brands.refetch()}
                  retrying={brands.isFetching}
                />
              )}

              <div className={`admin-chart ${chartHasRevealed ? 'admin-chart-reveal' : ''}`.trim()}>
                {brands.isPending && brandRows.length === 0 ? (
                  <div className="admin-chart-skeleton" role="status" aria-label="Đang tải biểu đồ">
                    {Array.from({ length: 6 }, (_, index) => (
                      <Skeleton.Input key={index} active style={{ width: `${80 - index * 7}%` }} />
                    ))}
                  </div>
                ) : brands.isError && brandRows.length === 0 ? (
                  <DataError
                    title="Không tải được biểu đồ thương hiệu"
                    onRetry={() => void brands.refetch()}
                    retrying={brands.isFetching}
                  />
                ) : brandRows.length > 0 ? (
                  <>
                    <ResponsiveContainer width="100%" height={chartHeight} initialDimension={{ width: 320, height: chartHeight }}>
                      <BarChart layout="vertical" data={brandRows} margin={{ top: 4, right: 34, bottom: 0, left: 4 }}>
                        <CartesianGrid horizontal={false} stroke={adminColors.border} strokeDasharray="3 4" />
                        <XAxis
                          type="number"
                          domain={[0, maxModelCount]}
                          allowDecimals={false}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: adminColors.subtle, fontSize: 11 }}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={122}
                          interval={0}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: adminColors.text, fontSize: 12, fontWeight: 500 }}
                        />
                        <Tooltip
                          cursor={{ fill: '#F3F5F8' }}
                          contentStyle={{
                            background: '#FFFFFF',
                            borderColor: adminColors.border,
                            borderRadius: 6,
                            color: adminColors.text,
                          }}
                          labelStyle={{ color: adminColors.text, fontWeight: 600 }}
                          itemStyle={{ color: adminColors.muted }}
                        />
                        <Bar
                          dataKey="modelCount"
                          name="Số mẫu xe"
                          fill={adminColors.red}
                          radius={[0, 4, 4, 0]}
                          barSize={14}
                          isAnimationActive={false}
                        >
                          <LabelList dataKey="modelCount" position="right" fill={adminColors.text} fontSize={12} fontWeight={600} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                    <ul className="sr-only" aria-label="Số mẫu xe theo thương hiệu">
                      {brandRows.map((b) => (
                        <li key={b.id}>{b.name}: {formatCount.format(b.modelCount)} mẫu xe</li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu thương hiệu" />
                )}
              </div>
            </section>
          </Card>
        </div>

        {/* Cluster 3: Right Rail (Lối tắt nghiệp vụ + Chỉ số danh mục + Trạng thái hệ thống) */}
        <div className="admin-command-col admin-dash-cluster admin-dash-cluster--3">
          {quickShortcuts.length > 0 && (
            <Card data-testid="dashboard-shortcuts-card">
              <div className="admin-panel-heading">
                <h2>Lối tắt nghiệp vụ</h2>
                <span className="admin-mono">{quickShortcuts.length} phân hệ</span>
              </div>
              <div className="admin-shortcut-grid">
                {quickShortcuts.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link key={item.href} href={item.href} className="admin-shortcut-tile">
                      <div className="admin-shortcut-tile-head">
                        <span className="admin-shortcut-icon" aria-hidden="true">
                          <Icon />
                        </span>
                        <strong>{item.title}</strong>
                      </div>
                      <span>{item.desc}</span>
                    </Link>
                  );
                })}
              </div>
            </Card>
          )}

          <Card data-testid="dashboard-catalog-summary">
            <div className="admin-panel-heading">
              <h2>Chỉ số danh mục showroom</h2>
              <span>Catalog API</span>
            </div>

            {summary.isError && summary.data && (
              <StaleBanner
                message="Chỉ số danh mục đang hiển thị dữ liệu cũ"
                onRetry={() => void summary.refetch()}
                retrying={summary.isFetching}
              />
            )}

            {summary.isError && !summary.data ? (
              <div style={{ marginTop: 12 }}>
                <DataError
                  title="Không tải được chỉ số danh mục"
                  onRetry={() => void summary.refetch()}
                  retrying={summary.isFetching}
                />
              </div>
            ) : (
              <div className="admin-compact-metrics">
                {[
                  { label: 'Thương hiệu', value: summary.data?.brands },
                  { label: 'Mẫu xe', value: summary.data?.carModels },
                  { label: 'Phiên bản', value: summary.data?.carVariants },
                  { label: 'Asset 3D', value: summary.data?.assets3D },
                ].map((m) => (
                  <div key={m.label} className="admin-compact-metric">
                    <span>{m.label}</span>
                    <strong>{summary.isPending && !summary.data ? '—' : formatCount.format(m.value ?? 0)}</strong>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card data-testid="dashboard-system-status">
            <section aria-labelledby="admin-system-title">
              <div className="admin-system-heading">
                <span className="admin-system-icon" aria-hidden="true"><ApiOutlined /></span>
                <h2 id="admin-system-title">Trạng thái hệ thống</h2>
              </div>
              <dl className="admin-system-list">
                <div>
                  <dt>Gateway</dt>
                  <dd className="admin-system-status-val">
                    <StatusLabel tone={health.tone}>{health.detail}</StatusLabel>
                    {gateway.isError && (
                      <Button
                        size="small"
                        loading={gateway.isFetching}
                        onClick={() => void gateway.refetch()}
                      >
                        Kiểm tra lại
                      </Button>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Danh mục xe</dt>
                  <dd><StatusLabel tone={catalog.tone}>{catalog.label}</StatusLabel></dd>
                </div>
                <div>
                  <dt>Vai trò phiên</dt>
                  <dd>{user.roles.join(', ')}</dd>
                </div>
                <div>
                  <dt>Số quyền hiệu lực</dt>
                  <dd className="admin-mono">{formatCount.format(user.permissions.length)}</dd>
                </div>
              </dl>

              {routing.isError && isSuperAdmin && (
                <div style={{ marginTop: 10 }}>
                  <DataError
                    title="Không tải được chi tiết định tuyến Gateway"
                    onRetry={() => void routing.refetch()}
                    retrying={routing.isFetching}
                  />
                </div>
              )}

              {routing.isSuccess && routing.data.routes.length > 0 && (
                <details className="admin-routing">
                  <summary>
                    <span>Chi tiết định tuyến Gateway</span>
                    <span className="admin-mono">{formatCount.format(routing.data.routes.length)} tuyến</span>
                  </summary>
                  <ul>
                    {routing.data.routes.map((route) => {
                      const [path, service] = route.split(' -> ');
                      return <li key={route}><code>{path}</code>{service && <span>{service}</span>}</li>;
                    })}
                  </ul>
                </details>
              )}
            </section>
          </Card>
        </div>
      </div>
    </AdminViewFrame>
  );
}
