'use client';

import { useMemo, useState } from 'react';
import { DeleteOutlined, DownloadOutlined, EditOutlined, PlusOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  App,
  Button,
  Card,
  Checkbox,
  Drawer,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Select,
  Skeleton,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
} from 'antd';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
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
  createAdminUser,
  createArticle,
  createBanner,
  createPromotion,
  createRole,
  deleteArticle,
  deleteBanner,
  deletePromotion,
  extractAdminError,
  getAdminArticles,
  getAdminBanners,
  getAdminPromotions,
  getAdminUsers,
  getAuditLogs,
  getPermissions,
  getPublicShowrooms,
  getRoles,
  getSalesReportSummary,
  getSystemSettings,
  updateArticle,
  updateBanner,
  updatePromotion,
  updateRolePermissions,
  updateUserRoles,
  updateUserStatus,
  upsertSystemSetting,
  type AdminArticleDto,
  type AdminBannerDto,
  type AdminPromotionDto,
  type AdminRoleDto,
  type AdminUserDto,
} from '../services/adminApi';
import { useRecentlyUpdatedId } from '../theme/adminMotion';
import { adminColors } from '../theme/auto360AdminTheme';

const fmtVnd = (n: number) => `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;
const fmtDate = (iso: string) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));

const REPORT_ORDER_STATUS_META: Record<string, { color: string; label: string }> = {
  PendingDeposit: { color: 'gold', label: 'Chờ đặt cọc' },
  DepositPaid: { color: 'cyan', label: 'Đã đặt cọc' },
  Processing: { color: 'blue', label: 'Đang xử lý' },
  Preparing: { color: 'geekblue', label: 'Chuẩn bị xe' },
  ReadyForDelivery: { color: 'purple', label: 'Sẵn sàng giao' },
  Delivered: { color: 'green', label: 'Đã bàn giao' },
  Cancelled: { color: 'red', label: 'Đã hủy' },
  Refunded: { color: 'magenta', label: 'Đã hoàn cọc' },
};

// ============================================================================
// 10. CMS & SYSTEM SETTINGS
// ============================================================================
export function CmsView() {
  const { access, hasPermission } = useAdminWorkspace();
  const { message } = App.useApp();
  const qc = useQueryClient();

  const articleRecent = useRecentlyUpdatedId();
  const promoRecent = useRecentlyUpdatedId();
  const bannerRecent = useRecentlyUpdatedId();
  const settingRecent = useRecentlyUpdatedId();

  const canCms = hasPermission('cms.manage');
  const canSystem = hasPermission('system.manage');

  const [articleSearch, setArticleSearch] = useState('');
  const [promoSearch, setPromoSearch] = useState('');
  const [bannerModal, setBannerModal] = useState<{ open: boolean; editing: AdminBannerDto | null }>({ open: false, editing: null });
  const [articleModal, setArticleModal] = useState<{ open: boolean; editing: AdminArticleDto | null }>({ open: false, editing: null });
  const [promoModal, setPromoModal] = useState<{ open: boolean; editing: AdminPromotionDto | null }>({ open: false, editing: null });
  const [bannerForm] = Form.useForm();
  const [articleForm] = Form.useForm();
  const [promoForm] = Form.useForm();

  const bannersQ = useQuery({ queryKey: ['admin', 'cms-banners'], queryFn: () => getAdminBanners(access.accessToken), enabled: canCms });
  const articlesQ = useQuery({ queryKey: ['admin', 'cms-articles'], queryFn: () => getAdminArticles(access.accessToken), enabled: canCms });
  const promosQ = useQuery({ queryKey: ['admin', 'cms-promos'], queryFn: () => getAdminPromotions(access.accessToken), enabled: canCms });
  const settingsQ = useQuery({ queryKey: ['admin', 'cms-settings'], queryFn: () => getSystemSettings(access.accessToken), enabled: canSystem });

  const saveBannerMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      bannerModal.editing ? updateBanner(access.accessToken, bannerModal.editing.id, v) : createBanner(access.accessToken, v),
    onSuccess: (saved) => {
      const wasEdit = Boolean(bannerModal.editing);
      message.success('Đã lưu Banner.');
      bannerRecent.markUpdated(
        saved?.id ?? bannerModal.editing?.id ?? null,
        saved?.title ?? bannerModal.editing?.title ?? 'Banner',
        wasEdit ? 'Đã cập nhật Banner' : 'Đã thêm Banner mới',
      );
      setBannerModal({ open: false, editing: null });
      void qc.invalidateQueries({ queryKey: ['admin', 'cms-banners'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });
  const delBannerMut = useMutation({
    mutationFn: ({ id }: { id: string; title: string }) => deleteBanner(access.accessToken, id),
    onSuccess: (_res, vars) => {
      message.success('Đã xóa Banner.');
      bannerRecent.markUpdated(null, vars.title, 'Đã xóa Banner', 'warning');
      void qc.invalidateQueries({ queryKey: ['admin', 'cms-banners'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const saveArticleMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      articleModal.editing ? updateArticle(access.accessToken, articleModal.editing.id, v) : createArticle(access.accessToken, v),
    onSuccess: (saved) => {
      const wasEdit = Boolean(articleModal.editing);
      message.success('Đã lưu bài viết (HTML đã tự động lọc XSS ở máy chủ).');
      articleRecent.markUpdated(
        saved?.id ?? articleModal.editing?.id ?? null,
        saved?.title ?? articleModal.editing?.title ?? 'Bài viết',
        wasEdit ? 'Đã cập nhật bài viết (đã lọc XSS)' : 'Đã xuất bản bài viết mới',
      );
      setArticleModal({ open: false, editing: null });
      void qc.invalidateQueries({ queryKey: ['admin', 'cms-articles'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });
  const delArticleMut = useMutation({
    mutationFn: ({ id }: { id: string; title: string }) => deleteArticle(access.accessToken, id),
    onSuccess: (_res, vars) => {
      message.success('Đã xóa bài viết.');
      articleRecent.markUpdated(null, vars.title, 'Đã xóa bài viết', 'warning');
      void qc.invalidateQueries({ queryKey: ['admin', 'cms-articles'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const savePromoMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      promoModal.editing ? updatePromotion(access.accessToken, promoModal.editing.id, v) : createPromotion(access.accessToken, v),
    onSuccess: (saved) => {
      const wasEdit = Boolean(promoModal.editing);
      message.success('Đã lưu chương trình ưu đãi.');
      promoRecent.markUpdated(
        saved?.id ?? promoModal.editing?.id ?? null,
        saved?.code ?? promoModal.editing?.code ?? 'Ưu đãi',
        wasEdit ? 'Đã cập nhật chương trình ưu đãi' : 'Đã tạo chương trình ưu đãi mới',
      );
      setPromoModal({ open: false, editing: null });
      void qc.invalidateQueries({ queryKey: ['admin', 'cms-promos'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });
  const delPromoMut = useMutation({
    mutationFn: ({ id }: { id: string; code: string }) => deletePromotion(access.accessToken, id),
    onSuccess: (_res, vars) => {
      message.success('Đã xóa ưu đãi.');
      promoRecent.markUpdated(null, vars.code, 'Đã xóa chương trình ưu đãi', 'warning');
      void qc.invalidateQueries({ queryKey: ['admin', 'cms-promos'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const saveSettingMut = useMutation({
    mutationFn: ({ key, value, groupName, isPublic }: { key: string; value: string; groupName: string; isPublic: boolean }) =>
      upsertSystemSetting(access.accessToken, key, { value, groupName, isPublic }),
    onSuccess: (_saved, vars) => {
      message.success('Đã lưu tham số hệ thống.');
      settingRecent.markUpdated(vars.key, vars.key, 'Đã lưu giá trị tham số hệ thống');
      void qc.invalidateQueries({ queryKey: ['admin', 'cms-settings'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const filteredArticles = useMemo(() => {
    const q = articleSearch.trim().toLowerCase();
    return (articlesQ.data ?? []).filter(
      (a) => !q || a.title.toLowerCase().includes(q) || a.slug.toLowerCase().includes(q) || a.category.toLowerCase().includes(q),
    );
  }, [articlesQ.data, articleSearch]);

  const filteredPromos = useMemo(() => {
    const q = promoSearch.trim().toLowerCase();
    return (promosQ.data ?? []).filter(
      (p) => !q || p.code.toLowerCase().includes(q) || p.title.toLowerCase().includes(q),
    );
  }, [promosQ.data, promoSearch]);

  const articleFilters: AdminActiveFilterChip[] = useMemo(
    () => (articleSearch.trim() ? [{ key: 'search', label: 'Từ khóa', value: articleSearch.trim(), onRemove: () => setArticleSearch('') }] : []),
    [articleSearch],
  );
  const promoFilters: AdminActiveFilterChip[] = useMemo(
    () => (promoSearch.trim() ? [{ key: 'search', label: 'Từ khóa', value: promoSearch.trim(), onRemove: () => setPromoSearch('') }] : []),
    [promoSearch],
  );

  const anyError = bannersQ.isError || articlesQ.isError || promosQ.isError || settingsQ.isError;
  const refreshing = bannersQ.isFetching || articlesQ.isFetching || promosQ.isFetching || settingsQ.isFetching;

  const refreshAll = () => {
    if (canCms) {
      void bannersQ.refetch();
      void articlesQ.refetch();
      void promosQ.refetch();
    }
    if (canSystem) void settingsQ.refetch();
  };

  return (
    <AdminViewFrame>
      <AdminPageHeader
        title="Nội dung CMS & cấu hình hệ thống"
        description="Quản lý Banner nổi bật, Tin tức, Chương trình ưu đãi (lọc XSS phía máy chủ) và tham số vận hành."
        onRefresh={refreshAll}
        refreshing={refreshing}
      />

      {anyError && (
        <AdminQueryError
          title="Một số dữ liệu CMS / tham số hệ thống không tải được."
          onRetry={refreshAll}
          retrying={refreshing}
        />
      )}

      <Card className="admin-table-card">
        <Tabs
          items={[
            ...(canCms
              ? [
                  {
                    key: 'articles',
                    label: `Bài viết (${articlesQ.data?.length ?? 0})`,
                    children: (
                      <>
                        <AdminActionFeedbackBanner notice={articleRecent.notice} onDismiss={articleRecent.clearUpdated} />
                        <AdminFilterBar
                          searchValue={articleSearch}
                          onSearchChange={setArticleSearch}
                          searchPlaceholder="Tìm tiêu đề, slug hoặc chuyên mục…"
                          activeFilters={articleFilters}
                          hasActiveFilters={articleFilters.length > 0}
                          onResetFilters={() => setArticleSearch('')}
                          resultSummary={`${filteredArticles.length} bài viết`}
                          rightSlot={
                            <Button
                              type="primary"
                              icon={<PlusOutlined aria-hidden="true" />}
                              onClick={() => {
                                articleForm.setFieldsValue({ category: 'News', status: 'Published', isFeatured: false, contentHtml: '<p>Nội dung bài viết...</p>' });
                                setArticleModal({ open: true, editing: null });
                              }}
                            >
                              Viết bài mới
                            </Button>
                          }
                        />
                        <Table
                          rowKey="id"
                          size="middle"
                          loading={articlesQ.isPending}
                          dataSource={filteredArticles}
                          rowClassName={articleRecent.rowClassName}
                          scroll={{ x: 'max-content' }}
                          pagination={{ pageSize: 10, showSizeChanger: false }}
                          locale={{ emptyText: <AdminEmptyState description="Chưa có bài viết phù hợp." /> }}
                          columns={[
                            {
                              title: 'Tiêu đề',
                              dataIndex: 'title',
                              render: (v, r) => (
                                <div>
                                  <div className="admin-code-cell">
                                    <strong>{v}</strong>
                                    <AdminUpdatedBadge active={articleRecent.isUpdated(r.id)} />
                                  </div>
                                  <div className="admin-cell-sub admin-mono">{r.slug}</div>
                                </div>
                              ),
                            },
                            { title: 'Chuyên mục', dataIndex: 'category', render: (c) => <Tag>{c}</Tag> },
                            { title: 'Trạng thái', dataIndex: 'status', render: (s) => <Tag color={s === 'Published' ? 'green' : 'gold'}>{s}</Tag> },
                            { title: 'Tác giả', dataIndex: 'authorName' },
                            {
                              title: 'Thao tác',
                              width: 135,
                              render: (_, r) => (
                                <Space size="small">
                                  <Button size="small" icon={<EditOutlined aria-hidden="true" />} onClick={() => { articleForm.setFieldsValue(r); setArticleModal({ open: true, editing: r }); }}>Sửa</Button>
                                  <Popconfirm title="Xóa bài viết này?" okText="Xóa" cancelText="Hủy" onConfirm={() => delArticleMut.mutate({ id: r.id, title: r.title })}>
                                    <Button size="small" danger icon={<DeleteOutlined aria-hidden="true" />} aria-label={`Xóa ${r.title}`} />
                                  </Popconfirm>
                                </Space>
                              ),
                            },
                          ]}
                        />
                      </>
                    ),
                  },
                  {
                    key: 'promotions',
                    label: `Khuyến mãi (${promosQ.data?.length ?? 0})`,
                    children: (
                      <>
                        <AdminActionFeedbackBanner notice={promoRecent.notice} onDismiss={promoRecent.clearUpdated} />
                        <AdminFilterBar
                          searchValue={promoSearch}
                          onSearchChange={setPromoSearch}
                          searchPlaceholder="Tìm theo mã hoặc tên chương trình…"
                          activeFilters={promoFilters}
                          hasActiveFilters={promoFilters.length > 0}
                          onResetFilters={() => setPromoSearch('')}
                          resultSummary={`${filteredPromos.length} chương trình`}
                          rightSlot={
                            <Button
                              type="primary"
                              icon={<PlusOutlined aria-hidden="true" />}
                              onClick={() => {
                                promoForm.setFieldsValue({ status: 'Published', termsHtml: '<p>Áp dụng tại toàn hệ thống showroom AUTO360.</p>' });
                                setPromoModal({ open: true, editing: null });
                              }}
                            >
                              Thêm ưu đãi
                            </Button>
                          }
                        />
                        <Table
                          rowKey="id"
                          size="middle"
                          loading={promosQ.isPending}
                          dataSource={filteredPromos}
                          rowClassName={promoRecent.rowClassName}
                          scroll={{ x: 'max-content' }}
                          pagination={{ pageSize: 10, showSizeChanger: false }}
                          locale={{ emptyText: <AdminEmptyState description="Chưa có chương trình ưu đãi." /> }}
                          columns={[
                            {
                              title: 'Mã',
                              dataIndex: 'code',
                              className: 'admin-mono-nowrap',
                              render: (v, r) => (
                                <div className="admin-code-cell">
                                  <strong>{v}</strong>
                                  <AdminUpdatedBadge active={promoRecent.isUpdated(r.id)} />
                                </div>
                              ),
                            },
                            { title: 'Chương trình', dataIndex: 'title' },
                            { title: 'Nhãn ưu đãi', dataIndex: 'discountLabel', render: (v) => <Tag color="red">{v}</Tag> },
                            { title: 'Trạng thái', dataIndex: 'status', render: (s) => <Tag color={s === 'Published' ? 'green' : 'default'}>{s}</Tag> },
                            {
                              title: 'Thao tác',
                              width: 135,
                              render: (_, r) => (
                                <Space size="small">
                                  <Button size="small" icon={<EditOutlined aria-hidden="true" />} onClick={() => { promoForm.setFieldsValue(r); setPromoModal({ open: true, editing: r }); }}>Sửa</Button>
                                  <Popconfirm title="Xóa ưu đãi này?" okText="Xóa" cancelText="Hủy" onConfirm={() => delPromoMut.mutate({ id: r.id, code: r.code })}>
                                    <Button size="small" danger icon={<DeleteOutlined aria-hidden="true" />} aria-label={`Xóa ${r.code}`} />
                                  </Popconfirm>
                                </Space>
                              ),
                            },
                          ]}
                        />
                      </>
                    ),
                  },
                  {
                    key: 'banners',
                    label: `Banner (${bannersQ.data?.length ?? 0})`,
                    children: (
                      <>
                        <AdminActionFeedbackBanner notice={bannerRecent.notice} onDismiss={bannerRecent.clearUpdated} />
                        <div className="admin-page-toolbar">
                          <span className="admin-filter-count admin-mono">
                            {bannersQ.data?.length ?? 0} banner
                          </span>
                          <Button
                            type="primary"
                            icon={<PlusOutlined aria-hidden="true" />}
                            onClick={() => {
                              bannerForm.setFieldsValue({ placement: 'HomeSpotlight', displayOrder: 10, isActive: true, imageUrl: '/storage/images/poc-coupe-fallback.svg' });
                              setBannerModal({ open: true, editing: null });
                            }}
                          >
                            Thêm Banner
                          </Button>
                        </div>
                        <Table
                          rowKey="id"
                          size="middle"
                          loading={bannersQ.isPending}
                          dataSource={bannersQ.data ?? []}
                          rowClassName={bannerRecent.rowClassName}
                          scroll={{ x: 'max-content' }}
                          locale={{ emptyText: <AdminEmptyState description="Chưa có Banner nào." /> }}
                          columns={[
                            {
                              title: 'Tiêu đề',
                              dataIndex: 'title',
                              render: (v, r) => (
                                <div className="admin-code-cell">
                                  <strong>{v}</strong>
                                  <AdminUpdatedBadge active={bannerRecent.isUpdated(r.id)} />
                                </div>
                              ),
                            },
                            { title: 'Vị trí', dataIndex: 'placement', render: (v) => <Tag>{v}</Tag> },
                            { title: 'CTA', key: 'cta', render: (_, r) => r.ctaLabel ? `${r.ctaLabel} (${r.ctaUrl || ''})` : '—' },
                            { title: 'Hiển thị', dataIndex: 'isActive', render: (a: boolean) => <Tag color={a ? 'green' : 'default'}>{a ? 'Bật' : 'Tắt'}</Tag> },
                            {
                              title: 'Thao tác',
                              width: 135,
                              render: (_, r) => (
                                <Space size="small">
                                  <Button size="small" icon={<EditOutlined aria-hidden="true" />} onClick={() => { bannerForm.setFieldsValue(r); setBannerModal({ open: true, editing: r }); }}>Sửa</Button>
                                  <Popconfirm title="Xóa Banner này?" okText="Xóa" cancelText="Hủy" onConfirm={() => delBannerMut.mutate({ id: r.id, title: r.title })}>
                                    <Button size="small" danger icon={<DeleteOutlined aria-hidden="true" />} aria-label={`Xóa ${r.title}`} />
                                  </Popconfirm>
                                </Space>
                              ),
                            },
                          ]}
                        />
                      </>
                    ),
                  },
                ]
              : []),
            ...(canSystem
              ? [
                  {
                    key: 'settings',
                    label: `Tham số hệ thống (${settingsQ.data?.length ?? 0})`,
                    children: (
                      <>
                        <AdminActionFeedbackBanner notice={settingRecent.notice} onDismiss={settingRecent.clearUpdated} />
                        <Table
                          rowKey="key"
                          size="middle"
                          loading={settingsQ.isPending}
                          dataSource={settingsQ.data ?? []}
                          rowClassName={settingRecent.rowClassName}
                          scroll={{ x: 'max-content' }}
                          pagination={false}
                          locale={{ emptyText: <AdminEmptyState description="Chưa có tham số hệ thống." /> }}
                          columns={[
                            {
                              title: 'Khóa',
                              dataIndex: 'key',
                              className: 'admin-mono-nowrap',
                              render: (v, r) => (
                                <div className="admin-code-cell">
                                  <strong>{v}</strong>
                                  <AdminUpdatedBadge active={settingRecent.isUpdated(r.key)} />
                                </div>
                              ),
                            },
                            { title: 'Nhóm', dataIndex: 'groupName', render: (g) => <Tag>{g}</Tag> },
                            { title: 'Mô tả', dataIndex: 'description' },
                            {
                              title: 'Giá trị',
                              dataIndex: 'value',
                              render: (val: string, r) => (
                                <Input
                                  aria-label={`Giá trị cho ${r.key}`}
                                  defaultValue={val}
                                  style={{ minWidth: 220 }}
                                  onPressEnter={(e) => {
                                    const next = (e.target as HTMLInputElement).value;
                                    if (next !== val) saveSettingMut.mutate({ key: r.key, value: next, groupName: r.groupName, isPublic: r.isPublic });
                                  }}
                                  onBlur={(e) => {
                                    if (e.target.value !== val) saveSettingMut.mutate({ key: r.key, value: e.target.value, groupName: r.groupName, isPublic: r.isPublic });
                                  }}
                                />
                              ),
                            },
                            { title: 'Phạm vi', dataIndex: 'isPublic', render: (p: boolean) => <Tag color={p ? 'cyan' : 'default'}>{p ? 'Công khai' : 'Nội bộ'}</Tag> },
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

      <Drawer title={articleModal.editing ? 'Sửa bài viết' : 'Viết bài mới'} size={520} open={articleModal.open} onClose={() => setArticleModal({ open: false, editing: null })}>
        <Form className="admin-drawer-form" form={articleForm} layout="vertical" onFinish={(v) => saveArticleMut.mutate(v)}>
          <Form.Item name="title" label="Tiêu đề" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="category" label="Chuyên mục"><Select options={['News', 'Review', 'Event', 'Guide'].map((v) => ({ value: v, label: v }))} /></Form.Item>
          <Form.Item name="summary" label="Tóm tắt" rules={[{ required: true }]}><Input.TextArea rows={2} /></Form.Item>
          <Form.Item name="contentHtml" label="Nội dung HTML (tự động lọc XSS an toàn)" rules={[{ required: true }]}><Input.TextArea rows={6} /></Form.Item>
          <Form.Item name="status" label="Trạng thái"><Select options={['Draft', 'Published', 'Archived'].map((v) => ({ value: v, label: v }))} /></Form.Item>
          <Form.Item name="isFeatured" label="Bài viết nổi bật" valuePropName="checked"><Switch /></Form.Item>
          <Button type="primary" htmlType="submit" loading={saveArticleMut.isPending} block>Lưu bài viết</Button>
        </Form>
      </Drawer>

      <Drawer title={promoModal.editing ? 'Sửa ưu đãi' : 'Thêm chương trình ưu đãi'} size={500} open={promoModal.open} onClose={() => setPromoModal({ open: false, editing: null })}>
        <Form className="admin-drawer-form" form={promoForm} layout="vertical" onFinish={(v) => savePromoMut.mutate(v)}>
          <Form.Item name="code" label="Mã chương trình" rules={[{ required: true }]}><Input placeholder="SUMMER-2026" /></Form.Item>
          <Form.Item name="title" label="Tiêu đề" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="discountLabel" label="Nhãn ưu đãi nổi bật" rules={[{ required: true }]}><Input placeholder="Tặng 100% phí trước bạ" /></Form.Item>
          <Form.Item name="summary" label="Mô tả ngắn" rules={[{ required: true }]}><Input.TextArea rows={2} /></Form.Item>
          <Form.Item name="termsHtml" label="Điều khoản áp dụng (HTML an toàn)"><Input.TextArea rows={4} /></Form.Item>
          <Form.Item name="applicableBrandSlug" label="Áp dụng cho hãng (để trống = tất cả)"><Input placeholder="porsche" /></Form.Item>
          <Form.Item name="status" label="Trạng thái"><Select options={['Draft', 'Published', 'Expired'].map((v) => ({ value: v, label: v }))} /></Form.Item>
          <Button type="primary" htmlType="submit" loading={savePromoMut.isPending} block>Lưu chương trình</Button>
        </Form>
      </Drawer>

      <Drawer title={bannerModal.editing ? 'Sửa Banner' : 'Thêm Banner'} size={460} open={bannerModal.open} onClose={() => setBannerModal({ open: false, editing: null })}>
        <Form className="admin-drawer-form" form={bannerForm} layout="vertical" onFinish={(v) => saveBannerMut.mutate(v)}>
          <Form.Item name="title" label="Tiêu đề" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="subtitle" label="Mô tả phụ"><Input.TextArea rows={2} /></Form.Item>
          <Form.Item name="badgeText" label="Nhãn nhỏ (Badge)"><Input /></Form.Item>
          <Form.Item name="imageUrl" label="Đường dẫn ảnh" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="ctaLabel" label="Nhãn nút CTA"><Input /></Form.Item>
          <Form.Item name="ctaUrl" label="Đường dẫn CTA"><Input placeholder="/test-drive" /></Form.Item>
          <Form.Item name="placement" label="Vị trí hiển thị"><Select options={['HomeHero', 'HomeSpotlight', 'CatalogTop'].map((v) => ({ value: v, label: v }))} /></Form.Item>
          <Form.Item name="displayOrder" label="Thứ tự"><InputNumber min={0} max={999} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="isActive" label="Hiển thị" valuePropName="checked"><Switch /></Form.Item>
          <Button type="primary" htmlType="submit" loading={saveBannerMut.isPending} block>Lưu Banner</Button>
        </Form>
      </Drawer>
    </AdminViewFrame>
  );
}

// ============================================================================
// 11. REPORTS & KPI ANALYTICS
// ============================================================================
export function ReportsView() {
  const { access, hasPermission } = useAdminWorkspace();
  const exportRecent = useRecentlyUpdatedId();
  const canExport = hasPermission('report.export');

  const query = useQuery({
    queryKey: ['admin', 'sales-report'],
    queryFn: () => getSalesReportSummary(access.accessToken),
  });

  function exportCsv() {
    if (!query.data) return;
    const filename = `auto360-report-${new Date().toISOString().slice(0, 10)}.csv`;
    const rows = [
      ['Chi nhanh', 'So don hang', 'Gia tri don hang (VND)'],
      ...query.data.byShowroom.map((s) => [s.showroomName, String(s.orders), String(s.value)]),
    ];
    const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    exportRecent.markUpdated(null, filename, 'Đã xuất báo cáo doanh số CSV thành công', 'info');
  }

  return (
    <AdminViewFrame>
      <AdminPageHeader
        title="Báo cáo KPI & doanh số"
        description="Thống kê tổng hợp đơn hàng, tiền cọc đã thu, hiệu suất chi nhánh và phân bổ trạng thái."
        onRefresh={() => void query.refetch()}
        refreshing={query.isFetching}
        actions={
          canExport ? (
            <Button type="primary" icon={<DownloadOutlined aria-hidden="true" />} onClick={exportCsv} disabled={!query.data}>
              Xuất CSV
            </Button>
          ) : undefined
        }
      />

      {query.isError && (
        <AdminQueryError
          title={extractAdminError(query.error, 'Không tải được báo cáo KPI.')}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      )}

      <AdminActionFeedbackBanner notice={exportRecent.notice} onDismiss={exportRecent.clearUpdated} />

      <div className="admin-metrics" style={{ marginBottom: 20 }}>
        <Card className="admin-metric">
          <h3>Tổng đơn hàng</h3>
          <div className="admin-metric-value">{query.isPending ? <Skeleton.Input active size="small" /> : query.data?.totalOrders ?? 0}</div>
        </Card>
        <Card className="admin-metric">
          <h3>Đơn hiệu lực</h3>
          <div className="admin-metric-value">{query.isPending ? <Skeleton.Input active size="small" /> : query.data?.activeOrders ?? 0}</div>
        </Card>
        <Card className="admin-metric">
          <h3>Báo giá đã tạo</h3>
          <div className="admin-metric-value">{query.isPending ? <Skeleton.Input active size="small" /> : query.data?.totalQuotations ?? 0}</div>
        </Card>
        <Card className="admin-metric">
          <h3>Tiền cọc đã thu</h3>
          <div className="admin-metric-value" style={{ fontSize: 22 }}>
            {query.isPending ? <Skeleton.Input active size="small" /> : fmtVnd(query.data?.totalDepositCollected ?? 0)}
          </div>
        </Card>
      </div>

      <div className="admin-data-grid">
        <Card title="Đơn hàng theo chi nhánh showroom">
          {query.data?.byShowroom.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={query.data.byShowroom}>
                <CartesianGrid stroke={adminColors.border} strokeDasharray="3 4" />
                <XAxis dataKey="showroomCode" tick={{ fill: adminColors.text, fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fill: adminColors.muted, fontSize: 11 }} />
                <Tooltip contentStyle={{ background: adminColors.panel, borderColor: adminColors.border, borderRadius: 6, color: adminColors.text }} />
                <Bar dataKey="orders" name="Số đơn hàng" fill={adminColors.red} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <AdminEmptyState description="Chưa có dữ liệu đơn hàng theo showroom." />
          )}
        </Card>

        <Card title="Phân bổ theo trạng thái đơn">
          <Table
            rowKey="status"
            size="small"
            pagination={false}
            loading={query.isPending}
            dataSource={query.data?.byStatus ?? []}
            locale={{ emptyText: <AdminEmptyState description="Chưa có dữ liệu phân bổ trạng thái." /> }}
            columns={[
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                render: (s: string) => {
                  const meta = REPORT_ORDER_STATUS_META[s] ?? { color: 'default', label: s };
                  return <Tag color={meta.color} style={{ margin: 0 }}>{meta.label}</Tag>;
                },
              },
              { title: 'Số lượng', dataIndex: 'count', className: 'admin-mono-nowrap', align: 'right' },
              { title: 'Tổng giá trị', dataIndex: 'value', className: 'admin-mono-nowrap', align: 'right', render: fmtVnd },
            ]}
          />
        </Card>
      </div>
    </AdminViewFrame>
  );
}

// ============================================================================
// 12. USERS, DYNAMIC RBAC ROLES & AUDIT LOGS
// ============================================================================
export function RolesAndUsersView() {
  const { access, hasPermission } = useAdminWorkspace();
  const { message } = App.useApp();
  const qc = useQueryClient();

  const userRecent = useRecentlyUpdatedId();
  const roleRecent = useRecentlyUpdatedId();

  const canUser = hasPermission('user.manage');
  const canRole = hasPermission('role.manage');
  const canPerm = hasPermission('permission.manage');
  const canAudit = hasPermission('audit.view');

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string | undefined>(undefined);
  const [auditSearch, setAuditSearch] = useState('');

  const [userDrawer, setUserDrawer] = useState(false);
  const [roleEditUser, setRoleEditUser] = useState<AdminUserDto | null>(null);
  const [permRole, setPermRole] = useState<AdminRoleDto | null>(null);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [newRoleDrawer, setNewRoleDrawer] = useState(false);
  const [userForm] = Form.useForm();
  const [assignForm] = Form.useForm();
  const [newRoleForm] = Form.useForm();

  const usersQ = useQuery({ queryKey: ['admin', 'rbac-users'], queryFn: () => getAdminUsers(access.accessToken, { page: 1, pageSize: 100 }), enabled: canUser });
  const rolesQ = useQuery({ queryKey: ['admin', 'rbac-roles'], queryFn: () => getRoles(access.accessToken), enabled: canRole || canUser });
  const permsQ = useQuery({ queryKey: ['admin', 'rbac-perms'], queryFn: () => getPermissions(access.accessToken), enabled: canRole || canPerm });
  const auditQ = useQuery({ queryKey: ['admin', 'rbac-audit'], queryFn: () => getAuditLogs(access.accessToken, 1, 50), enabled: canAudit });
  const showroomsQ = useQuery({ queryKey: ['admin', 'public-showrooms'], queryFn: getPublicShowrooms });

  const createUserMut = useMutation({
    mutationFn: (v: Record<string, unknown>) => createAdminUser(access.accessToken, v),
    onSuccess: (created) => {
      message.success('Đã tạo tài khoản nhân sự & ghi nhật ký kiểm toán.');
      userRecent.markUpdated(created?.id ?? null, created?.email ?? 'Nhân sự mới', 'Đã tạo tài khoản & ghi AuditLogs');
      setUserDrawer(false);
      userForm.resetFields();
      void qc.invalidateQueries({ queryKey: ['admin', 'rbac-users'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const toggleStatusMut = useMutation({
    mutationFn: ({ id, isActive }: { id: string; email: string; isActive: boolean }) =>
      updateUserStatus(access.accessToken, id, isActive),
    onSuccess: (_res, vars) => {
      message.success('Đã cập nhật trạng thái tài khoản.');
      userRecent.markUpdated(
        vars.id,
        vars.email,
        vars.isActive ? 'Đã mở khóa tài khoản' : 'Đã khóa tài khoản',
        vars.isActive ? 'success' : 'warning',
      );
      void qc.invalidateQueries({ queryKey: ['admin', 'rbac-users'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const assignRolesMut = useMutation({
    mutationFn: (v: { id: string; email: string; roleNames: string[]; showroomIds?: string[] }) =>
      updateUserRoles(access.accessToken, v.id, v.roleNames, v.showroomIds),
    onSuccess: (updated, vars) => {
      message.success('Đã cập nhật vai trò & chi nhánh cho tài khoản.');
      userRecent.markUpdated(
        updated?.id ?? vars.id,
        vars.email,
        `Vai trò: ${vars.roleNames.join(', ')}`,
      );
      setRoleEditUser(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'rbac-users'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const saveRolePermsMut = useMutation({
    mutationFn: (v: { id: string; name: string; permissions: string[] }) =>
      updateRolePermissions(access.accessToken, v.id, v.permissions),
    onSuccess: (updated, vars) => {
      message.success(`Đã cập nhật ma trận quyền cho vai trò ${vars.name}.`);
      roleRecent.markUpdated(
        updated?.id ?? vars.id,
        vars.name,
        `Đã lưu ${vars.permissions.length} quyền hiệu lực`,
      );
      setPermRole(null);
      void qc.invalidateQueries({ queryKey: ['admin', 'rbac-roles'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const createRoleMut = useMutation({
    mutationFn: (v: { name: string; description?: string; permissionCodes: string[] }) =>
      createRole(access.accessToken, v),
    onSuccess: (created, vars) => {
      message.success('Đã tạo vai trò động mới.');
      roleRecent.markUpdated(
        created?.id ?? null,
        created?.name ?? vars.name,
        `Đã tạo vai trò với ${vars.permissionCodes.length} quyền`,
      );
      setNewRoleDrawer(false);
      newRoleForm.resetFields();
      void qc.invalidateQueries({ queryKey: ['admin', 'rbac-roles'] });
    },
    onError: (err) => message.error(extractAdminError(err)),
  });

  const groupedPerms = useMemo(
    () =>
      (permsQ.data ?? []).reduce<Record<string, Array<{ code: string; displayName: string }>>>((acc, p) => {
        (acc[p.module] ||= []).push({ code: p.code, displayName: p.displayName });
        return acc;
      }, {}),
    [permsQ.data],
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return (usersQ.data?.items ?? []).filter((u) => {
      if (roleFilter && !u.roles.includes(roleFilter)) return false;
      if (!q) return true;
      return u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    });
  }, [usersQ.data?.items, userSearch, roleFilter]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return (auditQ.data?.items ?? []).filter((a) => {
      if (!q) return true;
      return (
        a.action.toLowerCase().includes(q) ||
        (a.userEmail ?? '').toLowerCase().includes(q) ||
        a.entityName.toLowerCase().includes(q)
      );
    });
  }, [auditQ.data?.items, auditSearch]);

  const userActiveFilters: AdminActiveFilterChip[] = useMemo(() => {
    const chips: AdminActiveFilterChip[] = [];
    if (userSearch.trim()) {
      chips.push({ key: 'search', label: 'Từ khóa', value: userSearch.trim(), onRemove: () => setUserSearch('') });
    }
    if (roleFilter) {
      chips.push({ key: 'role', label: 'Vai trò', value: roleFilter, onRemove: () => setRoleFilter(undefined) });
    }
    return chips;
  }, [userSearch, roleFilter]);

  const auditActiveFilters: AdminActiveFilterChip[] = useMemo(
    () => (auditSearch.trim() ? [{ key: 'search', label: 'Từ khóa', value: auditSearch.trim(), onRemove: () => setAuditSearch('') }] : []),
    [auditSearch],
  );

  const anyError = usersQ.isError || rolesQ.isError || auditQ.isError;
  const refreshing = usersQ.isFetching || rolesQ.isFetching || auditQ.isFetching;

  const refreshAll = () => {
    if (canUser) void usersQ.refetch();
    if (canRole || canUser) void rolesQ.refetch();
    if (canAudit) void auditQ.refetch();
  };

  return (
    <AdminViewFrame>
      <AdminPageHeader
        title="Nhân sự, phân quyền RBAC & kiểm toán"
        description="Quản lý tài khoản, vai trò động, ma trận 37 quyền chuẩn, phạm vi showroom và nhật ký AuditLogs."
        onRefresh={refreshAll}
        refreshing={refreshing}
        actions={
          <>
            {canRole && (
              <Button icon={<SafetyCertificateOutlined aria-hidden="true" />} onClick={() => setNewRoleDrawer(true)}>
                Tạo vai trò
              </Button>
            )}
            {canUser && (
              <Button type="primary" icon={<PlusOutlined aria-hidden="true" />} onClick={() => setUserDrawer(true)}>
                Tạo tài khoản
              </Button>
            )}
          </>
        }
      />

      {anyError && (
        <AdminQueryError
          title="Không tải được đầy đủ dữ liệu phân quyền / kiểm toán."
          onRetry={refreshAll}
          retrying={refreshing}
        />
      )}

      <Card className="admin-table-card">
        <Tabs
          items={[
            ...(canUser
              ? [
                  {
                    key: 'users',
                    label: `Tài khoản (${usersQ.data?.totalCount ?? 0})`,
                    children: (
                      <>
                        <AdminActionFeedbackBanner notice={userRecent.notice} onDismiss={userRecent.clearUpdated} />
                        <AdminFilterBar
                          searchValue={userSearch}
                          onSearchChange={setUserSearch}
                          searchPlaceholder="Tìm theo họ tên hoặc email…"
                          activeFilters={userActiveFilters}
                          hasActiveFilters={userActiveFilters.length > 0}
                          onResetFilters={() => {
                            setUserSearch('');
                            setRoleFilter(undefined);
                          }}
                          resultSummary={`${filteredUsers.length} / ${usersQ.data?.items.length ?? 0} tài khoản`}
                          filters={
                            <Select
                              allowClear
                              aria-label="Lọc theo vai trò"
                              placeholder="Lọc theo vai trò"
                              style={{ width: 185 }}
                              value={roleFilter}
                              onChange={setRoleFilter}
                              options={(rolesQ.data ?? []).map((r) => ({ value: r.name, label: r.name }))}
                            />
                          }
                        />
                        <Table
                          rowKey="id"
                          size="middle"
                          loading={usersQ.isPending}
                          dataSource={filteredUsers}
                          rowClassName={userRecent.rowClassName}
                          scroll={{ x: 'max-content' }}
                          pagination={{ pageSize: 12, showSizeChanger: false }}
                          locale={{ emptyText: <AdminEmptyState description="Không tìm thấy tài khoản phù hợp." /> }}
                          columns={[
                            {
                              title: 'Họ tên / Email',
                              key: 'u',
                              render: (_, r) => (
                                <div>
                                  <div className="admin-code-cell">
                                    <strong>{r.fullName}</strong>
                                    <AdminUpdatedBadge active={userRecent.isUpdated(r.id)} />
                                  </div>
                                  <div className="admin-cell-sub">{r.email}</div>
                                </div>
                              ),
                            },
                            { title: 'Vai trò', dataIndex: 'roles', render: (roles: string[]) => <Space wrap>{roles.map((role) => <Tag key={role} color={role === 'SuperAdmin' ? 'red' : 'blue'}>{role}</Tag>)}</Space> },
                            { title: 'Chi nhánh', dataIndex: 'assignedShowroomIds', render: (ids: string[]) => ids.length ? `${ids.length} chi nhánh` : 'Toàn hệ thống' },
                            {
                              title: 'Kích hoạt',
                              dataIndex: 'isActive',
                              width: 110,
                              render: (a: boolean, r) => (
                                <Popconfirm
                                  title={a ? `Khóa tài khoản ${r.email}?` : `Mở khóa tài khoản ${r.email}?`}
                                  okText="Xác nhận"
                                  cancelText="Hủy"
                                  onConfirm={() => toggleStatusMut.mutate({ id: r.id, email: r.email, isActive: !a })}
                                >
                                  <Switch checked={a} aria-label={`Trạng thái kích hoạt ${r.email}`} />
                                </Popconfirm>
                              ),
                            },
                            {
                              title: 'Phân quyền',
                              width: 125,
                              render: (_, r) => (
                                <Button
                                  size="small"
                                  onClick={() => {
                                    setRoleEditUser(r);
                                    assignForm.setFieldsValue({ roleNames: r.roles, showroomIds: r.assignedShowroomIds });
                                  }}
                                >
                                  Gán vai trò
                                </Button>
                              ),
                            },
                          ]}
                        />
                      </>
                    ),
                  },
                ]
              : []),
            ...(canRole
              ? [
                  {
                    key: 'roles',
                    label: `Vai trò & Ma trận quyền (${rolesQ.data?.length ?? 0})`,
                    children: (
                      <>
                        <AdminActionFeedbackBanner notice={roleRecent.notice} onDismiss={roleRecent.clearUpdated} />
                        <Table
                          rowKey="id"
                          size="middle"
                          loading={rolesQ.isPending}
                          dataSource={rolesQ.data ?? []}
                          rowClassName={roleRecent.rowClassName}
                          scroll={{ x: 'max-content' }}
                          pagination={false}
                          locale={{ emptyText: <AdminEmptyState description="Chưa có vai trò nào." /> }}
                          columns={[
                            {
                              title: 'Vai trò',
                              dataIndex: 'name',
                              render: (v, r) => (
                                <div className="admin-code-cell">
                                  <strong>{v}</strong>
                                  {r.isSystemRole && <Tag color="red" style={{ margin: 0 }}>System</Tag>}
                                  <AdminUpdatedBadge active={roleRecent.isUpdated(r.id)} />
                                </div>
                              ),
                            },
                            { title: 'Mô tả', dataIndex: 'description', render: (v) => v || '—' },
                            { title: 'Số quyền', key: 'pc', className: 'admin-mono-nowrap', align: 'right', render: (_, r) => r.permissions.length },
                            {
                              title: 'Chỉnh sửa quyền',
                              width: 150,
                              render: (_, r) =>
                                canPerm ? (
                                  <Button
                                    size="small"
                                    icon={<EditOutlined aria-hidden="true" />}
                                    onClick={() => {
                                      setPermRole(r);
                                      setSelectedPerms(r.permissions);
                                    }}
                                  >
                                    Ma trận quyền
                                  </Button>
                                ) : null,
                            },
                          ]}
                        />
                      </>
                    ),
                  },
                ]
              : []),
            ...(canAudit
              ? [
                  {
                    key: 'audit',
                    label: `Nhật ký kiểm toán (${auditQ.data?.totalCount ?? 0})`,
                    children: (
                      <>
                        <AdminFilterBar
                          searchValue={auditSearch}
                          onSearchChange={setAuditSearch}
                          searchPlaceholder="Tìm theo hành động, email hoặc đối tượng…"
                          activeFilters={auditActiveFilters}
                          hasActiveFilters={auditActiveFilters.length > 0}
                          onResetFilters={() => setAuditSearch('')}
                          resultSummary={`${filteredAudit.length} bản ghi gần nhất`}
                        />
                        <Table
                          rowKey="id"
                          size="middle"
                          loading={auditQ.isPending}
                          dataSource={filteredAudit}
                          scroll={{ x: 'max-content' }}
                          pagination={{ pageSize: 15, showSizeChanger: false }}
                          locale={{ emptyText: <AdminEmptyState description="Không có bản ghi kiểm toán phù hợp." /> }}
                          columns={[
                            { title: 'Thời điểm', dataIndex: 'createdAtUtc', className: 'admin-mono-nowrap', render: fmtDate },
                            { title: 'Hành động', dataIndex: 'action', render: (a) => <Tag color="geekblue">{a}</Tag> },
                            { title: 'Người thực hiện', dataIndex: 'userEmail', render: (v) => v || 'System' },
                            { title: 'Đối tượng', key: 'e', render: (_, r) => `${r.entityName} (${r.entityId.slice(0, 8)}…)` },
                            { title: 'Correlation ID', dataIndex: 'correlationId', className: 'admin-mono-nowrap' },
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

      <Drawer title="Tạo tài khoản nhân sự mới" size={440} open={userDrawer} onClose={() => setUserDrawer(false)}>
        <Form className="admin-drawer-form" form={userForm} layout="vertical" onFinish={(v) => createUserMut.mutate(v)}>
          <Form.Item name="fullName" label="Họ và tên" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email' }]}><Input /></Form.Item>
          <Form.Item name="password" label="Mật khẩu ban đầu (>= 8 ký tự)" rules={[{ required: true, min: 8 }]}><Input.Password /></Form.Item>
          <Form.Item name="phoneNumber" label="Số điện thoại"><Input /></Form.Item>
          <Form.Item name="roleNames" label="Vai trò" rules={[{ required: true }]}>
            <Select mode="multiple" options={(rolesQ.data ?? []).map((r) => ({ value: r.name, label: r.name }))} />
          </Form.Item>
          <Form.Item name="showroomIds" label="Phạm vi chi nhánh showroom (bỏ trống nếu không giới hạn)">
            <Select mode="multiple" options={(showroomsQ.data ?? []).map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={createUserMut.isPending} block>Tạo tài khoản</Button>
        </Form>
      </Drawer>

      <Drawer title={roleEditUser ? `Gán vai trò: ${roleEditUser.email}` : 'Gán vai trò'} size={440} open={Boolean(roleEditUser)} onClose={() => setRoleEditUser(null)}>
        <Form
          className="admin-drawer-form"
          form={assignForm}
          layout="vertical"
          onFinish={(v) => {
            if (!roleEditUser) return;
            assignRolesMut.mutate({
              id: roleEditUser.id,
              email: roleEditUser.email,
              roleNames: v.roleNames,
              showroomIds: v.showroomIds,
            });
          }}
        >
          <Form.Item name="roleNames" label="Vai trò được gán" rules={[{ required: true }]}>
            <Select mode="multiple" options={(rolesQ.data ?? []).map((r) => ({ value: r.name, label: r.name }))} />
          </Form.Item>
          <Form.Item name="showroomIds" label="Phạm vi chi nhánh showroom">
            <Select mode="multiple" options={(showroomsQ.data ?? []).map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={assignRolesMut.isPending} block>Lưu phân quyền</Button>
        </Form>
      </Drawer>

      <Drawer
        title={permRole ? `Ma trận quyền: ${permRole.name}` : 'Ma trận quyền'}
        size={560}
        open={Boolean(permRole)}
        onClose={() => setPermRole(null)}
        extra={
          <Button
            type="primary"
            loading={saveRolePermsMut.isPending}
            onClick={() => {
              if (!permRole) return;
              saveRolePermsMut.mutate({ id: permRole.id, name: permRole.name, permissions: selectedPerms });
            }}
          >
            Lưu quyền
          </Button>
        }
      >
        <div className="admin-drawer-form">
          <Checkbox.Group
            value={selectedPerms}
            onChange={(vals) => setSelectedPerms(vals as string[])}
            style={{ display: 'grid', gap: 16 }}
          >
            {Object.entries(groupedPerms).map(([mod, list]) => (
              <Card key={mod} size="small" title={mod}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8 }}>
                  {list.map((p) => (
                    <Checkbox key={p.code} value={p.code}>
                      <span style={{ fontSize: 12 }}>{p.displayName}</span>
                      <div className="admin-mono" style={{ fontSize: 10, color: 'var(--admin-subtle)' }}>{p.code}</div>
                    </Checkbox>
                  ))}
                </div>
              </Card>
            ))}
          </Checkbox.Group>
        </div>
      </Drawer>

      <Drawer title="Tạo vai trò động mới" size={460} open={newRoleDrawer} onClose={() => setNewRoleDrawer(false)}>
        <Form className="admin-drawer-form" form={newRoleForm} layout="vertical" onFinish={(v) => createRoleMut.mutate(v)}>
          <Form.Item name="name" label="Tên vai trò" rules={[{ required: true }]}><Input placeholder="Ví dụ: RegionalAuditor" /></Form.Item>
          <Form.Item name="description" label="Mô tả"><Input.TextArea rows={2} /></Form.Item>
          <Form.Item name="permissionCodes" label="Danh sách quyền" rules={[{ required: true }]}>
            <Select mode="multiple" optionFilterProp="label" options={(permsQ.data ?? []).map((p) => ({ value: p.code, label: `${p.code} — ${p.displayName}` }))} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={createRoleMut.isPending} block>Tạo vai trò</Button>
        </Form>
      </Drawer>
    </AdminViewFrame>
  );
}
