import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';

let inMemoryAccessToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;
let onSessionRefreshCallback: ((auth: AuthTokenResponse) => void) | null = null;
let onSessionExpiredCallback: (() => void) | null = null;

const AUTH_NO_BEARER_PATHS = [
  '/api/v1/auth/login',
  '/api/v1/auth/register',
  '/api/v1/auth/refresh',
  '/api/v1/auth/logout',
];

export function hasCsrfSessionCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return /(?:^|;\s*)XSRF-TOKEN=/.test(document.cookie);
}

async function withAuthSessionLock<T>(operation: () => Promise<T>): Promise<T> {
  // Admin uses the same origin-wide lock for requests that rotate or delete cookies.
  return await (navigator.locks?.request('auto360-auth-session', operation) ?? operation());
}

export function setApiAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function registerAuthCallbacks(
  onRefreshed: (auth: AuthTokenResponse) => void,
  onExpired: () => void,
): void {
  onSessionRefreshCallback = onRefreshed;
  onSessionExpiredCallback = onExpired;
}

export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL ?? '',
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  timeout: 25000,
  headers: {
    'Content-Type': 'application/json',
  },
});

function isNoBearerAuthPath(url?: string): boolean {
  if (!url) return false;
  return AUTH_NO_BEARER_PATHS.some((p) => url.startsWith(p));
}

apiClient.interceptors.request.use((config) => {
  if (inMemoryAccessToken && !isNoBearerAuthPath(config.url)) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

export async function refreshSessionApi(): Promise<string | null> {
  if (!hasCsrfSessionCookie()) return null;

  if (!refreshInFlight) {
    refreshInFlight = withAuthSessionLock(async () => {
      if (!hasCsrfSessionCookie()) return null;
      const { data } = await apiClient.post<AuthTokenResponse>('/api/v1/auth/refresh');
      return data;
    })
      .then((res) => {
        inMemoryAccessToken = res?.accessToken ?? null;
        if (res) onSessionRefreshCallback?.(res);
        else onSessionExpiredCallback?.();
        return inMemoryAccessToken;
      })
      .catch(() => {
        inMemoryAccessToken = null;
        onSessionExpiredCallback?.();
        return null;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }

  return refreshInFlight;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retriedAfterRefresh?: boolean;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetryableRequestConfig | undefined;
    if (
      error.response?.status === 401 &&
      original &&
      !original._retriedAfterRefresh &&
      !isNoBearerAuthPath(original.url)
    ) {
      original._retriedAfterRefresh = true;
      const refreshedToken = await refreshSessionApi();
      if (refreshedToken) {
        original.headers.Authorization = `Bearer ${refreshedToken}`;
        return apiClient.request(original);
      }
      // If token expired and refresh failed on a public route, retry once anonymously without stale Bearer!
      if (original.headers.Authorization) {
        delete original.headers.Authorization;
        return apiClient.request(original);
      }
    }
    return Promise.reject(error);
  },
);

// ============================================================================
// Identity & Auth DTOs
// ============================================================================
export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phoneNumber: string | null;
  isActive: boolean;
  roles: string[];
  permissions: string[];
  assignedShowroomIds: string[];
}

export interface AuthTokenResponse {
  accessToken: string;
  expiresAtUtc: string;
  user: UserProfile;
}

// ============================================================================
// Catalog DTOs
// ============================================================================
export interface CatalogSummaryResponse {
  brands: number;
  carModels: number;
  carVariants: number;
  assets3D: number;
  database: string;
}

export interface BrandItem {
  id: string;
  name: string;
  slug: string;
  country: string;
  description: string | null;
  logoUrl: string | null;
  displayOrder: number;
  isActive: boolean;
  modelCount: number;
}

export interface LookupEntry {
  id: string;
  name: string;
  slug: string;
  badgeLabel?: string;
}

export interface CatalogLookupsResponse {
  segments: LookupEntry[];
  bodyTypes: LookupEntry[];
  fuelTypes: LookupEntry[];
}

export interface CarCardItem {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  brandName: string;
  brandSlug: string;
  segmentName: string;
  bodyTypeName: string;
  launchYear: number;
  isFeatured: boolean;
  isNewRelease: boolean;
  startingPrice: number;
  maxHorsepower: number;
  has3DModel: boolean;
  thumbnailUrl: string | null;
  variantCount: number;
}

export interface CarSpecificationItem {
  category: string;
  specKey: string;
  specLabel: string;
  specValue: string;
  unit: string | null;
}

export interface CarVariantDetail {
  id: string;
  name: string;
  slug: string;
  trimCode: string;
  modelYear: number;
  basePrice: number;
  depositAmount: number;
  fuelTypeName: string;
  fuelBadge: string;
  seats: number;
  doors: number;
  horsepower: number;
  torqueNm: number;
  accelerationZeroToHundred: number | null;
  topSpeedKmh: number | null;
  drivetrain: string;
  transmission: string;
  isDefaultVariant: boolean;
  has3DAsset: boolean;
  specifications?: CarSpecificationItem[];
}

export interface CarGalleryItem {
  url: string;
  thumbnailUrl: string;
  alt: string;
  imageType: string;
}

export interface CarDetailResponse {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  brandName: string;
  brandSlug: string;
  segmentName: string;
  bodyTypeName: string;
  launchYear: number;
  isIllustrativeData: boolean;
  variants: CarVariantDetail[];
  images: string[];
  gallery?: CarGalleryItem[];
}

export interface Asset3DMaterialMapping {
  semanticRole: string;
  targetMaterialPattern: string;
  useRegex: boolean;
  defaultHexColor: string | null;
}

export interface Asset3DMeshMapping {
  optionCode: string;
  targetMeshPattern: string;
  actionType: 'ToggleVisibility' | 'SwapGroup';
  groupKey?: string | null;
  defaultVisible: boolean;
}

export interface Asset3DCameraPreset {
  code: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface Asset3DDetailResponse {
  id: string;
  carVariantId: string;
  version: number;
  assetName: string;
  glbPath: string;
  fileSizeBytes: number;
  sha256Checksum: string;
  fallbackImageUrl: string;
  isPlaceholder: boolean;
  materialMappings: Asset3DMaterialMapping[];
  meshMappings: Asset3DMeshMapping[];
  cameraPresets: Asset3DCameraPreset[];
}

export interface PagedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export interface CarQueryParams {
  q?: string;
  brand?: string;
  segment?: string;
  bodyType?: string;
  fuelType?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
  featured?: boolean;
  newRelease?: boolean;
  page?: number;
  pageSize?: number;
}

// ============================================================================
// Configurator DTOs
// ============================================================================
export interface OptionItemDto {
  id: string;
  code: string;
  groupCode: string;
  subCategory: string;
  name: string;
  description: string | null;
  hexColor: string | null;
  paintFinish: 'Glossy' | 'Metallic' | 'Matte' | 'Pearl' | null;
  roughness: number | null;
  metalness: number | null;
  clearcoat: number | null;
  clearcoatRoughness: number | null;
  priceDelta: number;
  isDefault: boolean;
  displayOrder: number;
}

export interface OptionGroupDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  linkedCameraPresetCode: string | null;
  selectionMode: 'Single' | 'Multiple';
  displayOrder: number;
  options: OptionItemDto[];
}

export interface OptionRuleDto {
  id: string;
  sourceOptionCode: string;
  targetOptionCode: string;
  ruleType: 'Requires' | 'Conflicts' | 'Includes';
  message: string;
}

export interface ConfiguratorCatalogResponse {
  groups: OptionGroupDto[];
  rules: OptionRuleDto[];
}

export interface EvaluatedOptionLineDto {
  optionId: string;
  code: string;
  groupCode: string;
  subCategory: string;
  name: string;
  retailPriceDelta: number;
  effectivePriceDelta: number;
  isIncludedFree: boolean;
  includedByPackageCode: string | null;
  includedByPackageOptionId: string | null;
}

export interface RuleConflictDto {
  ruleType: string;
  sourceCode: string;
  targetCode: string;
  message: string;
  suggestedReplacementCode: string | null;
}

export interface CompatibilityEvaluationResult {
  isValid: boolean;
  basePrice: number;
  optionsTotal: number;
  packageSavings: number;
  grandTotal: number;
  depositAmount: number;
  resolvedOptionCodes: string[];
  items: EvaluatedOptionLineDto[];
  conflicts: RuleConflictDto[];
  autoAddedCodes: string[];
  autoRemovedCodes: string[];
  notices: string[];
}

export interface SavedConfigurationDto {
  id: string;
  shareCode: string;
  userId: string | null;
  carVariantId: string;
  car3DAssetId: string | null;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  name: string;
  basePrice: number;
  optionsTotal: number;
  packageSavings: number;
  grandTotal: number;
  depositAmount: number;
  thumbnailUrl: string | null;
  isPublic: boolean;
  createdAtUtc: string;
  items: EvaluatedOptionLineDto[];
}

// ============================================================================
// API Functions (All routed through AUTO360.Gateway :5000)
// ============================================================================
export async function loginApi(email: string, password: string): Promise<AuthTokenResponse> {
  const { data } = await withAuthSessionLock(() =>
    apiClient.post<AuthTokenResponse>('/api/v1/auth/login', { email, password }),
  );
  return data;
}

export async function registerApi(payload: {
  email: string;
  password: string;
  fullName: string;
  phoneNumber?: string;
}): Promise<UserProfile> {
  const { data } = await apiClient.post<UserProfile>('/api/v1/auth/register', payload);
  return data;
}

export async function logoutApi(): Promise<void> {
  await withAuthSessionLock(() => apiClient.post('/api/v1/auth/logout'));
}

export async function fetchCatalogSummary(): Promise<CatalogSummaryResponse> {
  const { data } = await apiClient.get<CatalogSummaryResponse>('/api/v1/cars/summary');
  return data;
}

export async function fetchBrands(): Promise<BrandItem[]> {
  const { data } = await apiClient.get<BrandItem[]>('/api/v1/brands');
  return data;
}

export async function fetchCatalogLookups(): Promise<CatalogLookupsResponse> {
  const { data } = await apiClient.get<CatalogLookupsResponse>('/api/v1/segments/lookups');
  return data;
}

export async function fetchCars(
  params: CarQueryParams = {},
  signal?: AbortSignal,
): Promise<PagedResponse<CarCardItem>> {
  const { data } = await apiClient.get<PagedResponse<CarCardItem>>('/api/v1/cars', {
    params,
    signal,
  });
  return data;
}

export async function fetchCarBySlug(slug: string): Promise<CarDetailResponse> {
  const { data } = await apiClient.get<CarDetailResponse>(`/api/v1/cars/${encodeURIComponent(slug)}`);
  return data;
}

export async function fetchAsset3DByVariant(variantId: string): Promise<Asset3DDetailResponse> {
  const { data } = await apiClient.get<Asset3DDetailResponse>(
    `/api/v1/assets3d/variant/${encodeURIComponent(variantId)}`,
  );
  return data;
}

export async function fetchOptionCatalog(variantId?: string): Promise<ConfiguratorCatalogResponse> {
  const { data } = await apiClient.get<ConfiguratorCatalogResponse>('/api/v1/options/groups', {
    params: variantId ? { variantId } : undefined,
  });
  return data;
}

export async function evaluateConfigurationApi(
  payload: {
    carVariantId: string;
    selectedOptionCodes: string[];
    autoResolve?: boolean;
  },
  signal?: AbortSignal,
): Promise<CompatibilityEvaluationResult> {
  const { data } = await apiClient.post<CompatibilityEvaluationResult>(
    '/api/v1/configurations/evaluate',
    payload,
    { signal },
  );
  return data;
}

export async function saveConfigurationApi(payload: {
  carVariantId: string;
  car3DAssetId?: string | null;
  name: string;
  selectedOptionCodes: string[];
  autoResolve?: boolean;
  isPublic?: boolean;
}): Promise<SavedConfigurationDto> {
  const { data } = await apiClient.post<SavedConfigurationDto>('/api/v1/configurations', payload);
  return data;
}

export async function fetchConfigurationByShareCode(shareCode: string): Promise<SavedConfigurationDto> {
  const { data } = await apiClient.get<SavedConfigurationDto>(
    `/api/v1/configurations/share/${encodeURIComponent(shareCode)}`,
  );
  return data;
}

export async function fetchMyConfigurations(): Promise<SavedConfigurationDto[]> {
  const { data } = await apiClient.get<SavedConfigurationDto[]>('/api/v1/configurations/my');
  return data;
}

export async function deleteMyConfiguration(id: string): Promise<void> {
  await apiClient.delete(`/api/v1/configurations/${encodeURIComponent(id)}`);
}

// ============================================================================
// Phase D — Inventory, Sales (Quotations & Orders) & Payment Sandbox DTOs
// ============================================================================
export interface ShowroomItem {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  openingHours: string;
  availableVehicles: number;
}

export interface ShowroomAvailabilityItem {
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  city: string;
  modelSlug: string;
  availableCount: number;
}

export interface SalesLineItemDto {
  optionCode: string;
  groupCode: string;
  optionName: string;
  retailPriceDelta: number;
  effectivePriceDelta: number;
  isIncludedFree: boolean;
  includedByPackageCode: string | null;
}

export interface QuotationDto {
  id: string;
  quotationCode: string;
  customerId: string;
  customerName: string;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  savedConfigurationId: string | null;
  shareCode: string | null;
  carVariantId: string;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  basePrice: number;
  optionsTotal: number;
  packageSavings: number;
  grandTotal: number;
  depositAmount: number;
  notes: string | null;
  expiresAtUtc: string;
  createdAtUtc: string;
  items: SalesLineItemDto[];
}

export interface OrderStatusHistoryDto {
  id: string;
  fromStatus: string;
  toStatus: string;
  reason: string;
  actorName: string;
  changedAtUtc: string;
}

export interface OrderSagaStateDto {
  currentState: string;
  reservationId: string | null;
  paymentId: string | null;
  compensationReason: string | null;
  requiresReconciliation: boolean;
  reconciliationNote: string | null;
  updatedAtUtc: string;
}

export interface OrderDto {
  id: string;
  orderCode: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  quotationId: string | null;
  savedConfigurationId: string | null;
  shareCode: string | null;
  carVariantId: string;
  brandName: string;
  modelName: string;
  modelSlug: string;
  variantName: string;
  fulfillmentType: 'InStock' | 'MadeToOrder';
  reservationId: string | null;
  inventoryVehicleId: string | null;
  vin: string | null;
  reservationExpiresAtUtc: string | null;
  paymentId: string | null;
  paymentCode: string | null;
  basePrice: number;
  optionsTotal: number;
  packageSavings: number;
  grandTotal: number;
  depositAmount: number;
  status: string;
  allowedNextStatuses: string[];
  notes: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
  sagaState: OrderSagaStateDto | null;
  items: SalesLineItemDto[];
  history: OrderStatusHistoryDto[];
}

export interface PaymentRecordDto {
  id: string;
  paymentCode: string;
  idempotencyKey: string;
  orderId: string;
  orderCode: string;
  customerId: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  status: string;
  isSandbox: boolean;
  failureReason: string | null;
  providerTransactionRef: string | null;
  createdAtUtc: string;
  completedAtUtc: string | null;
  wasIdempotentReplay: boolean;
}

export interface OrderDepositResultDto {
  order: OrderDto;
  payment: PaymentRecordDto;
  compensationTriggered: boolean;
}

export function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { detail?: string; title?: string } | undefined;
    if (data?.detail) return data.detail;
    if (data?.title) return data.title;
  }
  return fallback;
}

export async function fetchShowrooms(): Promise<ShowroomItem[]> {
  const { data } = await apiClient.get<ShowroomItem[]>('/api/v1/showrooms');
  return data;
}

export async function fetchInventoryAvailability(
  modelSlug?: string,
  showroomId?: string,
): Promise<ShowroomAvailabilityItem[]> {
  const { data } = await apiClient.get<ShowroomAvailabilityItem[]>('/api/v1/inventory/availability', {
    params: {
      ...(modelSlug ? { modelSlug } : {}),
      ...(showroomId ? { showroomId } : {}),
    },
  });
  return data;
}

export async function createQuotationApi(payload: {
  showroomId: string;
  carVariantId?: string;
  shareCode?: string;
  selectedOptionCodes?: string[];
  notes?: string;
}): Promise<QuotationDto> {
  const { data } = await apiClient.post<QuotationDto>('/api/v1/quotations', payload);
  return data;
}

export async function fetchMyQuotations(): Promise<QuotationDto[]> {
  const { data } = await apiClient.get<QuotationDto[]>('/api/v1/quotations/my');
  return data;
}

export async function createOrderApi(payload: {
  showroomId: string;
  quotationId?: string;
  carVariantId?: string;
  shareCode?: string;
  selectedOptionCodes?: string[];
  fulfillmentType?: 'InStock' | 'MadeToOrder';
  allowMadeToOrderFallback?: boolean;
  customerPhone?: string;
  notes?: string;
}): Promise<OrderDto> {
  const { data } = await apiClient.post<OrderDto>('/api/v1/orders', payload);
  return data;
}

export async function fetchMyOrders(): Promise<OrderDto[]> {
  const { data } = await apiClient.get<OrderDto[]>('/api/v1/orders/my');
  return data;
}

export async function payOrderDepositApi(
  orderId: string,
  payload: {
    paymentMethod: string;
    simulateOutcome: 'Success' | 'Fail';
  },
  idempotencyKey: string,
): Promise<OrderDepositResultDto> {
  const { data } = await apiClient.post<OrderDepositResultDto>(
    `/api/v1/orders/${encodeURIComponent(orderId)}/deposit`,
    { ...payload, idempotencyKey },
    { headers: { 'Idempotency-Key': idempotencyKey } },
  );
  return data;
}

export async function cancelMyOrderApi(orderId: string, reason?: string): Promise<OrderDto> {
  const { data } = await apiClient.post<OrderDto>(
    `/api/v1/orders/${encodeURIComponent(orderId)}/cancel`,
    { reason: reason ?? null },
  );
  return data;
}

// ============================================================================
// Phase E — Appointments, CMS & Notifications DTOs and APIs
// ============================================================================
export interface AppointmentSlotItem {
  id: string;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  timeSlot: string;
  maxCapacity: number;
  bookedCount: number;
  remainingCapacity: number;
  isActive: boolean;
}

export interface AppointmentItem {
  id: string;
  appointmentCode: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  showroomId: string;
  showroomCode: string;
  showroomName: string;
  appointmentSlotId: string;
  modelSlug: string | null;
  modelName: string | null;
  appointmentType: string;
  scheduledDate: string;
  timeSlot: string;
  status: 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled' | 'NoShow';
  assignedStaffName: string | null;
  notes: string | null;
  cancelReason: string | null;
  createdAtUtc: string;
}

export interface CmsBannerItem {
  id: string;
  title: string;
  subtitle: string | null;
  badgeText: string | null;
  imageUrl: string;
  ctaLabel: string | null;
  ctaUrl: string | null;
  placement: string;
  displayOrder: number;
}

export interface CmsArticleItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  summary: string;
  contentHtml: string;
  coverImageUrl: string | null;
  authorName: string;
  isFeatured: boolean;
  publishedAtUtc: string | null;
}

export interface CmsPromotionItem {
  id: string;
  code: string;
  title: string;
  slug: string;
  summary: string;
  termsHtml: string | null;
  discountLabel: string;
  bannerImageUrl: string | null;
  applicableBrandSlug: string | null;
  startsAtUtc: string;
  endsAtUtc: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  category: string;
  title: string;
  message: string;
  actionUrl: string | null;
  relatedEntityId: string | null;
  isRead: boolean;
  readAtUtc: string | null;
  createdAtUtc: string;
}

export async function fetchAppointmentSlots(
  showroomId?: string,
  date?: string,
): Promise<AppointmentSlotItem[]> {
  const { data } = await apiClient.get<AppointmentSlotItem[]>('/api/v1/appointments/slots', {
    params: { ...(showroomId ? { showroomId } : {}), ...(date ? { date } : {}) },
  });
  return data;
}

export async function bookAppointmentApi(payload: {
  showroomId: string;
  appointmentSlotId: string;
  scheduledDate: string;
  appointmentType: 'TestDrive' | 'Consultation';
  modelSlug?: string | null;
  customerPhone: string;
  notes?: string | null;
}): Promise<AppointmentItem> {
  const { data } = await apiClient.post<AppointmentItem>('/api/v1/appointments', payload);
  return data;
}

export async function fetchMyAppointments(): Promise<AppointmentItem[]> {
  const { data } = await apiClient.get<AppointmentItem[]>('/api/v1/appointments/my');
  return data;
}

export async function cancelMyAppointmentApi(id: string, reason?: string): Promise<AppointmentItem> {
  const { data } = await apiClient.post<AppointmentItem>(
    `/api/v1/appointments/${encodeURIComponent(id)}/cancel`,
    { reason: reason ?? null },
  );
  return data;
}

export async function fetchCmsBanners(placement?: string): Promise<CmsBannerItem[]> {
  const { data } = await apiClient.get<CmsBannerItem[]>('/api/v1/cms/banners', {
    params: placement ? { placement } : undefined,
  });
  return data;
}

export async function fetchCmsArticles(category?: string): Promise<CmsArticleItem[]> {
  const { data } = await apiClient.get<CmsArticleItem[]>('/api/v1/cms/articles', {
    params: category ? { category } : undefined,
  });
  return data;
}

export async function fetchCmsPromotions(brand?: string): Promise<CmsPromotionItem[]> {
  const { data } = await apiClient.get<CmsPromotionItem[]>('/api/v1/cms/promotions', {
    params: brand ? { brand } : undefined,
  });
  return data;
}

export async function fetchMyNotifications(limit = 20): Promise<NotificationItem[]> {
  const { data } = await apiClient.get<NotificationItem[]>('/api/v1/notifications/my', {
    params: { limit },
  });
  return data;
}

export async function fetchUnreadNotificationCount(): Promise<{ unreadCount: number }> {
  const { data } = await apiClient.get<{ unreadCount: number }>('/api/v1/notifications/unread-count');
  return data;
}

export async function markNotificationReadApi(id: string): Promise<void> {
  await apiClient.patch(`/api/v1/notifications/${encodeURIComponent(id)}/read`);
}

export async function markAllNotificationsReadApi(): Promise<{ updated: number }> {
  const { data } = await apiClient.post<{ updated: number }>('/api/v1/notifications/read-all');
  return data;
}
