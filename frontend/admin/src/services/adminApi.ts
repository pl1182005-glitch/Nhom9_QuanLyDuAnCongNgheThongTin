import axios from 'axios';

export const adminApi = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '',
  withCredentials: true,
  timeout: 15000,
});

export interface SystemOverviewDto {
  product: string;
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
}

export interface BrandSummaryDto {
  id: string;
  name: string;
  slug: string;
  country: string;
  modelCount: number;
}

export async function getSystemOverview(): Promise<SystemOverviewDto> {
  const { data } = await adminApi.get<SystemOverviewDto>('/api/v1/system/overview');
  return data;
}

export async function getBrandsSummary(): Promise<BrandSummaryDto[]> {
  const { data } = await adminApi.get<BrandSummaryDto[]>('/api/v1/system/brands-preview');
  return data;
}
