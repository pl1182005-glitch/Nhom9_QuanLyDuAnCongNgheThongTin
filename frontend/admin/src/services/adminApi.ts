import axios from 'axios';

export const adminApi = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '',
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  timeout: 15000,
});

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
  modelCount: number;
}

export interface GatewayInfoDto {
  service: string;
  proxy: string;
  architecture: string;
  routes: string[];
}

export async function getCatalogSummary(): Promise<CatalogSummaryDto> {
  const { data } = await adminApi.get<CatalogSummaryDto>('/api/v1/cars/summary');
  return data;
}

export async function getBrandsSummary(): Promise<BrandSummaryDto[]> {
  const { data } = await adminApi.get<BrandSummaryDto[]>('/api/v1/brands');
  return data;
}

export async function getGatewayInfo(): Promise<GatewayInfoDto> {
  const { data } = await adminApi.get<GatewayInfoDto>('/gateway/info');
  return data;
}
