import axios from 'axios';
import { adminApi } from './adminApi';

interface SessionGrant {
  accessToken: string;
  expiresAtUtc: string;
}

export interface AdminUserProfile {
  id: string;
  email: string;
  fullName: string;
  phoneNumber?: string | null;
  roles: string[];
  permissions: string[];
  assignedShowroomIds: string[];
}

export type AdminAccess =
  | { status: 'checking' | 'denied' | 'signed-out' | 'unavailable' | 'signing-out' | 'signout-failed' }
  | { status: 'authorized'; accessToken: string; renewAt: number; user: AdminUserProfile };

let restoreInFlight: Promise<AdminAccess> | undefined;

async function withAuthSessionLock<T>(operation: () => Promise<T>): Promise<T> {
  return await (navigator.locks?.request('auto360-auth-session', operation) ?? operation());
}

async function verifyAdminSession(grant: SessionGrant): Promise<AdminAccess> {
  const expiresAt = Date.parse(grant?.expiresAtUtc);
  const ttl = expiresAt - Date.now();
  if (!grant?.accessToken || !Number.isFinite(ttl) || ttl <= 0) {
    return { status: 'unavailable' };
  }

  try {
    const { data: user } = await adminApi.get<AdminUserProfile>('/api/v1/auth/admin-session', {
      headers: { Authorization: `Bearer ${grant.accessToken}` },
    });
    if (typeof user?.email !== 'string' || typeof user.fullName !== 'string') return { status: 'unavailable' };
    const normalized: AdminUserProfile = {
      id: user.id ?? '',
      email: user.email,
      fullName: user.fullName,
      phoneNumber: user.phoneNumber ?? null,
      roles: Array.isArray(user.roles) ? user.roles : [],
      permissions: Array.isArray(user.permissions) ? user.permissions : [],
      assignedShowroomIds: Array.isArray(user.assignedShowroomIds) ? user.assignedShowroomIds : [],
    };
    const renewAt = expiresAt - Math.min(30_000, ttl / 2);
    return { status: 'authorized', accessToken: grant.accessToken, renewAt, user: normalized };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 401) return { status: 'signed-out' };
      if (error.response?.status === 403) return { status: 'denied' };
    }
    return { status: 'unavailable' };
  }
}

async function restore(): Promise<AdminAccess> {
  try {
    const grant = await withAuthSessionLock(async () => {
      if (!/(?:^|;\s*)XSRF-TOKEN=/.test(document.cookie)) return null;
      const { data } = await adminApi.post<SessionGrant>('/api/v1/auth/refresh');
      return data;
    });
    return grant ? verifyAdminSession(grant) : { status: 'signed-out' };
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    return { status: status === 401 || status === 403 ? 'signed-out' : 'unavailable' };
  }
}

export function restoreAdminSession(): Promise<AdminAccess> {
  restoreInFlight ??= restore().finally(() => { restoreInFlight = undefined; });
  return restoreInFlight;
}

export async function signInAdmin(email: string, password: string): Promise<AdminAccess> {
  const { data } = await withAuthSessionLock(() => adminApi.post<SessionGrant>('/api/v1/auth/login', { email, password }));
  return verifyAdminSession(data);
}

export async function signOutAdmin(): Promise<void> {
  await restoreInFlight;
  await withAuthSessionLock(() => adminApi.post('/api/v1/auth/logout'));
}

export function adminLoginError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.data?.errorCode === 'ACCOUNT_LOCKED') return 'Tài khoản tạm bị khóa. Vui lòng thử lại sau 15 phút.';
    if (error.response?.status === 401) return 'Email hoặc mật khẩu không chính xác.';
    if (error.response?.status === 429) return 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau.';
  }
  return 'Không thể đăng nhập. Vui lòng thử lại.';
}

export function hasAnyPermission(user: AdminUserProfile | null | undefined, required?: string | string[]): boolean {
  if (!user) return false;
  if (!required || (Array.isArray(required) && required.length === 0)) return true;
  if (user.roles.includes('SuperAdmin')) return true;
  const set = new Set(user.permissions);
  return Array.isArray(required) ? required.some((p) => set.has(p)) : set.has(required);
}
