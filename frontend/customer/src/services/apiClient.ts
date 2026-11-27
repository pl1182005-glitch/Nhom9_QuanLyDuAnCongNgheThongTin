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
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '',
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  timeout: 15000,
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

async function runSingleFlightRefresh(): Promise<string | null> {
  if (!hasCsrfSessionCookie()) return null;

  if (!refreshInFlight) {
    refreshInFlight = apiClient
      .post<AuthTokenResponse>('/api/v1/auth/refresh')
      .then((res) => {
        inMemoryAccessToken = res.data.accessToken;
        onSessionRefreshCallback?.(res.data);
        return res.data.accessToken;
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
      const refreshedToken = await runSingleFlightRefresh();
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
  const { data } = await apiClient.post<AuthTokenResponse>('/api/v1/auth/login', { email, password });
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

export async function refreshSessionApi(): Promise<AuthTokenResponse> {
  const { data } = await apiClient.post<AuthTokenResponse>('/api/v1/auth/refresh');
  return data;
}

export async function logoutApi(): Promise<void> {
  await apiClient.post('/api/v1/auth/logout');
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

export async function fetchCars(params: CarQueryParams = {}): Promise<PagedResponse<CarCardItem>> {
  const { data } = await apiClient.get<PagedResponse<CarCardItem>>('/api/v1/cars', { params });
  return data;
}

export async function fetchFeaturedCars(): Promise<PagedResponse<CarCardItem>> {
  return fetchCars({ featured: true, page: 1, pageSize: 6 });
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
