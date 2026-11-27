import axios from 'axios';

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

export interface PagedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export async function fetchCatalogSummary(): Promise<CatalogSummaryResponse> {
  const { data } = await apiClient.get<CatalogSummaryResponse>('/api/v1/cars/summary');
  return data;
}

export async function fetchBrands(): Promise<BrandItem[]> {
  const { data } = await apiClient.get<BrandItem[]>('/api/v1/brands');
  return data;
}

export async function fetchFeaturedCars(): Promise<PagedResponse<CarCardItem>> {
  const { data } = await apiClient.get<PagedResponse<CarCardItem>>('/api/v1/cars', {
    params: { featured: true, page: 1, pageSize: 6 },
  });
  return data;
}
