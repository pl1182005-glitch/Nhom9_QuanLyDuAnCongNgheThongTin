import axios from 'axios';

export const adminApi = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL ?? '',
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  timeout: 15000,
});

function authConfig(accessToken: string, signal?: AbortSignal, params?: Record<string, unknown>) {
  return {
    signal,
    params,
    headers: { Authorization: `Bearer ${accessToken}` },
  };
}

export function extractAdminError(err: unknown, fallback = 'Thao tác không thành công.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { detail?: string; title?: string; errors?: Record<string, string[]> } | undefined;
    if (data?.errors) {
      const flat = Object.values(data.errors).flat().filter(Boolean);
      if (flat.length > 0) return flat.join(' ');
    }
    if (data?.detail) return data.detail;
    if (data?.title) return data.title;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface CatalogSummaryDto {
  brands: number;
  carModels: number;
  carVariants: number;
  assets3D: number;
  database: string;
}

export interface BrandSummaryDto {
  id: string;
  name: string;
  slug: string;
  country: string;
  description?: string | null;
  logoUrl?: string | null;
  displayOrder: number;
  isActive: boolean;
  modelCount: number;
}

export interface GatewayInfoDto {
  service: string;
  proxy: string;
  architecture: string;
  routes: string[];
}

export interface LookupEntry {
  id: string;
  name: string;
  slug: string;
  badgeLabel?: string;
}

export interface CatalogLookupsDto {
  segments: LookupEntry[];
  bodyTypes: LookupEntry[];
  fuelTypes: LookupEntry[];
}

export interface AdminCarModelDto {
  id: string;
  brandId: string;
  brandName: string;
  segmentId: string;
  segmentName: string;
  bodyTypeId: string;
  bodyTypeName: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  launchYear: number;
  status: string;
  isFeatured: boolean;
  isNewRelease: boolean;
  variants: Array<{
    id: string;
    name: string;
    slug: string;
    trimCode: string;
    modelYear: number;
    basePrice: number;
    depositAmount: number;
    horsepower: number;
    torqueNm: number;
    status: string;
    has3DAsset: boolean;
  }>;
}

export interface AdminAsset3DDto {
  id: string;
  carVariantId: string;
  brandName: string;
  modelName: string;
  variantName: string;
  version: number;
  assetName: string;
  glbPath: string;
  fileSizeBytes: number;
  fallbackImageUrl: string;
  isPlaceholder: boolean;
  isActive: boolean;
  materialMappingCount: number;
  meshMappingCount: number;
  cameraPresetCount: number;
}

export interface AdminOptionsManageDto {
  groups: Array<{
    id: string;
    code: string;
    name: string;
    selectionMode: string;
    displayOrder: number;
    isActive: boolean;
  }>;
  options: Array<{
    id: string;
    optionGroupId: string;
    groupCode: string;
    groupName: string;
    code: string;
    subCategory: string;
    name: string;
    description: string | null;
    hexColor: string | null;
    paintFinish: string | null;
    roughness: number | null;
    metalness: number | null;
    clearcoat: number | null;
    clearcoatRoughness: number | null;
    priceDelta: number;
    isDefault: boolean;
    displayOrder: number;
    isActive: boolean;
  }>;
  rules: Array<{
    id: string;
    sourceOptionId: string;
    sourceOptionCode: string;
    sourceOptionName: string;
    targetOptionId: string;
    targetOptionCode: string;
    targetOptionName: string;
    ruleType: string;
    message: string;
  }>;
}

export interface AdminShowroomDto {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  openingHours: string;
  isActive: boolean;
  availableVehicles: number;
  totalVehicles?: number;
}

export interface AdminInventoryVehicleDto {
  id: string;
  vin: string;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  exteriorColor: string;
  modelYear: number;
  sellingPrice: number;
  status: string;
}

export interface AdminOrderDto {
  id: string;
  orderCode: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  brandName: string;
  modelName: string;
  variantName: string;
  fulfillmentType: string;
  vin: string | null;
  grandTotal: number;
  depositAmount: number;
  status: string;
  allowedNextStatuses: string[];
  notes: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface AdminQuotationDto {
  id: string;
  quotationCode: string;
  customerName: string;
  showroomName: string;
  brandName: string;
  modelName: string;
  variantName: string;
  grandTotal: number;
  depositAmount: number;
  expiresAtUtc: string;
  createdAtUtc: string;
}

export interface AdminPaymentDto {
  id: string;
  paymentCode: string;
  orderId: string;
  orderCode: string;
  showroomId: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  status: string;
  isSandbox: boolean;
  createdAtUtc: string;
  completedAtUtc: string | null;
}

export interface SalesReportSummaryDto {
  totalOrders: number;
  activeOrders: number;
  totalQuotations: number;
  totalOrderValue: number;
  totalDepositCollected: number;
  byStatus: Array<{ status: string; count: number; value: number }>;
  byShowroom: Array<{ showroomCode: string; showroomName: string; orders: number; value: number }>;
  topModels: Array<{ brandName: string; modelName: string; orders: number; value: number }>;
}

export interface AdminAppointmentDto {
  id: string;
  appointmentCode: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  modelName: string | null;
  appointmentType: string;
  scheduledDate: string;
  timeSlot: string;
  status: string;
  assignedStaffName: string | null;
  notes: string | null;
  staffNotes: string | null;
  cancelReason: string | null;
  createdAtUtc: string;
}

export interface AdminAppointmentSlotDto {
  id: string;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  timeSlot: string;
  maxCapacity: number;
  isActive: boolean;
  displayOrder: number;
}

export interface AdminBannerDto {
  id: string;
  title: string;
  subtitle: string | null;
  badgeText: string | null;
  imageUrl: string;
  ctaLabel: string | null;
  ctaUrl: string | null;
  placement: string;
  displayOrder: number;
  isActive: boolean;
}

export interface AdminArticleDto {
  id: string;
  title: string;
  slug: string;
  category: string;
  summary: string;
  contentHtml: string;
  coverImageUrl: string | null;
  authorName: string;
  status: string;
  isFeatured: boolean;
  publishedAtUtc: string | null;
  updatedAtUtc: string;
}

export interface AdminPromotionDto {
  id: string;
  code: string;
  title: string;
  slug: string;
  summary: string;
  termsHtml: string | null;
  discountLabel: string;
  applicableBrandSlug: string | null;
  status: string;
  startsAtUtc: string;
  endsAtUtc: string;
}

export interface SystemSettingDto {
  key: string;
  value: string;
  groupName: string;
  description: string | null;
  isPublic: boolean;
  updatedBy: string | null;
  updatedAtUtc: string;
}

export interface AdminUserDto {
  id: string;
  email: string;
  fullName: string;
  phoneNumber: string | null;
  isActive: boolean;
  roles: string[];
  assignedShowroomIds: string[];
}

export interface AdminRoleDto {
  id: string;
  name: string;
  description: string | null;
  isSystemRole: boolean;
  permissions: string[];
}

export interface AdminPermissionDto {
  id: string;
  code: string;
  module: string;
  displayName: string;
}

export interface AdminAuditLogDto {
  id: number;
  userId: string | null;
  userEmail: string | null;
  action: string;
  entityName: string;
  entityId: string;
  correlationId: string | null;
  createdAtUtc: string;
}

// ---- Health & Summary ----
export async function getCatalogSummary(signal?: AbortSignal): Promise<CatalogSummaryDto> {
  const { data } = await adminApi.get<CatalogSummaryDto>('/api/v1/cars/summary', { signal });
  return data;
}

export async function getBrandsSummary(signal?: AbortSignal): Promise<BrandSummaryDto[]> {
  const { data } = await adminApi.get<BrandSummaryDto[]>('/api/v1/brands', { signal });
  return data;
}

export async function getGatewayInfo(accessToken: string, signal?: AbortSignal): Promise<GatewayInfoDto> {
  const { data } = await adminApi.get<GatewayInfoDto>('/gateway/info', authConfig(accessToken, signal));
  return data;
}

export async function getGatewayHealth(signal?: AbortSignal) {
  const { data, status } = await adminApi.get<{ status: string; checks: unknown }>('/health/live', {
    signal,
    timeout: 5000,
    validateStatus: (s) => s === 200 || s === 503,
  });
  if (!data?.checks || !['Healthy', 'Degraded', 'Unhealthy'].includes(data.status)) {
    throw new Error('Phản hồi kiểm tra Gateway không hợp lệ.');
  }
  return status === 200 && data.status === 'Healthy';
}

// ---- Catalog Admin ----
export async function getAdminBrands(token: string) {
  const { data } = await adminApi.get<BrandSummaryDto[]>('/api/v1/brands/manage', authConfig(token));
  return data;
}
export async function createBrand(token: string, body: Record<string, unknown>) {
  const { data } = await adminApi.post<BrandSummaryDto>('/api/v1/brands', body, authConfig(token));
  return data;
}
export async function updateBrand(token: string, id: string, body: Record<string, unknown>) {
  const { data } = await adminApi.put<BrandSummaryDto>(`/api/v1/brands/${id}`, body, authConfig(token));
  return data;
}
export async function deleteBrand(token: string, id: string) {
  await adminApi.delete(`/api/v1/brands/${id}`, authConfig(token));
}

export async function getCatalogLookups() {
  const { data } = await adminApi.get<CatalogLookupsDto>('/api/v1/segments/lookups');
  return data;
}
export async function getAdminCars(token: string) {
  const { data } = await adminApi.get<AdminCarModelDto[]>('/api/v1/cars/manage', authConfig(token));
  return data;
}
export async function createCar(token: string, body: Record<string, unknown>) {
  const { data } = await adminApi.post<AdminCarModelDto>('/api/v1/cars', body, authConfig(token));
  return data;
}
export async function updateCar(token: string, id: string, body: Record<string, unknown>) {
  const { data } = await adminApi.put<AdminCarModelDto>(`/api/v1/cars/${id}`, body, authConfig(token));
  return data;
}
export async function updateCarStatus(token: string, id: string, status: string) {
  const { data } = await adminApi.patch(`/api/v1/cars/${id}/status`, { status }, authConfig(token));
  return data;
}
export async function deleteCar(token: string, id: string) {
  await adminApi.delete(`/api/v1/cars/${id}`, authConfig(token));
}
export async function updateVariantPrice(token: string, variantId: string, newBasePrice: number, newDepositAmount?: number) {
  const { data } = await adminApi.patch(`/api/v1/variants/${variantId}/price`, { newBasePrice, newDepositAmount }, authConfig(token));
  return data;
}
export async function createVariant(token: string, modelId: string, body: Record<string, unknown>) {
  const { data } = await adminApi.post(`/api/v1/cars/${modelId}/variants`, body, authConfig(token));
  return data;
}

export async function getAdminAssets3D(token: string) {
  const { data } = await adminApi.get<AdminAsset3DDto[]>('/api/v1/assets3d', authConfig(token));
  return data;
}
export async function updateAsset3D(token: string, id: string, body: Record<string, unknown>) {
  const { data } = await adminApi.put<AdminAsset3DDto>(`/api/v1/assets3d/${id}`, body, authConfig(token));
  return data;
}

// ---- Configurator Admin ----
export async function getAdminOptions(token: string) {
  const { data } = await adminApi.get<AdminOptionsManageDto>('/api/v1/options/manage', authConfig(token));
  return data;
}
export async function createOption(token: string, body: Record<string, unknown>) {
  const { data } = await adminApi.post('/api/v1/options', body, authConfig(token));
  return data;
}
export async function updateOption(token: string, id: string, body: Record<string, unknown>) {
  const { data } = await adminApi.put(`/api/v1/options/${id}`, body, authConfig(token));
  return data;
}
export async function deleteOption(token: string, id: string) {
  await adminApi.delete(`/api/v1/options/${id}`, authConfig(token));
}
export async function createOptionRule(token: string, body: Record<string, unknown>) {
  const { data } = await adminApi.post('/api/v1/options/rules', body, authConfig(token));
  return data;
}
export async function deleteOptionRule(token: string, id: string) {
  await adminApi.delete(`/api/v1/options/rules/${id}`, authConfig(token));
}

// ---- Inventory & Showrooms ----
export async function getPublicShowrooms() {
  const { data } = await adminApi.get<AdminShowroomDto[]>('/api/v1/showrooms');
  return data;
}
export async function getAdminShowrooms(token: string) {
  const { data } = await adminApi.get<AdminShowroomDto[]>('/api/v1/showrooms/manage', authConfig(token));
  return data;
}
export async function createShowroom(token: string, body: Record<string, unknown>) {
  const { data } = await adminApi.post<AdminShowroomDto>('/api/v1/showrooms', body, authConfig(token));
  return data;
}
export async function updateShowroom(token: string, id: string, body: Record<string, unknown>) {
  const { data } = await adminApi.put<AdminShowroomDto>(`/api/v1/showrooms/${id}`, body, authConfig(token));
  return data;
}

export async function getInventoryVehicles(token: string, params?: { showroomId?: string; status?: string }) {
  const { data } = await adminApi.get<AdminInventoryVehicleDto[]>('/api/v1/inventory/vehicles', authConfig(token, undefined, params));
  return data;
}
export async function stockInVehicle(token: string, body: Record<string, unknown>) {
  const { data } = await adminApi.post<AdminInventoryVehicleDto>('/api/v1/inventory/vehicles', body, authConfig(token));
  return data;
}
export async function updateVehicleStatus(token: string, id: string, status: string, note?: string) {
  const { data } = await adminApi.patch(`/api/v1/inventory/vehicles/${id}/status`, { status, note }, authConfig(token));
  return data;
}
export async function deleteVehicle(token: string, id: string) {
  await adminApi.delete(`/api/v1/inventory/vehicles/${id}`, authConfig(token));
}

// ---- Sales, Payments & Reports ----
export async function getAdminOrders(token: string, params?: { showroomId?: string; status?: string; page?: number; pageSize?: number }) {
  const { data } = await adminApi.get<PagedResult<AdminOrderDto>>('/api/v1/orders', authConfig(token, undefined, params));
  return data;
}
export async function updateOrderStatus(token: string, id: string, status: string, reason?: string) {
  const { data } = await adminApi.patch<AdminOrderDto>(`/api/v1/orders/${id}/status`, { status, reason }, authConfig(token));
  return data;
}
export async function getAdminQuotations(token: string, params?: { page?: number; pageSize?: number }) {
  const { data } = await adminApi.get<PagedResult<AdminQuotationDto>>('/api/v1/quotations', authConfig(token, undefined, params));
  return data;
}
export async function getAdminPayments(token: string, params?: { page?: number; pageSize?: number }) {
  const { data } = await adminApi.get<PagedResult<AdminPaymentDto>>('/api/v1/payments', authConfig(token, undefined, params));
  return data;
}
export async function refundPayment(token: string, id: string, reason: string) {
  const { data } = await adminApi.post(`/api/v1/payments/${id}/refund`, { reason }, authConfig(token));
  return data;
}
export async function getSalesReportSummary(token: string, showroomId?: string) {
  const { data } = await adminApi.get<SalesReportSummaryDto>('/api/v1/orders/reports/summary', authConfig(token, undefined, showroomId ? { showroomId } : undefined));
  return data;
}

// ---- Appointments ----
export async function getAdminAppointments(token: string, params?: { showroomId?: string; status?: string; page?: number; pageSize?: number }) {
  const { data } = await adminApi.get<PagedResult<AdminAppointmentDto>>('/api/v1/appointments', authConfig(token, undefined, params));
  return data;
}
export async function updateAppointmentStatus(token: string, id: string, body: Record<string, unknown>) {
  const { data } = await adminApi.patch<AdminAppointmentDto>(`/api/v1/appointments/${id}/status`, body, authConfig(token));
  return data;
}
export async function getAdminAppointmentSlots(token: string) {
  const { data } = await adminApi.get<AdminAppointmentSlotDto[]>('/api/v1/appointments/slots/manage', authConfig(token));
  return data;
}
export async function updateAppointmentSlot(token: string, id: string, body: Record<string, unknown>) {
  const { data } = await adminApi.patch<AdminAppointmentSlotDto>(`/api/v1/appointments/slots/${id}`, body, authConfig(token));
  return data;
}

// ---- CMS & Settings ----
export async function getAdminBanners(token: string) {
  const { data } = await adminApi.get<AdminBannerDto[]>('/api/v1/cms/banners/manage', authConfig(token));
  return data;
}
export async function createBanner(token: string, body: Record<string, unknown>) {
  const { data } = await adminApi.post<AdminBannerDto>('/api/v1/cms/banners', body, authConfig(token));
  return data;
}
export async function updateBanner(token: string, id: string, body: Record<string, unknown>) {
  const { data } = await adminApi.put<AdminBannerDto>(`/api/v1/cms/banners/${id}`, body, authConfig(token));
  return data;
}
export async function deleteBanner(token: string, id: string) {
  await adminApi.delete(`/api/v1/cms/banners/${id}`, authConfig(token));
}

export async function getAdminArticles(token: string) {
  const { data } = await adminApi.get<AdminArticleDto[]>('/api/v1/cms/articles/manage', authConfig(token));
  return data;
}
export async function createArticle(token: string, body: Record<string, unknown>) {
  const { data } = await adminApi.post<AdminArticleDto>('/api/v1/cms/articles', body, authConfig(token));
  return data;
}
export async function updateArticle(token: string, id: string, body: Record<string, unknown>) {
  const { data } = await adminApi.put<AdminArticleDto>(`/api/v1/cms/articles/${id}`, body, authConfig(token));
  return data;
}
export async function deleteArticle(token: string, id: string) {
  await adminApi.delete(`/api/v1/cms/articles/${id}`, authConfig(token));
}

export async function getAdminPromotions(token: string) {
  const { data } = await adminApi.get<AdminPromotionDto[]>('/api/v1/cms/promotions/manage', authConfig(token));
  return data;
}
export async function createPromotion(token: string, body: Record<string, unknown>) {
  const { data } = await adminApi.post<AdminPromotionDto>('/api/v1/cms/promotions', body, authConfig(token));
  return data;
}
export async function updatePromotion(token: string, id: string, body: Record<string, unknown>) {
  const { data } = await adminApi.put<AdminPromotionDto>(`/api/v1/cms/promotions/${id}`, body, authConfig(token));
  return data;
}
export async function deletePromotion(token: string, id: string) {
  await adminApi.delete(`/api/v1/cms/promotions/${id}`, authConfig(token));
}

export async function getSystemSettings(token: string) {
  const { data } = await adminApi.get<SystemSettingDto[]>('/api/v1/cms/settings', authConfig(token));
  return data;
}
export async function upsertSystemSetting(token: string, key: string, body: Record<string, unknown>) {
  const { data } = await adminApi.put<SystemSettingDto>(`/api/v1/cms/settings/${encodeURIComponent(key)}`, body, authConfig(token));
  return data;
}

// ---- Identity, RBAC & Audit ----
export async function getAdminUsers(token: string, params?: { page?: number; pageSize?: number; q?: string }) {
  const { data } = await adminApi.get<PagedResult<AdminUserDto>>('/api/v1/users', authConfig(token, undefined, params));
  return data;
}
export async function getAdminCustomers(token: string, params?: { page?: number; pageSize?: number; q?: string }) {
  const { data } = await adminApi.get<PagedResult<AdminUserDto>>('/api/v1/users/customers', authConfig(token, undefined, params));
  return data;
}
export async function createAdminUser(token: string, body: Record<string, unknown>) {
  const { data } = await adminApi.post<AdminUserDto>('/api/v1/users', body, authConfig(token));
  return data;
}
export async function updateUserStatus(token: string, id: string, isActive: boolean) {
  await adminApi.patch(`/api/v1/users/${id}/status`, { isActive }, authConfig(token));
}
export async function updateUserRoles(token: string, id: string, roleNames: string[], showroomIds?: string[]) {
  const { data } = await adminApi.put<AdminUserDto>(`/api/v1/users/${id}/roles`, { roleNames, showroomIds }, authConfig(token));
  return data;
}
export async function getRoles(token: string) {
  const { data } = await adminApi.get<AdminRoleDto[]>('/api/v1/roles', authConfig(token));
  return data;
}
export async function createRole(token: string, body: { name: string; description?: string; permissionCodes: string[] }) {
  const { data } = await adminApi.post<AdminRoleDto>('/api/v1/roles', body, authConfig(token));
  return data;
}
export async function updateRolePermissions(token: string, id: string, permissionCodes: string[]) {
  const { data } = await adminApi.put<AdminRoleDto>(`/api/v1/roles/${id}/permissions`, { permissionCodes }, authConfig(token));
  return data;
}
export async function getPermissions(token: string) {
  const { data } = await adminApi.get<AdminPermissionDto[]>('/api/v1/permissions', authConfig(token));
  return data;
}
export async function getAuditLogs(token: string, page = 1, pageSize = 30) {
  const { data } = await adminApi.get<PagedResult<AdminAuditLogDto>>('/api/v1/audit-logs', authConfig(token, undefined, { page, pageSize }));
  return data;
}
