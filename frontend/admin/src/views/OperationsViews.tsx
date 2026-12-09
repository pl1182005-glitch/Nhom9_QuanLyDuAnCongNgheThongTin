'use client';

import { useMemo, useState } from 'react';
import { CheckOutlined, CloseOutlined, DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  App,
  Button,
  Card,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
} from 'antd';
import {
  AdminActionFeedbackBanner,
  AdminEmptyState,
  AdminFilterBar,
  AdminPageHeader,
  AdminQueryError,
  AdminUpdatedBadge,
  AdminViewFrame,
  type AdminActiveFilterChip,
} from '../components/AdminPagePrimitives';
import { useAdminWorkspace } from '../components/AdminPortalProvider';
import {
  createShowroom,
  deleteVehicle,
  extractAdminError,
  getAdminAppointments,
  getAdminAppointmentSlots,
  getAdminCustomers,
  getAdminOrders,
  getAdminPayments,
  getAdminQuotations,
  getAdminShowrooms,
  getInventoryVehicles,
  getPublicShowrooms,
  refundPayment,
  stockInVehicle,
  updateAppointmentSlot,
  updateAppointmentStatus,
  updateOrderStatus,
  updateShowroom,
  updateVehicleStatus,
  type AdminAppointmentDto,
  type AdminOrderDto,
  type AdminShowroomDto,
} from '../services/adminApi';
import { useRecentlyUpdatedId } from '../theme/adminMotion';

const fmtVnd = (n: number) => `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;
const fmtDate = (iso: string) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));

const VIN_STATUS_META: Record<string, { color: string; label: string }> = {
  Available: { color: 'green', label: 'Sẵn sàng' },
  Reserved: { color: 'gold', label: 'Đang giữ chỗ' },
  Sold: { color: 'red', label: 'Đã bán' },
  InTransit: { color: 'blue', label: 'Đang vận chuyển' },
  Maintenance: { color: 'orange', label: 'Bảo dưỡng' },
};

const ORDER_STATUS_META: Record<string, { color: string; label: string }> = {
  PendingDeposit: { color: 'gold', label: 'Chờ đặt cọc' },
  DepositPaid: { color: 'cyan', label: 'Đã đặt cọc' },
  Processing: { color: 'blue', label: 'Đang xử lý' },
  Preparing: { color: 'geekblue', label: 'Chuẩn bị xe' },
  ReadyForDelivery: { color: 'purple', label: 'Sẵn sàng giao' },
  Delivered: { color: 'green', label: 'Đã bàn giao' },
  Cancelled: { color: 'red', label: 'Đã hủy' },
  Refunded: { color: 'magenta', label: 'Đã hoàn cọc' },
};

const APT_STATUS_META: Record<string, { color: string; label: string }> = {
  Pending: { color: 'gold', label: 'Chờ xác nhận' },
  Confirmed: { color: 'cyan', label: 'Đã xác nhận' },
  Completed: { color: 'green', label: 'Hoàn tất' },
  Cancelled: { color: 'red', label: 'Đã hủy' },
  NoShow: { color: 'default', label: 'Vắng mặt' },
};

// ============================================================================
// 5. VIN INVENTORY MANAGEMENT (BRANCH SCOPED)
// ============================================================================
export function InventoryView() {
  const { access, hasPermission } = useAdminWorkspace();
  const { message } = App.useApp();
  const qc = useQueryClient();
  const recent = useRecentlyUpdatedId();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [showroomFilter, setShowroomFilter] = useState<string | undefined>(undefined);
  const [stockDrawer, setStockDrawer] = useState(false);
  const [form] = Form.useForm();
  const canManage = hasPermission('inventory.manage');

  const showroomsQuery = useQuery({ queryKey: ['admin', 'public-showrooms'], queryFn: getPublicShowrooms });
  const query = useQuery({
    queryKey: ['admin', 'inventory-vehicles', statusFilter, showroomFilter],
    queryFn: () => getInventoryVehicles(access.accessToken, { status: statusFilter, showroomId: showroomFilter }),
  });

  const stockInMut = useMutation({
    mutationFn: (v: Record<string, unknown>) => stockInVehicle(access.accessToken, v),
    onSuccess: (created) => {
      message.success('Đã nhập kho xe VIN mới.');
      recent.markUpdated(created?.id ?? null, created?.vin ?? 'VIN mới', 'Đã nhập kho xe VIN mới');
      setStockDrawer(false);
      form.resetFields();
      void qc.invalidateQueries({ queryKey: ['admin', 'inventory-vehicles'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; vin: string; status: string }) =>
      updateVehicleStatus(access.accessToken, id, status),
    onSuccess: (_res, vars) => {
      const statusLabel = VIN_STATUS_META[vars.status]?.label ?? vars.status;
      message.success(`Đã cập nhật trạng thái xe VIN sang ${statusLabel}.`);
      recent.markUpdated(vars.id, vars.vin, `Đã chuyển trạng thái sang ${statusLabel}`);
      void qc.invalidateQueries({ queryKey: ['admin', 'inventory-vehicles'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const deleteMut = useMutation({
    mutationFn: ({ id }: { id: string; vin: string }) => deleteVehicle(access.accessToken, id),
    onSuccess: (_res, vars) => {
      message.success('Đã xóa mềm xe VIN khỏi kho.');
      recent.markUpdated(null, vars.vin, 'Đã xóa mềm khỏi kho xe', 'warning');
      void qc.invalidateQueries({ queryKey: ['admin', 'inventory-vehicles'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data ?? []).filter((v) => {
      if (!q) return true;
      return (
        v.vin.toLowerCase().includes(q) ||
        v.modelName.toLowerCase().includes(q) ||
        v.brandName.toLowerCase().includes(q) ||
        v.showroomCode.toLowerCase().includes(q)
      );
    });
  }, [query.data, search]);

  const activeFilters: AdminActiveFilterChip[] = useMemo(() => {
    const chips: AdminActiveFilterChip[] = [];
    if (search.trim()) {
      chips.push({ key: 'search', label: 'Từ khóa', value: search.trim(), onRemove: () => setSearch('') });
    }
    if (statusFilter) {
      chips.push({
        key: 'status',
        label: 'Trạng thái',
        value: VIN_STATUS_META[statusFilter]?.label ?? statusFilter,
        onRemove: () => setStatusFilter(undefined),
      });
    }
    if (showroomFilter) {
      const sr = (showroomsQuery.data ?? []).find((s) => s.id === showroomFilter);
      chips.push({
        key: 'showroom',
        label: 'Chi nhánh',
        value: sr ? sr.code : showroomFilter,
        onRemove: () => setShowroomFilter(undefined),
      });
    }
    return chips;
  }, [search, statusFilter, showroomFilter, showroomsQuery.data]);

  const hasFilters = activeFilters.length > 0;
  const resetFilters = () => {
    setSearch('');
    setStatusFilter(undefined);
    setShowroomFilter(undefined);
  };

  return (
    <AdminViewFrame>
      <AdminPageHeader
        title="Kho xe VIN"
        description="Theo dõi tồn kho theo số khung VIN, trạng thái giữ xe và phạm vi chi nhánh showroom."
        onRefresh={() => void query.refetch()}
        refreshing={query.isFetching}
        actions={
          canManage ? (
            <Button
              type="primary"
              icon={<PlusOutlined aria-hidden="true" />}
              onClick={() => {
                form.setFieldsValue({
                  modelYear: 2026,
                  sellingPrice: 8_500_000_000,
                  brandName: 'Porsche',
                  modelName: '911 Carrera',
                  modelSlug: 'porsche-911-carrera',
                  variantName: 'Carrera 4S',
                  exteriorColor: 'Đỏ Đua',
                });
                setStockDrawer(true);
              }}
            >
              Nhập kho VIN
            </Button>
          ) : undefined
        }
      />

      {query.isError && (
        <AdminQueryError
          title={extractAdminError(query.error, 'Không tải được dữ liệu tồn kho VIN.')}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      )}

      <AdminActionFeedbackBanner notice={recent.notice} onDismiss={recent.clearUpdated} />

      <Card className="admin-table-card">
        <AdminFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm số VIN, dòng xe hoặc mã chi nhánh…"
          activeFilters={activeFilters}
          hasActiveFilters={hasFilters}
          onResetFilters={resetFilters}
          resultSummary={`${filtered.length} / ${query.data?.length ?? 0} xe VIN`}
          filters={
            <>
              <Select
                allowClear
                aria-label="Lọc trạng thái kho"
                placeholder="Trạng thái kho"
                style={{ width: 175 }}
                value={statusFilter}
                onChange={setStatusFilter}
                options={Object.entries(VIN_STATUS_META).map(([k, v]) => ({ value: k, label: v.label }))}
              />
              <Select
                allowClear
                aria-label="Lọc chi nhánh showroom"
                placeholder="Chi nhánh"
                style={{ width: 175 }}
                value={showroomFilter}
                onChange={setShowroomFilter}
                options={(showroomsQuery.data ?? []).map((s) => ({ value: s.id, label: `${s.code} · ${s.city}` }))}
              />
            </>
          }
        />

        <div className="admin-desktop-table">
          <Table
            rowKey="id"
            size="middle"
            loading={query.isPending}
            dataSource={filtered}
            rowClassName={recent.rowClassName}
            scroll={{ x: 960 }}
            pagination={{ pageSize: 12, showSizeChanger: false }}
            locale={{
              emptyText: (
                <AdminEmptyState
                  description={hasFilters ? 'Không tìm thấy xe VIN khớp bộ lọc.' : 'Chưa có xe trong kho.'}
                  action={hasFilters ? <Button size="small" onClick={resetFilters}>Đặt lại bộ lọc</Button> : undefined}
                />
              ),
            }}
            columns={[
              {
                title: 'Số VIN',
                dataIndex: 'vin',
                width: 196,
                className: 'admin-mono',
                render: (v, r) => (
                  <div className="admin-code-cell">
                    <strong>{v}</strong>
                    <AdminUpdatedBadge active={recent.isUpdated(r.id)} />
                  </div>
                ),
              },
              {
                title: 'Chi nhánh',
                key: 'sr',
                width: 162,
                render: (_, r) => (
                  <div>
                    <strong className="admin-mono-nowrap">{r.showroomCode}</strong>
                    <div className="admin-cell-sub">{r.showroomName}</div>
                  </div>
                ),
              },
              {
                title: 'Mẫu xe / Màu sơn',
                key: 'm',
                render: (_, r) => (
                  <div>
                    <strong>{r.brandName} {r.modelName}</strong> · {r.variantName}
                    <div className="admin-cell-sub">{r.exteriorColor}</div>
                  </div>
                ),
              },
              {
                title: 'Giá bán',
                dataIndex: 'sellingPrice',
                width: 178,
                className: 'admin-mono-nowrap',
                align: 'right',
                render: fmtVnd,
              },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                width: 150,
                render: (s: string, r) => {
                  const meta = VIN_STATUS_META[s] ?? { color: 'default', label: s };
                  return canManage && s !== 'Reserved' && s !== 'Sold' ? (
                    <Select
                      size="small"
                      aria-label={`Trạng thái xe ${r.vin}`}
                      value={s}
                      style={{ width: 134 }}
                      onChange={(next) => statusMut.mutate({ id: r.id, vin: r.vin, status: next })}
                      options={['Available', 'InTransit', 'Maintenance'].map((v) => ({
                        value: v,
                        label: VIN_STATUS_META[v]?.label ?? v,
                      }))}
                    />
                  ) : (
                    <Tag color={meta.color} style={{ margin: 0 }}>{meta.label}</Tag>
                  );
                },
              },
              {
                title: 'Thao tác',
                width: 84,
                render: (_, r) =>
                  canManage && r.status !== 'Reserved' && r.status !== 'Sold' ? (
                    <Popconfirm
                      title={`Xóa xe VIN ${r.vin}?`}
                      okText="Xóa"
                      cancelText="Hủy"
                      onConfirm={() => deleteMut.mutate({ id: r.id, vin: r.vin })}
                    >
                      <Button size="small" danger icon={<DeleteOutlined aria-hidden="true" />}>Xóa</Button>
                    </Popconfirm>
                  ) : null,
              },
            ]}
          />
        </div>

        {/* Mobile Action Cards (<768px): keeps VIN, status, and actions immediately readable without horizontal scroll */}
        <div className="admin-mobile-cards">
          {filtered.length === 0 ? (
            <AdminEmptyState
              description={hasFilters ? 'Không tìm thấy xe VIN khớp bộ lọc.' : 'Chưa có xe trong kho.'}
              action={hasFilters ? <Button size="small" onClick={resetFilters}>Đặt lại bộ lọc</Button> : undefined}
            />
          ) : (
            filtered.slice(0, 20).map((r) => {
              const meta = VIN_STATUS_META[r.status] ?? { color: 'default', label: r.status };
              return (
                <div key={r.id} className={recent.cardClassName(r.id)}>
                  <div className="admin-mobile-card-head">
                    <div>
                      <div className="admin-code-cell">
                        <strong className="admin-mono" style={{ fontSize: 13 }}>{r.vin}</strong>
                        <AdminUpdatedBadge active={recent.isUpdated(r.id)} />
                      </div>
                      <div className="admin-cell-sub">{r.brandName} {r.modelName} · {r.variantName}</div>
                    </div>
                    <Tag color={meta.color} style={{ margin: 0 }}>{meta.label}</Tag>
                  </div>
                  <dl className="admin-mobile-card-grid">
                    <div>
                      <dt>Chi nhánh</dt>
                      <dd className="admin-mono">{r.showroomCode}</dd>
                    </div>
                    <div>
                      <dt>Giá bán</dt>
                      <dd className="admin-mono-nowrap">{fmtVnd(r.sellingPrice)}</dd>
                    </div>
                    <div>
                      <dt>Màu ngoại thất</dt>
                      <dd>{r.exteriorColor}</dd>
                    </div>
                    <div>
                      <dt>Showroom</dt>
                      <dd>{r.showroomName}</dd>
                    </div>
                  </dl>
                  {canManage && r.status !== 'Reserved' && r.status !== 'Sold' && (
                    <div className="admin-mobile-card-actions">
                      <Select
                        size="large"
                        aria-label={`Đổi trạng thái VIN ${r.vin}`}
                        value={r.status}
                        style={{ flex: 1, minWidth: 140 }}
                        onChange={(next) => statusMut.mutate({ id: r.id, vin: r.vin, status: next })}
                        options={['Available', 'InTransit', 'Maintenance'].map((v) => ({
                          value: v,
                          label: VIN_STATUS_META[v]?.label ?? v,
                        }))}
                      />
                      <Popconfirm
                        title={`Xóa xe VIN ${r.vin}?`}
                        okText="Xóa"
                        cancelText="Hủy"
                        onConfirm={() => deleteMut.mutate({ id: r.id, vin: r.vin })}
                      >
                        <Button size="large" danger icon={<DeleteOutlined aria-hidden="true" />}>Xóa</Button>
                      </Popconfirm>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </Card>

      <Drawer title="Nhập kho xe VIN mới" size={460} open={stockDrawer} onClose={() => setStockDrawer(false)}>
        <Form className="admin-drawer-form" form={form} layout="vertical" onFinish={(v) => stockInMut.mutate(v)}>
          <Form.Item name="vin" label="Số VIN (11–17 ký tự, không có I/O/Q)" rules={[{ required: true }]}><Input maxLength={17} placeholder="WP0AB2A99RS220999" /></Form.Item>
          <Form.Item name="showroomId" label="Chi nhánh tiếp nhận" rules={[{ required: true }]}>
            <Select options={(showroomsQuery.data ?? []).map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))} />
          </Form.Item>
          <Form.Item name="brandName" label="Thương hiệu" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="modelName" label="Tên mẫu xe" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="modelSlug" label="Slug mẫu xe (khớp Catalog)" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="variantName" label="Phiên bản" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="exteriorColor" label="Màu ngoại thất" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="modelYear" label="Đời xe"><InputNumber min={2000} max={2100} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="sellingPrice" label="Giá bán (VNĐ)" rules={[{ required: true }]}><InputNumber min={0} step={50_000_000} style={{ width: '100%' }} /></Form.Item>
          <Button type="primary" htmlType="submit" loading={stockInMut.isPending} block>Xác nhận nhập kho</Button>
        </Form>
      </Drawer>
    </AdminViewFrame>
  );
}

// ============================================================================
// 6. ORDERS, QUOTATIONS & PAYMENTS WORKFLOW
// ============================================================================
export function OrdersView() {
  const { access, hasPermission } = useAdminWorkspace();
  const { message } = App.useApp();
  const qc = useQueryClient();
  const orderRecent = useRecentlyUpdatedId();
  const paymentRecent = useRecentlyUpdatedId();
  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [transitionOrder, setTransitionOrder] = useState<AdminOrderDto | null>(null);
  const [transForm] = Form.useForm();

  const canOrders = hasPermission('order.view');
  const canPayments = hasPermission('payment.view');
  const canRefund = hasPermission('payment.refund');

  const ordersQ = useQuery({
    queryKey: ['admin', 'orders', statusFilter],
    queryFn: () => getAdminOrders(access.accessToken, { status: statusFilter, page: 1, pageSize: 50 }),
    enabled: canOrders,
  });
  const quotesQ = useQuery({
    queryKey: ['admin', 'quotations'],
    queryFn: () => getAdminQuotations(access.accessToken, { page: 1, pageSize: 50 }),
    enabled: canOrders,
  });
  const paymentsQ = useQuery({
    queryKey: ['admin', 'payments'],
    queryFn: () => getAdminPayments(access.accessToken, { page: 1, pageSize: 50 }),
    enabled: canPayments,
  });

  const statusMut = useMutation({
    mutationFn: (v: { id: string; orderCode: string; status: string; reason?: string }) =>
      updateOrderStatus(access.accessToken, v.id, v.status, v.reason),
    onSuccess: (updated, vars) => {
      const nextLabel = ORDER_STATUS_META[vars.status]?.label ?? vars.status;
      message.success(`Đã cập nhật ${vars.orderCode} sang ${nextLabel}.`);
      orderRecent.markUpdated(updated?.id ?? vars.id, vars.orderCode, `Đã chuyển trạng thái sang ${nextLabel}`);
      setTransitionOrder(null);
      transForm.resetFields();
      void qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const refundMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; paymentCode: string; reason: string }) =>
      refundPayment(access.accessToken, id, reason),
    onSuccess: (_res, vars) => {
      message.success('Đã xử lý hoàn cọc thành công.');
      paymentRecent.markUpdated(vars.id, vars.paymentCode, 'Đã xác nhận hoàn cọc', 'warning');
      void qc.invalidateQueries({ queryKey: ['admin', 'payments'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return (ordersQ.data?.items ?? []).filter((o) => {
      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q) ||
        (o.vin ?? '').toLowerCase().includes(q) ||
        o.modelName.toLowerCase().includes(q)
      );
    });
  }, [ordersQ.data?.items, orderSearch]);

  const orderActiveFilters: AdminActiveFilterChip[] = useMemo(() => {
    const chips: AdminActiveFilterChip[] = [];
    if (orderSearch.trim()) {
      chips.push({ key: 'search', label: 'Từ khóa', value: orderSearch.trim(), onRemove: () => setOrderSearch('') });
    }
    if (statusFilter) {
      chips.push({
        key: 'status',
        label: 'Trạng thái',
        value: ORDER_STATUS_META[statusFilter]?.label ?? statusFilter,
        onRemove: () => setStatusFilter(undefined),
      });
    }
    return chips;
  }, [orderSearch, statusFilter]);

  const anyError = ordersQ.isError || quotesQ.isError || paymentsQ.isError;
  const refreshing = ordersQ.isFetching || quotesQ.isFetching || paymentsQ.isFetching;
  const resetOrderFilters = () => {
    setOrderSearch('');
    setStatusFilter(undefined);
  };

  return (
    <AdminViewFrame>
      <AdminPageHeader
        title="Báo giá, đơn hàng & thanh toán"
        description="Xử lý đơn đặt cọc giữ VIN, chuyển trạng thái chuẩn State Machine và đối soát hoàn tiền."
        refreshing={refreshing}
        onRefresh={() => {
          if (canOrders) {
            void ordersQ.refetch();
            void quotesQ.refetch();
          }
          if (canPayments) void paymentsQ.refetch();
        }}
      />

      {anyError && (
        <AdminQueryError
          title="Một phần dữ liệu đơn hàng / thanh toán chưa thể tải."
          onRetry={() => {
            if (canOrders) {
              void ordersQ.refetch();
              void quotesQ.refetch();
            }
            if (canPayments) void paymentsQ.refetch();
          }}
          retrying={refreshing}
        />
      )}

      <Card className="admin-table-card">
        <Tabs
          items={[
            ...(canOrders
              ? [
                  {
                    key: 'orders',
                    label: `Đơn đặt xe (${ordersQ.data?.totalCount ?? 0})`,
                    children: (
                      <>
                        <AdminActionFeedbackBanner notice={orderRecent.notice} onDismiss={orderRecent.clearUpdated} />
                        <AdminFilterBar
                          searchValue={orderSearch}
                          onSearchChange={setOrderSearch}
                          searchPlaceholder="Tìm mã đơn, khách hàng, email hoặc số VIN…"
                          activeFilters={orderActiveFilters}
                          hasActiveFilters={orderActiveFilters.length > 0}
                          onResetFilters={resetOrderFilters}
                          resultSummary={`${filteredOrders.length} đơn hiển thị`}
                          filters={
                            <Select
                              allowClear
                              aria-label="Lọc trạng thái đơn hàng"
                              placeholder="Trạng thái đơn"
                              style={{ width: 195 }}
                              value={statusFilter}
                              onChange={setStatusFilter}
                              options={Object.entries(ORDER_STATUS_META).map(([k, v]) => ({
                                value: k,
                                label: `${v.label} (${k})`,
                              }))}
                            />
                          }
                        />
                        <div className="admin-desktop-table">
                          <Table
                            rowKey="id"
                            size="middle"
                            loading={ordersQ.isPending}
                            dataSource={filteredOrders}
                            rowClassName={orderRecent.rowClassName}
                            scroll={{ x: 960 }}
                            pagination={{ pageSize: 10, showSizeChanger: false }}
                            locale={{
                              emptyText: (
                                <AdminEmptyState
                                  description="Chưa có đơn hàng nào khớp bộ lọc hiện tại."
                                  action={orderActiveFilters.length > 0 ? <Button size="small" onClick={resetOrderFilters}>Đặt lại bộ lọc</Button> : undefined}
                                />
                              ),
                            }}
                            columns={[
                              {
                                title: 'Mã đơn',
                                dataIndex: 'orderCode',
                                width: 185,
                                className: 'admin-mono',
                                render: (v, r) => (
                                  <div className="admin-code-cell">
                                    <strong>{v}</strong>
                                    <AdminUpdatedBadge active={orderRecent.isUpdated(r.id)} />
                                  </div>
                                ),
                              },
                              {
                                title: 'Khách hàng',
                                key: 'c',
                                ellipsis: true,
                                render: (_, r) => (
                                  <div>
                                    <strong>{r.customerName}</strong>
                                    <div className="admin-cell-sub">{r.customerEmail}</div>
                                  </div>
                                ),
                              },
                              {
                                title: 'Xe / VIN',
                                key: 'car',
                                ellipsis: true,
                                render: (_, r) => (
                                  <div>
                                    <span>{r.brandName} {r.modelName}</span>
                                    <div className="admin-cell-sub admin-mono">{r.vin ? r.vin : r.fulfillmentType}</div>
                                  </div>
                                ),
                              },
                              { title: 'Chi nhánh', dataIndex: 'showroomCode', width: 96, className: 'admin-mono-nowrap' },
                              {
                                title: 'Tổng / Cọc',
                                key: 'val',
                                width: 176,
                                className: 'admin-mono-nowrap',
                                align: 'right',
                                render: (_, r) => (
                                  <div>
                                    <strong>{fmtVnd(r.grandTotal)}</strong>
                                    <div className="admin-cell-sub admin-mono-nowrap">Cọc: {fmtVnd(r.depositAmount)}</div>
                                  </div>
                                ),
                              },
                              {
                                title: 'Trạng thái',
                                dataIndex: 'status',
                                width: 132,
                                render: (s: string) => {
                                  const m = ORDER_STATUS_META[s] ?? { color: 'default', label: s };
                                  return <Tag color={m.color} style={{ margin: 0 }}>{m.label}</Tag>;
                                },
                              },
                              {
                                title: 'Xử lý',
                                width: 94,
                                render: (_, r) =>
                                  r.allowedNextStatuses.length > 0 ? (
                                    <Button
                                      size="small"
                                      type="primary"
                                      onClick={() => {
                                        setTransitionOrder(r);
                                        transForm.setFieldsValue({ status: r.allowedNextStatuses[0], reason: '' });
                                      }}
                                    >
                                      Cập nhật
                                    </Button>
                                  ) : (
                                    <span style={{ color: 'var(--admin-subtle)', fontSize: 11 }}>Kết thúc</span>
                                  ),
                              },
                            ]}
                          />
                        </div>

                        {/* Mobile Order Action Cards (<768px): Status & Update button always visible */}
                        <div className="admin-mobile-cards">
                          {filteredOrders.length === 0 ? (
                            <AdminEmptyState
                              description="Chưa có đơn hàng nào khớp bộ lọc hiện tại."
                              action={orderActiveFilters.length > 0 ? <Button size="small" onClick={resetOrderFilters}>Đặt lại bộ lọc</Button> : undefined}
                            />
                          ) : (
                            filteredOrders.slice(0, 15).map((r) => {
                              const m = ORDER_STATUS_META[r.status] ?? { color: 'default', label: r.status };
                              return (
                                <div key={r.id} className={orderRecent.cardClassName(r.id)}>
                                  <div className="admin-mobile-card-head">
                                    <div>
                                      <div className="admin-code-cell">
                                        <strong className="admin-mono" style={{ fontSize: 12.5 }}>{r.orderCode}</strong>
                                        <AdminUpdatedBadge active={orderRecent.isUpdated(r.id)} />
                                      </div>
                                      <div className="admin-cell-sub">{r.customerName} · {r.showroomCode}</div>
                                    </div>
                                    <Tag color={m.color} style={{ margin: 0 }}>{m.label}</Tag>
                                  </div>
                                  <dl className="admin-mobile-card-grid">
                                    <div>
                                      <dt>Mẫu xe / VIN</dt>
                                      <dd>{r.brandName} {r.modelName}</dd>
                                    </div>
                                    <div>
                                      <dt>Tổng giá trị</dt>
                                      <dd className="admin-mono-nowrap">{fmtVnd(r.grandTotal)}</dd>
                                    </div>
                                    <div>
                                      <dt>Số VIN / Hình thức</dt>
                                      <dd className="admin-mono">{r.vin ? r.vin : r.fulfillmentType}</dd>
                                    </div>
                                    <div>
                                      <dt>Tiền cọc</dt>
                                      <dd className="admin-mono-nowrap">{fmtVnd(r.depositAmount)}</dd>
                                    </div>
                                  </dl>
                                  <div className="admin-mobile-card-actions">
                                    {r.allowedNextStatuses.length > 0 ? (
                                      <Button
                                        type="primary"
                                        block
                                        onClick={() => {
                                          setTransitionOrder(r);
                                          transForm.setFieldsValue({ status: r.allowedNextStatuses[0], reason: '' });
                                        }}
                                      >
                                        Cập nhật trạng thái đơn
                                      </Button>
                                    ) : (
                                      <span style={{ color: 'var(--admin-subtle)', fontSize: 12 }}>Đơn đã kết thúc vòng đời</span>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </>
                    ),
                  },
                  {
                    key: 'quotations',
                    label: `Báo giá (${quotesQ.data?.totalCount ?? 0})`,
                    children: (
                      <Table
                        rowKey="id"
                        size="middle"
                        loading={quotesQ.isPending}
                        dataSource={quotesQ.data?.items ?? []}
                        scroll={{ x: 'max-content' }}
                        pagination={{ pageSize: 10, showSizeChanger: false }}
                        locale={{ emptyText: <AdminEmptyState description="Chưa có báo giá nào được tạo." /> }}
                        columns={[
                          { title: 'Mã báo giá', dataIndex: 'quotationCode', className: 'admin-mono-nowrap', render: (v) => <strong>{v}</strong> },
                          { title: 'Khách hàng', dataIndex: 'customerName' },
                          { title: 'Dòng xe', key: 'car', render: (_, r) => `${r.brandName} ${r.modelName} ${r.variantName}` },
                          { title: 'Showroom', dataIndex: 'showroomName' },
                          { title: 'Tổng giá', dataIndex: 'grandTotal', className: 'admin-mono-nowrap', align: 'right', render: fmtVnd },
                          { title: 'Hiệu lực đến', dataIndex: 'expiresAtUtc', className: 'admin-mono-nowrap', render: fmtDate },
                        ]}
                      />
                    ),
                  },
                ]
              : []),
            ...(canPayments
              ? [
                  {
                    key: 'payments',
                    label: `Giao dịch thanh toán (${paymentsQ.data?.totalCount ?? 0})`,
                    children: (
                      <>
                        <AdminActionFeedbackBanner notice={paymentRecent.notice} onDismiss={paymentRecent.clearUpdated} />
                        <Table
                          rowKey="id"
                          size="middle"
                          loading={paymentsQ.isPending}
                          dataSource={paymentsQ.data?.items ?? []}
                          rowClassName={paymentRecent.rowClassName}
                          scroll={{ x: 'max-content' }}
                          pagination={{ pageSize: 10, showSizeChanger: false }}
                          locale={{ emptyText: <AdminEmptyState description="Chưa có giao dịch thanh toán nào." /> }}
                          columns={[
                            {
                              title: 'Mã GD',
                              dataIndex: 'paymentCode',
                              className: 'admin-mono-nowrap',
                              render: (v, r) => (
                                <div className="admin-code-cell">
                                  <strong>{v}</strong>
                                  <AdminUpdatedBadge active={paymentRecent.isUpdated(r.id)} />
                                </div>
                              ),
                            },
                            { title: 'Mã đơn', dataIndex: 'orderCode', className: 'admin-mono-nowrap' },
                            { title: 'Số tiền', dataIndex: 'amount', className: 'admin-mono-nowrap', align: 'right', render: fmtVnd },
                            { title: 'Phương thức', dataIndex: 'paymentMethod' },
                            { title: 'Trạng thái', dataIndex: 'status', render: (s: string) => <Tag color={s === 'Succeeded' ? 'green' : s === 'Refunded' ? 'magenta' : 'red'}>{s}</Tag> },
                            { title: 'Thời điểm', dataIndex: 'createdAtUtc', className: 'admin-mono-nowrap', render: fmtDate },
                            {
                              title: 'Hoàn cọc',
                              width: 110,
                              render: (_, r) =>
                                canRefund && r.status === 'Succeeded' ? (
                                  <Popconfirm
                                    title={`Xác nhận hoàn cọc ${r.paymentCode}?`}
                                    description="Thao tác này sẽ đánh dấu hoàn tiền giao dịch đặt cọc."
                                    okText="Hoàn tiền"
                                    cancelText="Hủy"
                                    onConfirm={() =>
                                      refundMut.mutate({
                                        id: r.id,
                                        paymentCode: r.paymentCode,
                                        reason: 'Hoàn cọc phê duyệt từ Admin Portal',
                                      })
                                    }
                                  >
                                    <Button size="small" danger>Hoàn tiền</Button>
                                  </Popconfirm>
                                ) : null,
                            },
                          ]}
                        />
                      </>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Card>

      <Modal
        title={transitionOrder ? `Chuyển trạng thái ${transitionOrder.orderCode}` : 'Cập nhật trạng thái'}
        open={Boolean(transitionOrder)}
        onCancel={() => setTransitionOrder(null)}
        onOk={() => transForm.submit()}
        okText="Xác nhận chuyển"
        cancelText="Hủy"
        confirmLoading={statusMut.isPending}
      >
        {transitionOrder && (
          <div className="admin-modal-summary">
            <div>
              <strong>{transitionOrder.customerName}</strong>
              <div className="admin-cell-sub">{transitionOrder.brandName} {transitionOrder.modelName}</div>
            </div>
            <Tag color={(ORDER_STATUS_META[transitionOrder.status] ?? { color: 'default' }).color} style={{ margin: 0 }}>
              Hiện tại: {(ORDER_STATUS_META[transitionOrder.status] ?? { label: transitionOrder.status }).label}
            </Tag>
          </div>
        )}
        <Form
          className="admin-drawer-form"
          form={transForm}
          layout="vertical"
          onFinish={(v) => {
            if (!transitionOrder) return;
            statusMut.mutate({
              id: transitionOrder.id,
              orderCode: transitionOrder.orderCode,
              status: v.status,
              reason: v.reason,
            });
          }}
        >
          <Form.Item name="status" label="Trạng thái kế tiếp" rules={[{ required: true }]}>
            <Select
              options={(transitionOrder?.allowedNextStatuses ?? []).map((s) => ({
                value: s,
                label: ORDER_STATUS_META[s] ? `${ORDER_STATUS_META[s].label} (${s})` : s,
              }))}
            />
          </Form.Item>
          <Form.Item name="reason" label="Ghi chú / Lý do">
            <Input.TextArea rows={2} placeholder="Ghi nhận lịch sử chuyển trạng thái đơn hàng" />
          </Form.Item>
        </Form>
      </Modal>
    </AdminViewFrame>
  );
}

// ============================================================================
// 7. TEST DRIVE & CONSULTATION APPOINTMENTS
// ============================================================================
export function AppointmentsView() {
  const { access } = useAdminWorkspace();
  const { message } = App.useApp();
  const qc = useQueryClient();
  const aptRecent = useRecentlyUpdatedId();
  const slotRecent = useRecentlyUpdatedId();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [activeApt, setActiveApt] = useState<AdminAppointmentDto | null>(null);
  const [form] = Form.useForm();

  const aptsQ = useQuery({
    queryKey: ['admin', 'appointments', statusFilter],
    queryFn: () => getAdminAppointments(access.accessToken, { status: statusFilter, page: 1, pageSize: 50 }),
  });
  const slotsQ = useQuery({
    queryKey: ['admin', 'appointment-slots'],
    queryFn: () => getAdminAppointmentSlots(access.accessToken),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, body }: { id: string; code: string; body: Record<string, unknown> }) =>
      updateAppointmentStatus(access.accessToken, id, body),
    onSuccess: (updated, vars) => {
      const nextStatus = String(vars.body.status ?? '');
      const statusLabel = APT_STATUS_META[nextStatus]?.label ?? nextStatus;
      message.success('Đã cập nhật trạng thái lịch hẹn & gửi thông báo khách hàng.');
      aptRecent.markUpdated(
        updated?.id ?? vars.id,
        vars.code,
        `Đã chuyển sang ${statusLabel}`,
        nextStatus === 'Cancelled' ? 'warning' : 'success',
      );
      setActiveApt(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'appointments'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const slotMut = useMutation({
    mutationFn: ({ id, body }: { id: string; label: string; body: Record<string, unknown> }) =>
      updateAppointmentSlot(access.accessToken, id, body),
    onSuccess: (updated, vars) => {
      message.success('Đã cập nhật khung giờ showroom.');
      slotRecent.markUpdated(updated?.id ?? vars.id, vars.label, 'Đã lưu cấu hình khung giờ');
      void qc.invalidateQueries({ queryKey: ['admin', 'appointment-slots'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const filteredApts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (aptsQ.data?.items ?? []).filter((a) => {
      if (!q) return true;
      return (
        a.appointmentCode.toLowerCase().includes(q) ||
        a.customerName.toLowerCase().includes(q) ||
        a.customerPhone.toLowerCase().includes(q) ||
        a.showroomCode.toLowerCase().includes(q)
      );
    });
  }, [aptsQ.data?.items, search]);

  const aptActiveFilters: AdminActiveFilterChip[] = useMemo(() => {
    const chips: AdminActiveFilterChip[] = [];
    if (search.trim()) {
      chips.push({ key: 'search', label: 'Từ khóa', value: search.trim(), onRemove: () => setSearch('') });
    }
    if (statusFilter) {
      chips.push({
        key: 'status',
        label: 'Trạng thái',
        value: APT_STATUS_META[statusFilter]?.label ?? statusFilter,
        onRemove: () => setStatusFilter(undefined),
      });
    }
    return chips;
  }, [search, statusFilter]);

  const resetAptFilters = () => {
    setSearch('');
    setStatusFilter(undefined);
  };

  return (
    <AdminViewFrame>
      <AdminPageHeader
        title="Lịch lái thử & tư vấn"
        description="Xác nhận lịch hẹn VIP theo chi nhánh, phân công chuyên viên và điều chỉnh sức chứa khung giờ."
        refreshing={aptsQ.isFetching || slotsQ.isFetching}
        onRefresh={() => {
          void aptsQ.refetch();
          void slotsQ.refetch();
        }}
      />

      {(aptsQ.isError || slotsQ.isError) && (
        <AdminQueryError
          title="Không tải được dữ liệu lịch lái thử."
          onRetry={() => {
            void aptsQ.refetch();
            void slotsQ.refetch();
          }}
          retrying={aptsQ.isFetching || slotsQ.isFetching}
        />
      )}

      <Card className="admin-table-card">
        <Tabs
          items={[
            {
              key: 'bookings',
              label: `Danh sách lịch hẹn (${aptsQ.data?.totalCount ?? 0})`,
              children: (
                <>
                  <AdminActionFeedbackBanner notice={aptRecent.notice} onDismiss={aptRecent.clearUpdated} />
                  <AdminFilterBar
                    searchValue={search}
                    onSearchChange={setSearch}
                    searchPlaceholder="Tìm mã lịch, khách hàng, SĐT hoặc chi nhánh…"
                    activeFilters={aptActiveFilters}
                    hasActiveFilters={aptActiveFilters.length > 0}
                    onResetFilters={resetAptFilters}
                    resultSummary={`${filteredApts.length} lịch hẹn`}
                    filters={
                      <Select
                        allowClear
                        aria-label="Lọc trạng thái lịch hẹn"
                        placeholder="Trạng thái lịch"
                        style={{ width: 185 }}
                        value={statusFilter}
                        onChange={setStatusFilter}
                        options={Object.entries(APT_STATUS_META).map(([k, v]) => ({
                          value: k,
                          label: v.label,
                        }))}
                      />
                    }
                  />
                  <div className="admin-desktop-table">
                    <Table
                      rowKey="id"
                      size="middle"
                      loading={aptsQ.isPending}
                      dataSource={filteredApts}
                      rowClassName={aptRecent.rowClassName}
                      scroll={{ x: 940 }}
                      pagination={{ pageSize: 10, showSizeChanger: false }}
                      locale={{
                        emptyText: (
                          <AdminEmptyState
                            description="Chưa có lịch hẹn nào khớp bộ lọc hiện tại."
                            action={aptActiveFilters.length > 0 ? <Button size="small" onClick={resetAptFilters}>Đặt lại bộ lọc</Button> : undefined}
                          />
                        ),
                      }}
                      columns={[
                        {
                          title: 'Mã lịch',
                          dataIndex: 'appointmentCode',
                          width: 172,
                          className: 'admin-mono',
                          render: (v, r) => (
                            <div className="admin-code-cell">
                              <strong>{v}</strong>
                              <AdminUpdatedBadge active={aptRecent.isUpdated(r.id)} />
                            </div>
                          ),
                        },
                        {
                          title: 'Khách hàng',
                          key: 'c',
                          ellipsis: true,
                          render: (_, r) => (
                            <div>
                              <strong>{r.customerName}</strong>
                              <div className="admin-cell-sub">{r.customerPhone} · {r.customerEmail}</div>
                            </div>
                          ),
                        },
                        {
                          title: 'Ngày / Khung giờ',
                          key: 't',
                          width: 146,
                          className: 'admin-mono-nowrap',
                          render: (_, r) => (
                            <div>
                              <strong>{r.scheduledDate}</strong>
                              <div className="admin-cell-sub admin-mono-nowrap">{r.timeSlot}</div>
                            </div>
                          ),
                        },
                        {
                          title: 'Showroom / Xe',
                          key: 's',
                          width: 175,
                          ellipsis: true,
                          render: (_, r) => (
                            <div>
                              <strong className="admin-mono">{r.showroomCode}</strong>
                              <div className="admin-cell-sub">{r.modelName || r.appointmentType}</div>
                            </div>
                          ),
                        },
                        {
                          title: 'Trạng thái',
                          dataIndex: 'status',
                          width: 126,
                          render: (s: string) => {
                            const m = APT_STATUS_META[s] ?? { color: 'default', label: s };
                            return <Tag color={m.color} style={{ margin: 0 }}>{m.label}</Tag>;
                          },
                        },
                        {
                          title: 'Thao tác',
                          width: 188,
                          render: (_, r) => (
                            <Space size="small">
                              {r.status === 'Pending' && (
                                <Popconfirm
                                  title={`Xác nhận lịch hẹn ${r.appointmentCode}?`}
                                  okText="Xác nhận"
                                  cancelText="Hủy"
                                  onConfirm={() => statusMut.mutate({ id: r.id, code: r.appointmentCode, body: { status: 'Confirmed' } })}
                                >
                                  <Button size="small" type="primary" icon={<CheckOutlined aria-hidden="true" />}>
                                    Xác nhận
                                  </Button>
                                </Popconfirm>
                              )}
                              {r.status === 'Confirmed' && (
                                <Popconfirm
                                  title={`Đánh dấu hoàn tất ${r.appointmentCode}?`}
                                  okText="Hoàn tất"
                                  cancelText="Hủy"
                                  onConfirm={() => statusMut.mutate({ id: r.id, code: r.appointmentCode, body: { status: 'Completed' } })}
                                >
                                  <Button size="small">Hoàn tất</Button>
                                </Popconfirm>
                              )}
                              {(r.status === 'Pending' || r.status === 'Confirmed') && (
                                <Button
                                  size="small"
                                  danger
                                  icon={<CloseOutlined aria-hidden="true" />}
                                  onClick={() => {
                                    setActiveApt(r);
                                    form.setFieldsValue({ status: 'Cancelled', cancelReason: '' });
                                  }}
                                >
                                  Hủy
                                </Button>
                              )}
                            </Space>
                          ),
                        },
                      ]}
                    />
                  </div>

                  {/* Mobile Appointment Action Cards (<768px) */}
                  <div className="admin-mobile-cards">
                    {filteredApts.length === 0 ? (
                      <AdminEmptyState
                        description="Chưa có lịch hẹn nào khớp bộ lọc hiện tại."
                        action={aptActiveFilters.length > 0 ? <Button size="small" onClick={resetAptFilters}>Đặt lại bộ lọc</Button> : undefined}
                      />
                    ) : (
                      filteredApts.slice(0, 15).map((r) => {
                        const m = APT_STATUS_META[r.status] ?? { color: 'default', label: r.status };
                        return (
                          <div key={r.id} className={aptRecent.cardClassName(r.id)}>
                            <div className="admin-mobile-card-head">
                              <div>
                                <div className="admin-code-cell">
                                  <strong className="admin-mono" style={{ fontSize: 12.5 }}>{r.appointmentCode}</strong>
                                  <AdminUpdatedBadge active={aptRecent.isUpdated(r.id)} />
                                </div>
                                <div className="admin-cell-sub">{r.customerName} · {r.customerPhone}</div>
                              </div>
                              <Tag color={m.color} style={{ margin: 0 }}>{m.label}</Tag>
                            </div>
                            <dl className="admin-mobile-card-grid">
                              <div>
                                <dt>Ngày / Giờ</dt>
                                <dd className="admin-mono-nowrap">{r.scheduledDate} · {r.timeSlot}</dd>
                              </div>
                              <div>
                                <dt>Showroom / Xe</dt>
                                <dd>{r.showroomCode} · {r.modelName || r.appointmentType}</dd>
                              </div>
                            </dl>
                            {(r.status === 'Pending' || r.status === 'Confirmed') && (
                              <div className="admin-mobile-card-actions">
                                {r.status === 'Pending' && (
                                  <Popconfirm
                                    title={`Xác nhận lịch hẹn ${r.appointmentCode}?`}
                                    okText="Xác nhận"
                                    cancelText="Hủy"
                                    onConfirm={() => statusMut.mutate({ id: r.id, code: r.appointmentCode, body: { status: 'Confirmed' } })}
                                  >
                                    <Button type="primary" icon={<CheckOutlined aria-hidden="true" />} style={{ flex: 1 }}>
                                      Xác nhận
                                    </Button>
                                  </Popconfirm>
                                )}
                                {r.status === 'Confirmed' && (
                                  <Popconfirm
                                    title={`Đánh dấu hoàn tất ${r.appointmentCode}?`}
                                    okText="Hoàn tất"
                                    cancelText="Hủy"
                                    onConfirm={() => statusMut.mutate({ id: r.id, code: r.appointmentCode, body: { status: 'Completed' } })}
                                  >
                                    <Button type="primary" style={{ flex: 1 }}>Hoàn tất</Button>
                                  </Popconfirm>
                                )}
                                <Button
                                  danger
                                  icon={<CloseOutlined aria-hidden="true" />}
                                  onClick={() => {
                                    setActiveApt(r);
                                    form.setFieldsValue({ status: 'Cancelled', cancelReason: '' });
                                  }}
                                >
                                  Hủy
                                </Button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              ),
            },
            {
              key: 'slots',
              label: `Khung giờ Showroom (${slotsQ.data?.length ?? 0})`,
              children: (
                <>
                  <AdminActionFeedbackBanner notice={slotRecent.notice} onDismiss={slotRecent.clearUpdated} />
                  <Table
                    rowKey="id"
                    size="middle"
                    loading={slotsQ.isPending}
                    dataSource={slotsQ.data ?? []}
                    rowClassName={slotRecent.rowClassName}
                    scroll={{ x: 'max-content' }}
                    pagination={false}
                    locale={{ emptyText: <AdminEmptyState description="Chưa cấu hình khung giờ showroom." /> }}
                    columns={[
                      {
                        title: 'Showroom',
                        key: 'sr',
                        render: (_, r) => (
                          <div className="admin-code-cell">
                            <span>{r.showroomCode} · {r.showroomName}</span>
                            <AdminUpdatedBadge active={slotRecent.isUpdated(r.id)} />
                          </div>
                        ),
                      },
                      { title: 'Khung giờ', dataIndex: 'timeSlot', className: 'admin-mono-nowrap' },
                      {
                        title: 'Sức chứa tối đa',
                        dataIndex: 'maxCapacity',
                        render: (cap: number, r) => (
                          <InputNumber
                            size="small"
                            aria-label={`Sức chứa tối đa cho ${r.showroomCode} ${r.timeSlot}`}
                            min={1}
                            max={20}
                            defaultValue={cap}
                            onBlur={(e) => {
                              const val = Number(e.target.value);
                              if (val >= 1 && val <= 20 && val !== cap) {
                                slotMut.mutate({ id: r.id, label: `${r.showroomCode} · ${r.timeSlot}`, body: { maxCapacity: val } });
                              }
                            }}
                          />
                        ),
                      },
                      {
                        title: 'Mở đặt lịch',
                        dataIndex: 'isActive',
                        render: (a: boolean, r) => (
                          <Switch
                            checked={a}
                            aria-label={`Bật tắt khung giờ ${r.timeSlot}`}
                            onChange={(checked) =>
                              slotMut.mutate({ id: r.id, label: `${r.showroomCode} · ${r.timeSlot}`, body: { isActive: checked } })
                            }
                          />
                        ),
                      },
                    ]}
                  />
                </>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title={activeApt ? `Hủy lịch hẹn ${activeApt.appointmentCode}` : 'Hủy lịch hẹn'}
        open={Boolean(activeApt)}
        onCancel={() => setActiveApt(null)}
        onOk={() => form.submit()}
        okText="Xác nhận hủy"
        cancelText="Đóng"
        confirmLoading={statusMut.isPending}
      >
        {activeApt && (
          <div className="admin-modal-summary">
            <div>
              <strong>{activeApt.customerName}</strong>
              <div className="admin-cell-sub">{activeApt.scheduledDate} · {activeApt.timeSlot} ({activeApt.showroomCode})</div>
            </div>
            <Tag color={(APT_STATUS_META[activeApt.status] ?? { color: 'default' }).color} style={{ margin: 0 }}>
              {(APT_STATUS_META[activeApt.status] ?? { label: activeApt.status }).label}
            </Tag>
          </div>
        )}
        <Form
          className="admin-drawer-form"
          form={form}
          layout="vertical"
          onFinish={(v) => {
            if (!activeApt) return;
            statusMut.mutate({
              id: activeApt.id,
              code: activeApt.appointmentCode,
              body: { status: 'Cancelled', cancelReason: v.cancelReason },
            });
          }}
        >
          <Form.Item name="cancelReason" label="Lý do hủy lịch" rules={[{ required: true, message: 'Nhập lý do hủy.' }]}>
            <Input.TextArea rows={2} placeholder="Ghi nhận lý do hủy lịch hẹn với khách hàng" />
          </Form.Item>
        </Form>
      </Modal>
    </AdminViewFrame>
  );
}

// ============================================================================
// 8. CUSTOMERS DIRECTORY (CRM)
// ============================================================================
export function CustomersView() {
  const { access } = useAdminWorkspace();
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'locked'>('all');

  const query = useQuery({
    queryKey: ['admin', 'customers', search],
    queryFn: () => getAdminCustomers(access.accessToken, { page: 1, pageSize: 50, q: search || undefined }),
  });

  const filtered = useMemo(
    () =>
      (query.data?.items ?? []).filter((c) => {
        if (activeFilter === 'active') return c.isActive;
        if (activeFilter === 'locked') return !c.isActive;
        return true;
      }),
    [query.data?.items, activeFilter],
  );

  const activeFilters: AdminActiveFilterChip[] = useMemo(() => {
    const chips: AdminActiveFilterChip[] = [];
    if (search.trim()) {
      chips.push({ key: 'search', label: 'Từ khóa', value: search.trim(), onRemove: () => setSearch('') });
    }
    if (activeFilter !== 'all') {
      chips.push({
        key: 'status',
        label: 'Trạng thái',
        value: activeFilter === 'active' ? 'Hoạt động' : 'Đã khóa',
        onRemove: () => setActiveFilter('all'),
      });
    }
    return chips;
  }, [search, activeFilter]);

  const resetFilters = () => {
    setSearch('');
    setActiveFilter('all');
  };

  return (
    <AdminViewFrame>
      <AdminPageHeader
        title="Khách hàng"
        description="Danh bạ thành viên đăng ký trên AUTO360 Customer Portal phục vụ chăm sóc và tư vấn."
        onRefresh={() => void query.refetch()}
        refreshing={query.isFetching}
      />

      {query.isError && (
        <AdminQueryError
          title={extractAdminError(query.error, 'Không tải được danh sách khách hàng.')}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      )}

      <Card className="admin-table-card">
        <AdminFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm theo họ tên, email hoặc số điện thoại…"
          activeFilters={activeFilters}
          hasActiveFilters={activeFilters.length > 0}
          onResetFilters={resetFilters}
          resultSummary={`${filtered.length} khách hàng`}
          filters={
            <Select
              aria-label="Lọc trạng thái tài khoản"
              value={activeFilter}
              onChange={setActiveFilter}
              style={{ width: 165 }}
              options={[
                { value: 'all', label: 'Tất cả trạng thái' },
                { value: 'active', label: 'Hoạt động' },
                { value: 'locked', label: 'Đã khóa' },
              ]}
            />
          }
        />

        <Table
          rowKey="id"
          size="middle"
          loading={query.isPending}
          dataSource={filtered}
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          locale={{
            emptyText: (
              <AdminEmptyState
                description="Không tìm thấy khách hàng nào."
                action={activeFilters.length > 0 ? <Button size="small" onClick={resetFilters}>Đặt lại bộ lọc</Button> : undefined}
              />
            ),
          }}
          columns={[
            { title: 'Họ tên', dataIndex: 'fullName', render: (v) => <strong>{v}</strong> },
            { title: 'Email', dataIndex: 'email' },
            { title: 'Điện thoại', dataIndex: 'phoneNumber', className: 'admin-mono-nowrap', render: (v) => v || '—' },
            { title: 'Trạng thái', dataIndex: 'isActive', render: (a: boolean) => <Tag color={a ? 'green' : 'red'}>{a ? 'Hoạt động' : 'Đã khóa'}</Tag> },
          ]}
        />
      </Card>
    </AdminViewFrame>
  );
}

// ============================================================================
// 9. SHOWROOMS MANAGEMENT
// ============================================================================
export function ShowroomsView() {
  const { access } = useAdminWorkspace();
  const { message } = App.useApp();
  const qc = useQueryClient();
  const recent = useRecentlyUpdatedId();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<AdminShowroomDto | null>(null);
  const [form] = Form.useForm();

  const query = useQuery({ queryKey: ['admin', 'showrooms-manage'], queryFn: () => getAdminShowrooms(access.accessToken) });

  const saveMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      editing ? updateShowroom(access.accessToken, editing.id, v) : createShowroom(access.accessToken, v),
    onSuccess: (saved) => {
      const wasEdit = Boolean(editing);
      message.success(wasEdit ? 'Đã cập nhật chi nhánh showroom.' : 'Đã tạo chi nhánh showroom mới.');
      recent.markUpdated(
        saved?.id ?? editing?.id ?? null,
        saved?.code ?? editing?.code ?? 'Showroom',
        wasEdit ? 'Đã cập nhật thông tin chi nhánh' : 'Đã thêm chi nhánh showroom mới',
      );
      setDrawerOpen(false);
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'showrooms-manage'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data ?? []).filter((s) => {
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q)
      );
    });
  }, [query.data, search]);

  const activeFilters: AdminActiveFilterChip[] = useMemo(
    () => (search.trim() ? [{ key: 'search', label: 'Từ khóa', value: search.trim(), onRemove: () => setSearch('') }] : []),
    [search],
  );

  return (
    <AdminViewFrame>
      <AdminPageHeader
        title="Chi nhánh showroom"
        description="Quản lý mạng lưới phòng trưng bày AUTO360 và số lượng xe sẵn kho tại từng địa điểm."
        onRefresh={() => void query.refetch()}
        refreshing={query.isFetching}
        actions={
          <Button
            type="primary"
            icon={<PlusOutlined aria-hidden="true" />}
            onClick={() => {
              setEditing(null);
              form.setFieldsValue({ openingHours: '08:30 - 20:00 (Thứ 2 - CN)', isActive: true });
              setDrawerOpen(true);
            }}
          >
            Thêm showroom
          </Button>
        }
      />

      {query.isError && (
        <AdminQueryError
          title={extractAdminError(query.error, 'Không tải được danh sách chi nhánh showroom.')}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      )}

      <AdminActionFeedbackBanner notice={recent.notice} onDismiss={recent.clearUpdated} />

      <Card className="admin-table-card">
        <AdminFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm theo mã chi nhánh, tên showroom hoặc thành phố…"
          activeFilters={activeFilters}
          hasActiveFilters={activeFilters.length > 0}
          onResetFilters={() => setSearch('')}
          resultSummary={`${filtered.length} / ${query.data?.length ?? 0} chi nhánh`}
        />

        <Table
          rowKey="id"
          size="middle"
          loading={query.isPending}
          dataSource={filtered}
          rowClassName={recent.rowClassName}
          scroll={{ x: 'max-content' }}
          pagination={false}
          locale={{ emptyText: <AdminEmptyState description="Không có chi nhánh showroom phù hợp." /> }}
          columns={[
            {
              title: 'Mã',
              dataIndex: 'code',
              className: 'admin-mono-nowrap',
              render: (v, r) => (
                <div className="admin-code-cell">
                  <strong>{v}</strong>
                  <AdminUpdatedBadge active={recent.isUpdated(r.id)} />
                </div>
              ),
            },
            { title: 'Tên chi nhánh', dataIndex: 'name' },
            { title: 'Thành phố', dataIndex: 'city' },
            { title: 'Địa chỉ', dataIndex: 'address' },
            { title: 'Hotline', dataIndex: 'phone', className: 'admin-mono-nowrap' },
            { title: 'Xe sẵn / Tổng', key: 'v', className: 'admin-mono-nowrap', align: 'right', render: (_, r) => `${r.availableVehicles} / ${r.totalVehicles ?? r.availableVehicles}` },
            { title: 'Trạng thái', dataIndex: 'isActive', render: (a: boolean) => <Tag color={a ? 'green' : 'default'}>{a ? 'Hoạt động' : 'Tạm ngưng'}</Tag> },
            {
              title: 'Thao tác',
              width: 96,
              render: (_, r) => (
                <Button
                  size="small"
                  icon={<EditOutlined aria-hidden="true" />}
                  onClick={() => {
                    setEditing(r);
                    form.setFieldsValue(r);
                    setDrawerOpen(true);
                  }}
                >
                  Sửa
                </Button>
              ),
            },
          ]}
        />
      </Card>

      <Drawer title={editing ? `Cập nhật ${editing.code}` : 'Thêm chi nhánh showroom'} size={440} open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <Form className="admin-drawer-form" form={form} layout="vertical" onFinish={(v) => saveMut.mutate(v)}>
          <Form.Item name="code" label="Mã chi nhánh" rules={[{ required: true }]}><Input placeholder="SR-CT-NK" /></Form.Item>
          <Form.Item name="name" label="Tên chi nhánh" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="city" label="Thành phố" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="address" label="Địa chỉ" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="phone" label="Số điện thoại" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="openingHours" label="Giờ mở cửa"><Input /></Form.Item>
          <Form.Item name="isActive" label="Đang hoạt động" valuePropName="checked"><Switch /></Form.Item>
          <Button type="primary" htmlType="submit" loading={saveMut.isPending} block>Lưu showroom</Button>
        </Form>
      </Drawer>
    </AdminViewFrame>
  );
}
