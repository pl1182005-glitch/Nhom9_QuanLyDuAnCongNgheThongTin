import { describe, expect, it } from 'vitest';
import { ADMIN_PORTAL_PATH, isAdminPortalUser } from './authStore';

describe('authStore admin portal redirect helpers', () => {
  it('points to the static admin portal path', () => {
    expect(ADMIN_PORTAL_PATH).toBe('/admin/');
  });

  it('returns true for SuperAdmin users', () => {
    expect(isAdminPortalUser({ roles: ['SuperAdmin'] })).toBe(true);
    expect(isAdminPortalUser({ roles: ['Customer', 'SuperAdmin'] })).toBe(true);
  });

  it('returns false for non-admin users and empty values', () => {
    expect(isAdminPortalUser({ roles: ['Customer'] })).toBe(false);
    expect(isAdminPortalUser({ roles: ['SalesStaff'] })).toBe(false);
    expect(isAdminPortalUser({ roles: [] })).toBe(false);
    expect(isAdminPortalUser(null)).toBe(false);
    expect(isAdminPortalUser(undefined)).toBe(false);
  });
});
