'use client';

import { useMemo, useState } from 'react';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  App,
  Button,
  Card,
  Drawer,
  Form,
  Input,
  InputNumber,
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
  createBrand,
  createCar,
  createOption,
  createOptionRule,
  createVariant,
  deleteBrand,
  deleteCar,
  deleteOption,
  deleteOptionRule,
  extractAdminError,
  getAdminAssets3D,
  getAdminBrands,
  getAdminCars,
  getAdminOptions,
  getCatalogLookups,
  updateAsset3D,
  updateBrand,
  updateCar,
  updateCarStatus,
  updateOption,
  updateVariantPrice,
  type AdminAsset3DDto,
  type AdminCarModelDto,
  type BrandSummaryDto,
} from '../services/adminApi';
import { useRecentlyUpdatedId } from '../theme/adminMotion';

const fmtVnd = (n: number) => `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;
const fmtVndOrContact = (n: number) => (n > 0 ? fmtVnd(n) : 'Liên hệ');

// ============================================================================
// 1. BRANDS MANAGEMENT
// ============================================================================
export function BrandsView() {
  const { access, hasPermission } = useAdminWorkspace();
  const { message } = App.useApp();
  const qc = useQueryClient();
  const recent = useRecentlyUpdatedId();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<BrandSummaryDto | null>(null);
  const [form] = Form.useForm();

  const canCreate = hasPermission('brand.create');
  const canUpdate = hasPermission('brand.update');
  const canDelete = hasPermission('brand.delete');

  const query = useQuery({
    queryKey: ['admin', 'brands-manage'],
    queryFn: () => getAdminBrands(access.accessToken),
  });

  const saveMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      editing
        ? updateBrand(access.accessToken, editing.id, values)
        : createBrand(access.accessToken, values),
    onSuccess: (saved) => {
      const wasEdit = Boolean(editing);
      message.success(wasEdit ? 'Đã cập nhật thương hiệu.' : 'Đã tạo thương hiệu mới.');
      recent.markUpdated(
        saved?.id ?? editing?.id ?? null,
        saved?.name ?? editing?.name ?? 'Thương hiệu',
        wasEdit ? 'Đã lưu thay đổi thương hiệu' : 'Đã tạo thương hiệu mới',
      );
      setDrawerOpen(false);
      setEditing(null);
      form.resetFields();
      void qc.invalidateQueries({ queryKey: ['admin', 'brands-manage'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id }: { id: string; name: string }) => deleteBrand(access.accessToken, id),
    onSuccess: (_res, vars) => {
      message.success('Đã xóa mềm thương hiệu.');
      recent.markUpdated(null, vars.name, 'Đã xóa mềm thương hiệu', 'warning');
      void qc.invalidateQueries({ queryKey: ['admin', 'brands-manage'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data ?? []).filter((b) => {
      if (statusFilter === 'active' && !b.isActive) return false;
      if (statusFilter === 'inactive' && b.isActive) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q) ||
        b.country.toLowerCase().includes(q)
      );
    });
  }, [query.data, search, statusFilter]);

  const activeFilters: AdminActiveFilterChip[] = useMemo(() => {
    const chips: AdminActiveFilterChip[] = [];
    if (search.trim()) {
      chips.push({ key: 'search', label: 'Từ khóa', value: search.trim(), onRemove: () => setSearch('') });
    }
    if (statusFilter !== 'all') {
      chips.push({
        key: 'status',
        label: 'Hiển thị',
        value: statusFilter === 'active' ? 'Đang hiển thị' : 'Đang ẩn',
        onRemove: () => setStatusFilter('all'),
      });
    }
    return chips;
  }, [search, statusFilter]);

  function openCreate() {
    setEditing(null);
    form.setFieldsValue({ name: '', country: '', description: '', displayOrder: 10, isActive: true });
    setDrawerOpen(true);
  }

  function openEdit(record: BrandSummaryDto) {
    setEditing(record);
    form.setFieldsValue({
      name: record.name,
      country: record.country,
      description: record.description ?? '',
      displayOrder: record.displayOrder,
      isActive: record.isActive,
    });
    setDrawerOpen(true);
  }

  const hasFilters = activeFilters.length > 0;
  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
  };

  return (
    <AdminViewFrame>
      <AdminPageHeader
        title="Thương hiệu"
        description="Quản lý danh sách hãng xe đối tác hiển thị trên Customer Portal và Showroom 3D."
        onRefresh={() => void query.refetch()}
        refreshing={query.isFetching}
        actions={
          canCreate ? (
            <Button type="primary" icon={<PlusOutlined aria-hidden="true" />} onClick={openCreate}>
              Thêm thương hiệu
            </Button>
          ) : undefined
        }
      />

      {query.isError && (
        <AdminQueryError
          title={extractAdminError(query.error, 'Không tải được danh sách thương hiệu.')}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      )}

      <AdminActionFeedbackBanner notice={recent.notice} onDismiss={recent.clearUpdated} />

      <Card className="admin-table-card">
        <AdminFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm tên thương hiệu, slug hoặc quốc gia…"
          activeFilters={activeFilters}
          hasActiveFilters={hasFilters}
          onResetFilters={resetFilters}
          resultSummary={`${filtered.length} / ${query.data?.length ?? 0} thương hiệu`}
          filters={
            <Select
              aria-label="Lọc trạng thái hiển thị"
              value={statusFilter}
              onChange={setStatusFilter}
              style={{ width: 170 }}
              options={[
                { value: 'all', label: 'Tất cả trạng thái' },
                { value: 'active', label: 'Đang hiển thị' },
                { value: 'inactive', label: 'Đang ẩn' },
              ]}
            />
          }
        />

        <Table
          rowKey="id"
          size="middle"
          loading={query.isPending}
          dataSource={filtered}
          rowClassName={recent.rowClassName}
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          locale={{
            emptyText: (
              <AdminEmptyState
                description={hasFilters ? 'Không có thương hiệu nào khớp bộ lọc hiện tại.' : 'Chưa có thương hiệu nào trong hệ thống.'}
                action={hasFilters ? <Button size="small" onClick={resetFilters}>Đặt lại bộ lọc</Button> : undefined}
              />
            ),
          }}
          columns={[
            {
              title: 'Thương hiệu',
              dataIndex: 'name',
              key: 'name',
              render: (v, r) => (
                <div>
                  <div className="admin-code-cell">
                    <strong>{v}</strong>
                    <AdminUpdatedBadge active={recent.isUpdated(r.id)} />
                  </div>
                  <div className="admin-cell-sub admin-mono">{r.slug}</div>
                </div>
              ),
            },
            { title: 'Quốc gia', dataIndex: 'country', key: 'country' },
            { title: 'Số mẫu xe', dataIndex: 'modelCount', key: 'modelCount', className: 'admin-mono-nowrap', align: 'right' },
            { title: 'Thứ tự', dataIndex: 'displayOrder', key: 'displayOrder', className: 'admin-mono-nowrap', align: 'right' },
            {
              title: 'Trạng thái',
              dataIndex: 'isActive',
              key: 'isActive',
              render: (v: boolean) => <Tag color={v ? 'green' : 'default'}>{v ? 'Đang hiển thị' : 'Đang ẩn'}</Tag>,
            },
            {
              title: 'Thao tác',
              key: 'actions',
              width: 165,
              render: (_, r) => (
                <Space size="small">
                  {canUpdate && (
                    <Button size="small" icon={<EditOutlined aria-hidden="true" />} onClick={() => openEdit(r)}>
                      Sửa
                    </Button>
                  )}
                  {canDelete && (
                    <Popconfirm
                      title={`Xóa thương hiệu ${r.name}?`}
                      description="Chỉ xóa được thương hiệu không còn mẫu xe hoạt động."
                      okText="Xác nhận xóa"
                      cancelText="Hủy"
                      onConfirm={() => deleteMutation.mutate({ id: r.id, name: r.name })}
                    >
                      <Button size="small" danger icon={<DeleteOutlined aria-hidden="true" />}>
                        Xóa
                      </Button>
                    </Popconfirm>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Drawer
        title={editing ? `Cập nhật ${editing.name}` : 'Thêm thương hiệu mới'}
        size={440}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      >
        <Form className="admin-drawer-form" form={form} layout="vertical" onFinish={(v) => saveMutation.mutate(v)}>
          <Form.Item name="name" label="Tên thương hiệu" rules={[{ required: true, message: 'Nhập tên thương hiệu.' }]}>
            <Input placeholder="Ví dụ: Aston Martin" />
          </Form.Item>
          <Form.Item name="country" label="Quốc gia" rules={[{ required: true, message: 'Nhập quốc gia.' }]}>
            <Input placeholder="Ví dụ: Anh Quốc" />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="displayOrder" label="Thứ tự hiển thị">
            <InputNumber min={0} max={999} style={{ width: '100%' }} />
          </Form.Item>
          {editing && (
            <Form.Item name="isActive" label="Hiển thị trên Showroom" valuePropName="checked">
              <Switch />
            </Form.Item>
          )}
          <Button type="primary" htmlType="submit" loading={saveMutation.isPending} block>
            {editing ? 'Lưu thay đổi' : 'Tạo thương hiệu'}
          </Button>
        </Form>
      </Drawer>
    </AdminViewFrame>
  );
}

// ============================================================================
// 2. CAR MODELS & VARIANTS MANAGEMENT
// ============================================================================
export function CarsView() {
  const { access, hasPermission } = useAdminWorkspace();
  const { message } = App.useApp();
  const qc = useQueryClient();
  const carRecent = useRecentlyUpdatedId();
  const variantRecent = useRecentlyUpdatedId();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [featuredFilter, setFeaturedFilter] = useState<'all' | 'featured' | 'standard'>('all');
  const [togglingFeaturedId, setTogglingFeaturedId] = useState<string | null>(null);
  const [modelDrawer, setModelDrawer] = useState(false);
  const [editingModel, setEditingModel] = useState<AdminCarModelDto | null>(null);
  const [priceTarget, setPriceTarget] = useState<{ id: string; modelId: string; name: string; basePrice: number; depositAmount: number } | null>(null);
  const [variantModelId, setVariantModelId] = useState<string | null>(null);
  const [modelForm] = Form.useForm();
  const [priceForm] = Form.useForm();
  const [variantForm] = Form.useForm();

  const canCreate = hasPermission('vehicle.create');
  const canUpdate = hasPermission('vehicle.update');
  const canPublish = hasPermission('vehicle.publish');
  const canDelete = hasPermission('vehicle.delete');

  const carsQuery = useQuery({ queryKey: ['admin', 'cars-manage'], queryFn: () => getAdminCars(access.accessToken) });
  const brandsQuery = useQuery({ queryKey: ['admin', 'brands-manage'], queryFn: () => getAdminBrands(access.accessToken) });
  const lookupsQuery = useQuery({ queryKey: ['admin', 'catalog-lookups'], queryFn: getCatalogLookups });

  const saveModelMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      editingModel ? updateCar(access.accessToken, editingModel.id, v) : createCar(access.accessToken, v),
    onSuccess: (saved) => {
      const wasEdit = Boolean(editingModel);
      message.success(wasEdit ? 'Đã cập nhật mẫu xe.' : 'Đã tạo mẫu xe & phiên bản mặc định.');
      carRecent.markUpdated(
        saved?.id ?? editingModel?.id ?? null,
        saved?.name ?? editingModel?.name ?? 'Mẫu xe',
        wasEdit ? 'Đã lưu thay đổi thông tin mẫu xe' : 'Đã thêm mẫu xe mới',
      );
      setModelDrawer(false);
      setEditingModel(null);
      modelForm.resetFields();
      void qc.invalidateQueries({ queryKey: ['admin', 'cars-manage'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; name: string; status: string }) =>
      updateCarStatus(access.accessToken, id, status),
    onSuccess: (_res, vars) => {
      message.success('Đã cập nhật trạng thái phát hành xe.');
      carRecent.markUpdated(vars.id, vars.name, `Trạng thái phát hành: ${vars.status}`);
      void qc.invalidateQueries({ queryKey: ['admin', 'cars-manage'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const featuredMut = useMutation({
    mutationFn: ({ car, nextFeatured }: { car: AdminCarModelDto; nextFeatured: boolean }) =>
      updateCar(access.accessToken, car.id, {
        brandId: car.brandId,
        segmentId: car.segmentId,
        bodyTypeId: car.bodyTypeId,
        name: car.name,
        tagline: car.tagline ?? null,
        description: car.description ?? null,
        launchYear: car.launchYear,
        isFeatured: nextFeatured,
        isNewRelease: car.isNewRelease,
      }),
    onMutate: ({ car }) => {
      setTogglingFeaturedId(car.id);
    },
    onSuccess: (saved, vars) => {
      const label = `${vars.car.brandName} ${vars.car.name}`;
      const isPublished = (saved?.status ?? vars.car.status) === 'Published';
      const detail = vars.nextFeatured
        ? isPublished
          ? 'Đã đánh dấu mẫu xe là nổi bật.'
          : 'Đã đánh dấu nổi bật. Mẫu xe sẽ hiển thị công khai sau khi xuất bản.'
        : 'Đã bỏ đánh dấu nổi bật.';
      message.success(detail);
      carRecent.markUpdated(vars.car.id, label, detail);
      void qc.invalidateQueries({ queryKey: ['admin', 'cars-manage'] });
    },
    onError: (err) => {
      message.error(extractAdminError(err, 'Không thể cập nhật trạng thái Xe nổi bật.'));
    },
    onSettled: () => {
      setTogglingFeaturedId(null);
    },
  });

  const deleteMut = useMutation({
    mutationFn: ({ id }: { id: string; name: string }) => deleteCar(access.accessToken, id),
    onSuccess: (_res, vars) => {
      message.success('Đã xóa mềm mẫu xe.');
      carRecent.markUpdated(null, vars.name, 'Đã xóa mềm mẫu xe', 'warning');
      void qc.invalidateQueries({ queryKey: ['admin', 'cars-manage'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const priceMut = useMutation({
    mutationFn: (v: { targetId: string; modelId: string; label: string; newBasePrice: number; newDepositAmount?: number }) =>
      updateVariantPrice(access.accessToken, v.targetId, v.newBasePrice, v.newDepositAmount),
    onSuccess: (_res, vars) => {
      message.success('Đã cập nhật giá phiên bản & đồng bộ Configurator.');
      variantRecent.markUpdated(vars.targetId, vars.label, `Giá niêm yết mới: ${fmtVnd(vars.newBasePrice)}`);
      carRecent.markUpdated(vars.modelId, vars.label, `Đã cập nhật giá niêm yết ${fmtVnd(vars.newBasePrice)}`);
      setPriceTarget(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'cars-manage'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const addVariantMut = useMutation({
    mutationFn: (v: { modelId: string; body: Record<string, unknown> }) =>
      createVariant(access.accessToken, v.modelId, v.body),
    onSuccess: (created, vars) => {
      const createdId = (created as { id?: string } | undefined)?.id ?? null;
      const variantName = String(vars.body.name ?? 'Phiên bản mới');
      message.success('Đã thêm phiên bản mới.');
      variantRecent.markUpdated(createdId, variantName, 'Đã thêm phiên bản mới');
      carRecent.markUpdated(vars.modelId, variantName, 'Đã thêm phiên bản mới vào mẫu xe');
      setVariantModelId(null);
      variantForm.resetFields();
      void qc.invalidateQueries({ queryKey: ['admin', 'cars-manage'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (carsQuery.data ?? []).filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (featuredFilter === 'featured' && !c.isFeatured) return false;
      if (featuredFilter === 'standard' && c.isFeatured) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.brandName.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q)
      );
    });
  }, [carsQuery.data, search, statusFilter, featuredFilter]);

  const featuredPublishedCount = useMemo(
    () => (carsQuery.data ?? []).filter((c) => c.isFeatured && c.status === 'Published').length,
    [carsQuery.data],
  );
  const featuredPendingCount = useMemo(
    () => (carsQuery.data ?? []).filter((c) => c.isFeatured && c.status !== 'Published').length,
    [carsQuery.data],
  );

  const activeFilters: AdminActiveFilterChip[] = useMemo(() => {
    const chips: AdminActiveFilterChip[] = [];
    if (search.trim()) {
      chips.push({ key: 'search', label: 'Từ khóa', value: search.trim(), onRemove: () => setSearch('') });
    }
    if (statusFilter) {
      chips.push({ key: 'status', label: 'Trạng thái', value: statusFilter, onRemove: () => setStatusFilter(undefined) });
    }
    if (featuredFilter !== 'all') {
      chips.push({
        key: 'featured',
        label: 'Nổi bật',
        value: featuredFilter === 'featured' ? 'Xe nổi bật' : 'Không nổi bật',
        onRemove: () => setFeaturedFilter('all'),
      });
    }
    return chips;
  }, [search, statusFilter, featuredFilter]);

  const hasFilters = activeFilters.length > 0;
  const resetFilters = () => {
    setSearch('');
    setStatusFilter(undefined);
    setFeaturedFilter('all');
  };

  return (
    <AdminViewFrame>
      <AdminPageHeader
        title="Mẫu xe & phiên bản"
        description="Quản lý danh mục dòng xe, trạng thái Draft/Published/Archived và điều chỉnh giá niêm yết theo phiên bản."
        onRefresh={() => void carsQuery.refetch()}
        refreshing={carsQuery.isFetching}
        actions={
          canCreate ? (
            <Button
              type="primary"
              icon={<PlusOutlined aria-hidden="true" />}
              onClick={() => {
                setEditingModel(null);
                modelForm.setFieldsValue({
                  launchYear: 2026,
                  status: 'Draft',
                  defaultVariantName: 'Standard',
                  trimCode: 'STD',
                  basePrice: 5_000_000_000,
                  horsepower: 450,
                  torqueNm: 550,
                  seats: 4,
                  doors: 2,
                  isFeatured: false,
                  isNewRelease: true,
                });
                setModelDrawer(true);
              }}
            >
              Thêm mẫu xe
            </Button>
          ) : undefined
        }
      />

      {carsQuery.isError && (
        <AdminQueryError
          title={extractAdminError(carsQuery.error, 'Không tải được danh sách mẫu xe.')}
          onRetry={() => void carsQuery.refetch()}
          retrying={carsQuery.isFetching}
        />
      )}

      <AdminActionFeedbackBanner notice={carRecent.notice} onDismiss={carRecent.clearUpdated} />

      <Card className="admin-table-card">
        <AdminFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm theo tên xe, thương hiệu hoặc slug…"
          activeFilters={activeFilters}
          hasActiveFilters={hasFilters}
          onResetFilters={resetFilters}
          resultSummary={`${filtered.length} / ${carsQuery.data?.length ?? 0} mẫu xe`}
          rightSlot={
            carsQuery.isSuccess ? (
              <span style={{ fontSize: 11.5, color: 'var(--admin-muted)' }}>
                <strong>{featuredPublishedCount}</strong> xe nổi bật đã xuất bản
                {featuredPendingCount > 0 ? ` (${featuredPendingCount} chờ Published)` : ''}
              </span>
            ) : undefined
          }
          filters={
            <Space size="small" wrap>
              <Select
                allowClear
                aria-label="Lọc theo trạng thái phát hành"
                placeholder="Trạng thái"
                style={{ width: 155 }}
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'Published', label: 'Published' },
                  { value: 'Draft', label: 'Draft' },
                  { value: 'Archived', label: 'Archived' },
                ]}
              />
              <Select
                aria-label="Lọc theo trạng thái nổi bật"
                style={{ width: 170 }}
                value={featuredFilter}
                onChange={setFeaturedFilter}
                options={[
                  { value: 'all', label: 'Tất cả mẫu xe' },
                  { value: 'featured', label: 'Xe nổi bật' },
                  { value: 'standard', label: 'Không nổi bật' },
                ]}
              />
            </Space>
          }
        />

        <Table
          rowKey="id"
          size="middle"
          loading={carsQuery.isPending}
          dataSource={filtered}
          rowClassName={carRecent.rowClassName}
          scroll={{ x: 860 }}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          locale={{
            emptyText: (
              <AdminEmptyState
                description={hasFilters ? 'Không có mẫu xe nào khớp điều kiện lọc.' : 'Chưa có mẫu xe nào.'}
                action={hasFilters ? <Button size="small" onClick={resetFilters}>Đặt lại bộ lọc</Button> : undefined}
              />
            ),
          }}
          expandable={{
            expandedRowRender: (car) => (
              <div style={{ padding: '4px 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <strong>Danh sách phiên bản ({car.variants.length})</strong>
                  {canCreate && (
                    <Button
                      size="small"
                      icon={<PlusOutlined aria-hidden="true" />}
                      onClick={() => {
                        setVariantModelId(car.id);
                        variantForm.setFieldsValue({ modelYear: 2026, seats: 4, doors: 2, horsepower: 500, torqueNm: 600, basePrice: 6_000_000_000, status: 'Published' });
                      }}
                    >
                      Thêm phiên bản
                    </Button>
                  )}
                </div>
                <Table
                  rowKey="id"
                  size="small"
                  pagination={false}
                  dataSource={car.variants}
                  rowClassName={variantRecent.rowClassName}
                  columns={[
                    {
                      title: 'Phiên bản',
                      dataIndex: 'name',
                      render: (v, row) => (
                        <div className="admin-code-cell">
                          <span>{v}</span>
                          <AdminUpdatedBadge active={variantRecent.isUpdated(row.id)} />
                        </div>
                      ),
                    },
                    { title: 'Mã Trim', dataIndex: 'trimCode', className: 'admin-mono-nowrap' },
                    { title: 'Công suất', dataIndex: 'horsepower', className: 'admin-mono-nowrap', render: (v) => `${v} HP` },
                    { title: 'Giá niêm yết', dataIndex: 'basePrice', className: 'admin-mono-nowrap', align: 'right', render: fmtVndOrContact },
                    { title: 'Đặt cọc', dataIndex: 'depositAmount', className: 'admin-mono-nowrap', align: 'right', render: fmtVndOrContact },
                    { title: '3D', dataIndex: 'has3DAsset', render: (v: boolean) => <Tag color={v ? 'red' : 'default'}>{v ? 'Có 3D' : '2D'}</Tag> },
                    {
                      title: 'Cập nhật giá',
                      render: (_, v) =>
                        canUpdate ? (
                          <Button
                            size="small"
                            onClick={() => {
                              setPriceTarget({ id: v.id, modelId: car.id, name: `${car.name} ${v.name}`, basePrice: v.basePrice, depositAmount: v.depositAmount });
                              priceForm.setFieldsValue({ newBasePrice: v.basePrice, newDepositAmount: v.depositAmount });
                            }}
                          >
                            Đổi giá
                          </Button>
                        ) : null,
                    },
                  ]}
                />
              </div>
            ),
          }}
          columns={[
            {
              title: 'Mẫu xe',
              key: 'name',
              render: (_, r) => (
                <div>
                  <div className="admin-code-cell">
                    <strong>{r.brandName} {r.name}</strong>
                    <AdminUpdatedBadge active={carRecent.isUpdated(r.id)} />
                  </div>
                  <div className="admin-cell-sub admin-mono">{r.slug}</div>
                </div>
              ),
            },
            {
              title: 'Phân khúc / Dáng',
              key: 'seg',
              render: (_, r) => (
                <div>
                  <span>{r.segmentName}</span>
                  <div className="admin-cell-sub">{r.bodyTypeName}</div>
                </div>
              ),
            },
            { title: 'Năm', dataIndex: 'launchYear', width: 78, className: 'admin-mono-nowrap' },
            { title: 'Bản', key: 'vc', width: 64, className: 'admin-mono-nowrap', align: 'center', render: (_, r) => r.variants.length },
            {
              title: 'Nổi bật',
              dataIndex: 'isFeatured',
              key: 'isFeatured',
              width: 190,
              render: (featured: boolean, r) =>
                canUpdate ? (
                  <Space size={8}>
                    <Switch
                      size="small"
                      checked={featured}
                      loading={togglingFeaturedId === r.id}
                      disabled={togglingFeaturedId !== null && togglingFeaturedId !== r.id}
                      aria-label={`Đánh dấu ${r.brandName} ${r.name} là nổi bật`}
                      onChange={(checked) => featuredMut.mutate({ car: r, nextFeatured: checked })}
                    />
                    {featured ? (
                      r.status === 'Published' ? (
                        <Tag color="green" style={{ margin: 0 }}>Đã xuất bản</Tag>
                      ) : (
                        <Tag color="gold" style={{ margin: 0 }}>Cần Published</Tag>
                      )
                    ) : (
                      <span style={{ fontSize: 11.5, color: 'var(--admin-subtle)' }}>Không</span>
                    )}
                  </Space>
                ) : (
                  <Tag color={featured ? 'red' : 'default'}>
                    {featured ? 'Nổi bật' : 'Không'}
                  </Tag>
                ),
            },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              width: 132,
              render: (s: string, r) =>
                canPublish ? (
                  <Select
                    size="small"
                    aria-label={`Trạng thái của ${r.name}`}
                    value={s}
                    style={{ width: 112 }}
                    onChange={(next) => statusMut.mutate({ id: r.id, name: `${r.brandName} ${r.name}`, status: next })}
                    options={[
                      { value: 'Draft', label: 'Draft' },
                      { value: 'Published', label: 'Published' },
                      { value: 'Archived', label: 'Archived' },
                    ]}
                  />
                ) : (
                  <Tag color={s === 'Published' ? 'green' : s === 'Draft' ? 'gold' : 'default'}>{s}</Tag>
                ),
            },
            {
              title: 'Thao tác',
              key: 'act',
              width: 158,
              render: (_, r) => (
                <Space size="small">
                  {canUpdate && (
                    <Button
                      size="small"
                      icon={<EditOutlined aria-hidden="true" />}
                      onClick={() => {
                        setEditingModel(r);
                        modelForm.setFieldsValue({
                          brandId: r.brandId,
                          segmentId: r.segmentId,
                          bodyTypeId: r.bodyTypeId,
                          name: r.name,
                          tagline: r.tagline ?? '',
                          description: r.description ?? '',
                          launchYear: r.launchYear,
                          isFeatured: r.isFeatured,
                          isNewRelease: r.isNewRelease,
                        });
                        setModelDrawer(true);
                      }}
                    >
                      Sửa
                    </Button>
                  )}
                  {canDelete && (
                    <Popconfirm
                      title={`Xóa mềm mẫu xe ${r.name}?`}
                      okText="Xác nhận"
                      cancelText="Hủy"
                      onConfirm={() => deleteMut.mutate({ id: r.id, name: `${r.brandName} ${r.name}` })}
                    >
                      <Button size="small" danger icon={<DeleteOutlined aria-hidden="true" />}>
                        Xóa
                      </Button>
                    </Popconfirm>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Drawer
        title={editingModel ? `Sửa ${editingModel.name}` : 'Thêm mẫu xe mới'}
        size={500}
        open={modelDrawer}
        onClose={() => setModelDrawer(false)}
      >
        <Form className="admin-drawer-form" form={modelForm} layout="vertical" onFinish={(v) => saveModelMut.mutate(v)}>
          <Form.Item name="brandId" label="Thương hiệu" rules={[{ required: true }]}>
            <Select options={(brandsQuery.data ?? []).map((b) => ({ value: b.id, label: b.name }))} />
          </Form.Item>
          <Form.Item name="segmentId" label="Phân khúc" rules={[{ required: true }]}>
            <Select options={(lookupsQuery.data?.segments ?? []).map((s) => ({ value: s.id, label: s.name }))} />
          </Form.Item>
          <Form.Item name="bodyTypeId" label="Kiểu dáng" rules={[{ required: true }]}>
            <Select options={(lookupsQuery.data?.bodyTypes ?? []).map((b) => ({ value: b.id, label: b.name }))} />
          </Form.Item>
          <Form.Item name="name" label="Tên mẫu xe" rules={[{ required: true }]}>
            <Input placeholder="Ví dụ: 911 GT3 RS" />
          </Form.Item>
          <Form.Item name="tagline" label="Tagline">
            <Input />
          </Form.Item>
          <Form.Item name="description" label="Mô tả chi tiết">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="launchYear" label="Năm ra mắt" rules={[{ required: true }]}>
            <InputNumber min={1990} max={2100} style={{ width: '100%' }} />
          </Form.Item>
          {!editingModel && (
            <>
              <Form.Item name="fuelTypeId" label="Nhiên liệu phiên bản mặc định" rules={[{ required: true }]}>
                <Select options={(lookupsQuery.data?.fuelTypes ?? []).map((f) => ({ value: f.id, label: f.name }))} />
              </Form.Item>
              <Form.Item name="defaultVariantName" label="Tên phiên bản mặc định" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
              <Form.Item name="trimCode" label="Mã Trim" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
              <Form.Item name="basePrice" label="Giá cơ bản (VNĐ)" rules={[{ required: true }]}>
                <InputNumber min={0} step={100_000_000} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="horsepower" label="Công suất (HP)">
                <InputNumber min={50} max={3000} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="status" label="Trạng thái ban đầu">
                <Select options={[{ value: 'Draft', label: 'Draft' }, { value: 'Published', label: 'Published' }]} />
              </Form.Item>
            </>
          )}
          <div style={{ display: 'grid', gap: 12, marginBottom: 18 }}>
            <Form.Item
              name="isFeatured"
              label="Đánh dấu nổi bật"
              extra="Dùng cho thứ tự danh mục và gợi ý so sánh sau khi mẫu xe được xuất bản."
              valuePropName="checked"
              style={{ marginBottom: 0 }}
            >
              <Switch />
            </Form.Item>
            <Form.Item name="isNewRelease" label="Xe mới ra mắt" valuePropName="checked" style={{ marginBottom: 0 }}>
              <Switch />
            </Form.Item>
          </div>
          <Button type="primary" htmlType="submit" loading={saveModelMut.isPending} block>
            {editingModel ? 'Lưu thay đổi' : 'Tạo mẫu xe'}
          </Button>
        </Form>
      </Drawer>

      <Drawer
        title={priceTarget ? `Cập nhật giá: ${priceTarget.name}` : 'Cập nhật giá'}
        size={400}
        open={Boolean(priceTarget)}
        onClose={() => setPriceTarget(null)}
      >
        <Form
          className="admin-drawer-form"
          form={priceForm}
          layout="vertical"
          onFinish={(v) => {
            if (!priceTarget) return;
            priceMut.mutate({
              targetId: priceTarget.id,
              modelId: priceTarget.modelId,
              label: priceTarget.name,
              newBasePrice: v.newBasePrice,
              newDepositAmount: v.newDepositAmount,
            });
          }}
        >
          <Form.Item name="newBasePrice" label="Giá niêm yết mới (VNĐ)" rules={[{ required: true }]}>
            <InputNumber min={0} step={50_000_000} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="newDepositAmount" label="Tiền đặt cọc mới (VNĐ)">
            <InputNumber min={0} step={10_000_000} style={{ width: '100%' }} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={priceMut.isPending} block>Lưu giá mới</Button>
        </Form>
      </Drawer>

      <Drawer
        title="Thêm phiên bản mới"
        size={420}
        open={Boolean(variantModelId)}
        onClose={() => setVariantModelId(null)}
      >
        <Form
          className="admin-drawer-form"
          form={variantForm}
          layout="vertical"
          onFinish={(v) => {
            if (!variantModelId) return;
            addVariantMut.mutate({ modelId: variantModelId, body: v });
          }}
        >
          <Form.Item name="fuelTypeId" label="Loại nhiên liệu" rules={[{ required: true }]}>
            <Select options={(lookupsQuery.data?.fuelTypes ?? []).map((f) => ({ value: f.id, label: f.name }))} />
          </Form.Item>
          <Form.Item name="name" label="Tên phiên bản" rules={[{ required: true }]}><Input placeholder="Ví dụ: Turbo S" /></Form.Item>
          <Form.Item name="trimCode" label="Mã Trim" rules={[{ required: true }]}><Input placeholder="Ví dụ: TURBO-S" /></Form.Item>
          <Form.Item name="basePrice" label="Giá cơ bản (VNĐ)" rules={[{ required: true }]}><InputNumber min={0} step={100_000_000} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="horsepower" label="Công suất (HP)"><InputNumber min={50} max={3000} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="torqueNm" label="Mô-men xoắn (Nm)"><InputNumber min={50} max={3000} style={{ width: '100%' }} /></Form.Item>
          <Button type="primary" htmlType="submit" loading={addVariantMut.isPending} block>Thêm phiên bản</Button>
        </Form>
      </Drawer>
    </AdminViewFrame>
  );
}

// ============================================================================
// 3. 3D ASSETS MANAGEMENT
// ============================================================================
export function Assets3DView() {
  const { access, hasPermission } = useAdminWorkspace();
  const { message } = App.useApp();
  const qc = useQueryClient();
  const recent = useRecentlyUpdatedId();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'production' | 'placeholder'>('all');
  const [editing, setEditing] = useState<AdminAsset3DDto | null>(null);
  const [form] = Form.useForm();
  const canUpdate = hasPermission('asset3d.update');

  const query = useQuery({ queryKey: ['admin', 'assets3d'], queryFn: () => getAdminAssets3D(access.accessToken) });

  const saveMut = useMutation({
    mutationFn: (v: { id: string; label: string; body: Record<string, unknown> }) =>
      updateAsset3D(access.accessToken, v.id, v.body),
    onSuccess: (saved, vars) => {
      message.success('Đã cập nhật cấu hình Asset 3D (tự động tăng phiên bản).');
      recent.markUpdated(
        saved?.id ?? vars.id,
        vars.label,
        saved?.version ? `Đã lưu phiên bản v${saved.version}` : 'Đã cập nhật cấu hình 3D',
      );
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'assets3d'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (query.data ?? []).filter((a) => {
      if (typeFilter === 'production' && a.isPlaceholder) return false;
      if (typeFilter === 'placeholder' && !a.isPlaceholder) return false;
      if (!q) return true;
      return (
        a.modelName.toLowerCase().includes(q) ||
        a.brandName.toLowerCase().includes(q) ||
        a.assetName.toLowerCase().includes(q) ||
        a.glbPath.toLowerCase().includes(q)
      );
    });
  }, [query.data, search, typeFilter]);

  const activeFilters: AdminActiveFilterChip[] = useMemo(() => {
    const chips: AdminActiveFilterChip[] = [];
    if (search.trim()) {
      chips.push({ key: 'search', label: 'Từ khóa', value: search.trim(), onRemove: () => setSearch('') });
    }
    if (typeFilter !== 'all') {
      chips.push({
        key: 'type',
        label: 'Loại 3D',
        value: typeFilter === 'production' ? 'Production 3D' : 'Placeholder',
        onRemove: () => setTypeFilter('all'),
      });
    }
    return chips;
  }, [search, typeFilter]);

  const hasFilters = activeFilters.length > 0;
  const resetFilters = () => {
    setSearch('');
    setTypeFilter('all');
  };

  return (
    <AdminViewFrame>
      <AdminPageHeader
        title="Asset 3D Studio"
        description="Quản lý tệp mô hình GLB/USDZ, ánh xạ vật liệu PBR, lưới tùy chọn và preset góc camera."
        onRefresh={() => void query.refetch()}
        refreshing={query.isFetching}
      />

      {query.isError && (
        <AdminQueryError
          title={extractAdminError(query.error, 'Không tải được danh sách tài nguyên 3D.')}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      )}

      <AdminActionFeedbackBanner notice={recent.notice} onDismiss={recent.clearUpdated} />

      <Card className="admin-table-card">
        <AdminFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tìm theo mẫu xe, tên asset hoặc đường dẫn…"
          activeFilters={activeFilters}
          hasActiveFilters={hasFilters}
          onResetFilters={resetFilters}
          resultSummary={`${filtered.length} / ${query.data?.length ?? 0} tài nguyên 3D`}
          filters={
            <Select
              aria-label="Lọc loại mô hình 3D"
              value={typeFilter}
              onChange={setTypeFilter}
              style={{ width: 170 }}
              options={[
                { value: 'all', label: 'Tất cả loại 3D' },
                { value: 'production', label: 'Production 3D' },
                { value: 'placeholder', label: 'Placeholder' },
              ]}
            />
          }
        />

        <Table
          rowKey="id"
          size="middle"
          loading={query.isPending}
          dataSource={filtered}
          rowClassName={recent.rowClassName}
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          locale={{
            emptyText: (
              <AdminEmptyState
                description={hasFilters ? 'Không có Asset 3D khớp bộ lọc.' : 'Chưa có Asset 3D nào.'}
                action={hasFilters ? <Button size="small" onClick={resetFilters}>Đặt lại bộ lọc</Button> : undefined}
              />
            ),
          }}
          columns={[
            {
              title: 'Xe / Phiên bản',
              key: 'car',
              render: (_, r) => (
                <div>
                  <div className="admin-code-cell">
                    <strong>{r.brandName} {r.modelName}</strong>
                    <AdminUpdatedBadge active={recent.isUpdated(r.id)} />
                  </div>
                  <div className="admin-cell-sub">{r.variantName}</div>
                </div>
              ),
            },
            { title: 'Tên Asset', dataIndex: 'assetName' },
            { title: 'Đường dẫn 3D', dataIndex: 'glbPath', render: (v) => <code className="admin-mono" style={{ fontSize: 11 }}>{v}</code> },
            { title: 'Ver', dataIndex: 'version', className: 'admin-mono-nowrap', render: (v) => `v${v}` },
            { title: 'Mapping (Mat/Mesh/Cam)', key: 'map', className: 'admin-mono-nowrap', render: (_, r) => `${r.materialMappingCount} / ${r.meshMappingCount} / ${r.cameraPresetCount}` },
            { title: 'Loại', dataIndex: 'isPlaceholder', render: (p: boolean) => <Tag color={p ? 'orange' : 'green'}>{p ? 'Placeholder' : 'Production 3D'}</Tag> },
            {
              title: 'Thao tác',
              width: 110,
              render: (_, r) =>
                canUpdate ? (
                  <Button
                    size="small"
                    icon={<EditOutlined aria-hidden="true" />}
                    onClick={() => {
                      setEditing(r);
                      form.setFieldsValue({
                        assetName: r.assetName,
                        glbPath: r.glbPath,
                        fallbackImageUrl: r.fallbackImageUrl,
                        isPlaceholder: r.isPlaceholder,
                        isActive: r.isActive,
                      });
                    }}
                  >
                    Cấu hình
                  </Button>
                ) : null,
            },
          ]}
        />
      </Card>

      <Drawer
        title={editing ? `Cấu hình 3D: ${editing.brandName} ${editing.modelName}` : 'Cấu hình 3D'}
        size={460}
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
      >
        <Form
          className="admin-drawer-form"
          form={form}
          layout="vertical"
          onFinish={(v) => {
            if (!editing) return;
            saveMut.mutate({ id: editing.id, label: `${editing.brandName} ${editing.modelName}`, body: v });
          }}
        >
          <Form.Item name="assetName" label="Tên tài nguyên 3D" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="glbPath" label="Đường dẫn GLB/USDZ (/storage/... hoặc /models/...)" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="fallbackImageUrl" label="Ảnh fallback khi không có WebGL" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="isPlaceholder" label="Đánh dấu Placeholder" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name="isActive" label="Đang kích hoạt" valuePropName="checked"><Switch /></Form.Item>
          <Button type="primary" htmlType="submit" loading={saveMut.isPending} block>Lưu cấu hình 3D</Button>
        </Form>
      </Drawer>
    </AdminViewFrame>
  );
}

// ============================================================================
// 4. CONFIGURATOR OPTIONS & RULES MANAGEMENT
// ============================================================================
export function OptionsView() {
  const { access, hasPermission } = useAdminWorkspace();
  const { message } = App.useApp();
  const qc = useQueryClient();
  const optRecent = useRecentlyUpdatedId();
  const ruleRecent = useRecentlyUpdatedId();
  const [optSearch, setOptSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<string | undefined>(undefined);
  const [ruleSearch, setRuleSearch] = useState('');
  const [optDrawer, setOptDrawer] = useState(false);
  const [ruleDrawer, setRuleDrawer] = useState(false);
  const [editingOpt, setEditingOpt] = useState<(Record<string, unknown> & { id: string; code: string }) | null>(null);
  const [optForm] = Form.useForm();
  const [ruleForm] = Form.useForm();

  const canCreate = hasPermission('option.create');
  const canUpdate = hasPermission('option.update');
  const canDelete = hasPermission('option.delete');

  const query = useQuery({ queryKey: ['admin', 'options-manage'], queryFn: () => getAdminOptions(access.accessToken) });

  const saveOptMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      editingOpt ? updateOption(access.accessToken, editingOpt.id, v) : createOption(access.accessToken, v),
    onSuccess: (saved, vars) => {
      const wasEdit = Boolean(editingOpt);
      const savedObj = saved as { id?: string; code?: string } | undefined;
      message.success(wasEdit ? 'Đã cập nhật tùy chọn.' : 'Đã thêm tùy chọn mới.');
      optRecent.markUpdated(
        savedObj?.id ?? editingOpt?.id ?? null,
        savedObj?.code ?? editingOpt?.code ?? String(vars.code ?? vars.name ?? 'Tùy chọn'),
        wasEdit ? 'Đã lưu thay đổi tùy chọn' : 'Đã thêm tùy chọn mới',
      );
      setOptDrawer(false);
      setEditingOpt(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'options-manage'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const delOptMut = useMutation({
    mutationFn: ({ id }: { id: string; code: string }) => deleteOption(access.accessToken, id),
    onSuccess: (_res, vars) => {
      message.success('Đã xóa mềm tùy chọn.');
      optRecent.markUpdated(null, vars.code, 'Đã xóa mềm tùy chọn', 'warning');
      void qc.invalidateQueries({ queryKey: ['admin', 'options-manage'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const addRuleMut = useMutation({
    mutationFn: (v: Record<string, unknown>) => createOptionRule(access.accessToken, v),
    onSuccess: (saved, vars) => {
      const savedObj = saved as { id?: string } | undefined;
      message.success('Đã thêm quy tắc tương thích.');
      ruleRecent.markUpdated(savedObj?.id ?? null, String(vars.ruleType ?? 'Rule'), 'Đã thêm quy tắc tương thích mới');
      setRuleDrawer(false);
      ruleForm.resetFields();
      void qc.invalidateQueries({ queryKey: ['admin', 'options-manage'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const delRuleMut = useMutation({
    mutationFn: ({ id }: { id: string; label: string }) => deleteOptionRule(access.accessToken, id),
    onSuccess: (_res, vars) => {
      message.success('Đã vô hiệu hóa quy tắc.');
      ruleRecent.markUpdated(null, vars.label, 'Đã vô hiệu hóa quy tắc tương thích', 'warning');
      void qc.invalidateQueries({ queryKey: ['admin', 'options-manage'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const filteredOptions = useMemo(() => {
    const q = optSearch.trim().toLowerCase();
    return (query.data?.options ?? []).filter((o) => {
      if (groupFilter && o.groupName !== groupFilter) return false;
      if (!q) return true;
      return o.code.toLowerCase().includes(q) || o.name.toLowerCase().includes(q);
    });
  }, [query.data?.options, optSearch, groupFilter]);

  const filteredRules = useMemo(() => {
    const q = ruleSearch.trim().toLowerCase();
    return (query.data?.rules ?? []).filter((r) => {
      if (!q) return true;
      return (
        r.sourceOptionCode.toLowerCase().includes(q) ||
        r.targetOptionCode.toLowerCase().includes(q) ||
        r.message.toLowerCase().includes(q)
      );
    });
  }, [query.data?.rules, ruleSearch]);

  const groupNames = useMemo(
    () => Array.from(new Set((query.data?.options ?? []).map((o) => o.groupName))),
    [query.data?.options],
  );

  const optActiveFilters: AdminActiveFilterChip[] = useMemo(() => {
    const chips: AdminActiveFilterChip[] = [];
    if (optSearch.trim()) {
      chips.push({ key: 'search', label: 'Từ khóa', value: optSearch.trim(), onRemove: () => setOptSearch('') });
    }
    if (groupFilter) {
      chips.push({ key: 'group', label: 'Nhóm', value: groupFilter, onRemove: () => setGroupFilter(undefined) });
    }
    return chips;
  }, [optSearch, groupFilter]);

  const ruleActiveFilters: AdminActiveFilterChip[] = useMemo(
    () => (ruleSearch.trim() ? [{ key: 'search', label: 'Từ khóa', value: ruleSearch.trim(), onRemove: () => setRuleSearch('') }] : []),
    [ruleSearch],
  );

  return (
    <AdminViewFrame>
      <AdminPageHeader
        title="Cấu hình xe & quy tắc tương thích"
        description="Quản lý màu sơn PBR, mâm xe, nội thất, gói trang bị và luật Requires / Conflicts / Includes."
        onRefresh={() => void query.refetch()}
        refreshing={query.isFetching}
        actions={
          canCreate ? (
            <>
              <Button icon={<PlusOutlined aria-hidden="true" />} onClick={() => setRuleDrawer(true)}>
                Thêm quy tắc
              </Button>
              <Button
                type="primary"
                icon={<PlusOutlined aria-hidden="true" />}
                onClick={() => {
                  setEditingOpt(null);
                  optForm.setFieldsValue({ subCategory: 'Paint', defaultPriceDelta: 0, displayOrder: 10, isActive: true, isDefault: false });
                  setOptDrawer(true);
                }}
              >
                Thêm tùy chọn
              </Button>
            </>
          ) : undefined
        }
      />

      {query.isError && (
        <AdminQueryError
          title={extractAdminError(query.error, 'Không tải được danh mục tùy chọn.')}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      )}

      <Card className="admin-table-card">
        <Tabs
          items={[
            {
              key: 'options',
              label: `Tùy chọn (${query.data?.options.length ?? 0})`,
              children: (
                <>
                  <AdminActionFeedbackBanner notice={optRecent.notice} onDismiss={optRecent.clearUpdated} />
                  <AdminFilterBar
                    searchValue={optSearch}
                    onSearchChange={setOptSearch}
                    searchPlaceholder="Tìm theo mã hoặc tên tùy chọn…"
                    activeFilters={optActiveFilters}
                    hasActiveFilters={optActiveFilters.length > 0}
                    onResetFilters={() => {
                      setOptSearch('');
                      setGroupFilter(undefined);
                    }}
                    resultSummary={`${filteredOptions.length} / ${query.data?.options.length ?? 0} tùy chọn`}
                    filters={
                      <Select
                        allowClear
                        aria-label="Lọc theo nhóm tùy chọn"
                        placeholder="Lọc theo nhóm"
                        style={{ width: 185 }}
                        value={groupFilter}
                        onChange={setGroupFilter}
                        options={groupNames.map((g) => ({ value: g, label: g }))}
                      />
                    }
                  />
                  <Table
                    rowKey="id"
                    size="middle"
                    loading={query.isPending}
                    dataSource={filteredOptions}
                    rowClassName={optRecent.rowClassName}
                    scroll={{ x: 'max-content' }}
                    pagination={{ pageSize: 12, showSizeChanger: false }}
                    locale={{
                      emptyText: <AdminEmptyState description="Không có tùy chọn nào khớp bộ lọc." />,
                    }}
                    columns={[
                      { title: 'Nhóm', dataIndex: 'groupName' },
                      {
                        title: 'Mã',
                        dataIndex: 'code',
                        className: 'admin-mono-nowrap',
                        render: (v, r) => (
                          <div className="admin-code-cell">
                            <span>{v}</span>
                            <AdminUpdatedBadge active={optRecent.isUpdated(r.id)} />
                          </div>
                        ),
                      },
                      {
                        title: 'Tên tùy chọn',
                        key: 'name',
                        render: (_, r) => (
                          <Space>
                            {r.hexColor && (
                              <span
                                aria-hidden="true"
                                style={{
                                  display: 'inline-block',
                                  width: 14,
                                  height: 14,
                                  borderRadius: 3,
                                  background: r.hexColor,
                                  border: '1px solid #666',
                                }}
                              />
                            )}
                            <span>{r.name}</span>
                          </Space>
                        ),
                      },
                      { title: 'Hoàn thiện', dataIndex: 'paintFinish', render: (v) => v || '—' },
                      { title: 'Chênh lệch giá', dataIndex: 'priceDelta', className: 'admin-mono-nowrap', align: 'right', render: fmtVnd },
                      { title: 'Trạng thái', dataIndex: 'isActive', render: (a: boolean) => <Tag color={a ? 'green' : 'default'}>{a ? 'Hoạt động' : 'Ẩn'}</Tag> },
                      {
                        title: 'Thao tác',
                        width: 155,
                        render: (_, r) => (
                          <Space size="small">
                            {canUpdate && (
                              <Button
                                size="small"
                                icon={<EditOutlined aria-hidden="true" />}
                                onClick={() => {
                                  setEditingOpt(r);
                                  optForm.setFieldsValue({
                                    name: r.name,
                                    description: r.description ?? '',
                                    hexColor: r.hexColor ?? '',
                                    paintFinish: r.paintFinish ?? undefined,
                                    roughness: r.roughness,
                                    metalness: r.metalness,
                                    clearcoat: r.clearcoat,
                                    clearcoatRoughness: r.clearcoatRoughness,
                                    defaultPriceDelta: r.priceDelta,
                                    isDefault: r.isDefault,
                                    displayOrder: r.displayOrder,
                                    isActive: r.isActive,
                                  });
                                  setOptDrawer(true);
                                }}
                              >
                                Sửa
                              </Button>
                            )}
                            {canDelete && (
                              <Popconfirm
                                title={`Xóa tùy chọn ${r.code}?`}
                                okText="Xóa"
                                cancelText="Hủy"
                                onConfirm={() => delOptMut.mutate({ id: r.id, code: r.code })}
                              >
                                <Button size="small" danger icon={<DeleteOutlined aria-hidden="true" />}>
                                  Xóa
                                </Button>
                              </Popconfirm>
                            )}
                          </Space>
                        ),
                      },
                    ]}
                  />
                </>
              ),
            },
            {
              key: 'rules',
              label: `Quy tắc tương thích (${query.data?.rules.length ?? 0})`,
              children: (
                <>
                  <AdminActionFeedbackBanner notice={ruleRecent.notice} onDismiss={ruleRecent.clearUpdated} />
                  <AdminFilterBar
                    searchValue={ruleSearch}
                    onSearchChange={setRuleSearch}
                    searchPlaceholder="Tìm theo mã tùy chọn hoặc nội dung quy tắc…"
                    activeFilters={ruleActiveFilters}
                    hasActiveFilters={ruleActiveFilters.length > 0}
                    onResetFilters={() => setRuleSearch('')}
                    resultSummary={`${filteredRules.length} / ${query.data?.rules.length ?? 0} quy tắc`}
                  />
                  <Table
                    rowKey="id"
                    size="middle"
                    loading={query.isPending}
                    dataSource={filteredRules}
                    rowClassName={ruleRecent.rowClassName}
                    scroll={{ x: 'max-content' }}
                    pagination={{ pageSize: 12, showSizeChanger: false }}
                    locale={{
                      emptyText: <AdminEmptyState description="Chưa có quy tắc tương thích phù hợp." />,
                    }}
                    columns={[
                      {
                        title: 'Tùy chọn nguồn',
                        key: 'src',
                        render: (_, r) => (
                          <div className="admin-code-cell">
                            <span><code className="admin-mono">{r.sourceOptionCode}</code> · {r.sourceOptionName}</span>
                            <AdminUpdatedBadge active={ruleRecent.isUpdated(r.id)} />
                          </div>
                        ),
                      },
                      {
                        title: 'Loại quy tắc',
                        dataIndex: 'ruleType',
                        render: (t: string) => <Tag color={t === 'Conflicts' ? 'red' : t === 'Requires' ? 'gold' : 'cyan'}>{t}</Tag>,
                      },
                      { title: 'Tùy chọn đích', key: 'tgt', render: (_, r) => <><code className="admin-mono">{r.targetOptionCode}</code> · {r.targetOptionName}</> },
                      { title: 'Thông báo hiển thị', dataIndex: 'message' },
                      {
                        title: 'Xóa',
                        width: 80,
                        render: (_, r) =>
                          canDelete ? (
                            <Popconfirm
                              title="Vô hiệu hóa quy tắc này?"
                              okText="Xóa"
                              cancelText="Hủy"
                              onConfirm={() => delRuleMut.mutate({ id: r.id, label: `${r.sourceOptionCode} → ${r.targetOptionCode}` })}
                            >
                              <Button size="small" danger icon={<DeleteOutlined aria-hidden="true" />} aria-label="Xóa quy tắc" />
                            </Popconfirm>
                          ) : null,
                      },
                    ]}
                  />
                </>
              ),
            },
          ]}
        />
      </Card>

      <Drawer title={editingOpt ? `Sửa tùy chọn ${editingOpt.code}` : 'Thêm tùy chọn mới'} size={460} open={optDrawer} onClose={() => setOptDrawer(false)}>
        <Form className="admin-drawer-form" form={optForm} layout="vertical" onFinish={(v) => saveOptMut.mutate(v)}>
          {!editingOpt && (
            <>
              <Form.Item name="optionGroupId" label="Nhóm tùy chọn" rules={[{ required: true }]}>
                <Select options={(query.data?.groups ?? []).map((g) => ({ value: g.id, label: `${g.name} (${g.code})` }))} />
              </Form.Item>
              <Form.Item name="code" label="Mã tùy chọn" rules={[{ required: true }]}><Input placeholder="PAINT_RACING_YELLOW" /></Form.Item>
              <Form.Item name="subCategory" label="Phân loại phụ" rules={[{ required: true }]}><Input placeholder="Paint / RimDesign / Leather / Package" /></Form.Item>
            </>
          )}
          <Form.Item name="name" label="Tên hiển thị" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="defaultPriceDelta" label="Giá cộng thêm (VNĐ)" rules={[{ required: true }]}><InputNumber min={0} step={5_000_000} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="hexColor" label="Mã màu Hex (nếu có)"><Input placeholder="#D71920" /></Form.Item>
          <Form.Item name="paintFinish" label="Loại hoàn thiện PBR">
            <Select allowClear options={['Glossy', 'Metallic', 'Matte', 'Pearl'].map((v) => ({ value: v, label: v }))} />
          </Form.Item>
          <Space style={{ width: '100%' }} size="middle">
            <Form.Item name="roughness" label="Roughness (0-1)"><InputNumber min={0} max={1} step={0.05} /></Form.Item>
            <Form.Item name="metalness" label="Metalness (0-1)"><InputNumber min={0} max={1} step={0.05} /></Form.Item>
            <Form.Item name="clearcoat" label="Clearcoat (0-1)"><InputNumber min={0} max={1} step={0.05} /></Form.Item>
          </Space>
          <Form.Item name="isActive" label="Đang hoạt động" valuePropName="checked"><Switch /></Form.Item>
          <Button type="primary" htmlType="submit" loading={saveOptMut.isPending} block>Lưu tùy chọn</Button>
        </Form>
      </Drawer>

      <Drawer title="Thêm quy tắc tương thích" size={440} open={ruleDrawer} onClose={() => setRuleDrawer(false)}>
        <Form className="admin-drawer-form" form={ruleForm} layout="vertical" onFinish={(v) => addRuleMut.mutate(v)}>
          <Form.Item name="sourceOptionId" label="Tùy chọn nguồn" rules={[{ required: true }]}>
            <Select showSearch optionFilterProp="label" options={(query.data?.options ?? []).map((o) => ({ value: o.id, label: `${o.code} — ${o.name}` }))} />
          </Form.Item>
          <Form.Item name="ruleType" label="Quan hệ" rules={[{ required: true }]}>
            <Select options={[{ value: 'Requires', label: 'Requires (Yêu cầu)' }, { value: 'Conflicts', label: 'Conflicts (Xung đột)' }, { value: 'Includes', label: 'Includes (Bao gồm miễn phí)' }]} />
          </Form.Item>
          <Form.Item name="targetOptionId" label="Tùy chọn đích" rules={[{ required: true }]}>
            <Select showSearch optionFilterProp="label" options={(query.data?.options ?? []).map((o) => ({ value: o.id, label: `${o.code} — ${o.name}` }))} />
          </Form.Item>
          <Form.Item name="message" label="Thông báo cho khách hàng" rules={[{ required: true }]}>
            <Input.TextArea rows={2} placeholder="Ví dụ: Phanh gốm carbon yêu cầu mâm 21 inch." />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={addRuleMut.isPending} block>Tạo quy tắc</Button>
        </Form>
      </Drawer>
    </AdminViewFrame>
  );
}
