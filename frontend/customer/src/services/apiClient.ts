import axios from 'axios';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '',
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export interface SystemOverviewResponse {
  product: string;
  slogan: string;
  phase: string;
  database: string;
  metrics: {
    brands: number;
    carModels: number;
    carVariants: number;
    assets3D: number;
    options: number;
    showrooms: number;
    availableInventory: number;
  };
  serverTimeUtc: string;
}

export interface BrandPreviewItem {
  id: string;
  name: string;
  slug: string;
  country: string;
  description: string | null;
  modelCount: number;
}

export async function fetchSystemOverview(): Promise<SystemOverviewResponse> {
  const { data } = await apiClient.get<SystemOverviewResponse>('/api/v1/system/overview');
  return data;
}

export async function fetchBrandsPreview(): Promise<BrandPreviewItem[]> {
  const { data } = await apiClient.get<BrandPreviewItem[]>('/api/v1/system/brands-preview');
  return data;
}
