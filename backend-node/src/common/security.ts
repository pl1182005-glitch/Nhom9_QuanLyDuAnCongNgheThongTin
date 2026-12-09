import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UseGuards,
  applyDecorators,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash, createHmac, pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Request } from 'express';
import type { JwtConfig } from './config';
import { ForbiddenException, UnauthorizedException } from './errors';
import { isUuid, normalizeGuid } from './uuid';

export const MS_ROLE_CLAIM = 'http://schemas.microsoft.com/ws/2008/06/identity/claims/role';
export const INTERNAL_SERVICE_HEADER = 'x-auto360-internal-auth';
export const INTERNAL_MAX_CLOCK_SKEW_SEC = 120;

export const RoleNames = {
  SuperAdmin: 'SuperAdmin',
  ShowroomManager: 'ShowroomManager',
  SalesStaff: 'SalesStaff',
  InventoryStaff: 'InventoryStaff',
  MarketingStaff: 'MarketingStaff',
  Accountant: 'Accountant',
  Content3DManager: 'Content3DManager',
  Customer: 'Customer',
} as const;

export const PermissionCodes = {
  BrandView: 'brand.view',
  BrandCreate: 'brand.create',
  BrandUpdate: 'brand.update',
  BrandDelete: 'brand.delete',
  VehicleView: 'vehicle.view',
  VehicleCreate: 'vehicle.create',
  VehicleUpdate: 'vehicle.update',
  VehicleDelete: 'vehicle.delete',
  VehiclePublish: 'vehicle.publish',
  Asset3DView: 'asset3d.view',
  Asset3DUpload: 'asset3d.upload',
  Asset3DUpdate: 'asset3d.update',
  Asset3DDelete: 'asset3d.delete',
  OptionView: 'option.view',
  OptionCreate: 'option.create',
  OptionUpdate: 'option.update',
  OptionDelete: 'option.delete',
  InventoryView: 'inventory.view',
  InventoryManage: 'inventory.manage',
  OrderView: 'order.view',
  OrderApprove: 'order.approve',
  OrderCancel: 'order.cancel',
  PaymentView: 'payment.view',
  PaymentConfirm: 'payment.confirm',
  PaymentRefund: 'payment.refund',
  AppointmentManage: 'appointment.manage',
  CustomerManage: 'customer.manage',
  ShowroomManage: 'showroom.manage',
  CmsManage: 'cms.manage',
  ReportView: 'report.view',
  ReportExport: 'report.export',
  UserManage: 'user.manage',
  RoleManage: 'role.manage',
  PermissionManage: 'permission.manage',
  AuditView: 'audit.view',
  SystemManage: 'system.manage',
  SystemAllShowrooms: 'system.all_showrooms',
} as const;

export interface CurrentUser {
  isAuthenticated: boolean;
  userId: string | null;
  email: string | null;
  fullName: string | null;
  roles: string[];
  permissions: string[];
  assignedShowroomIds: string[];
  rawAuthHeader?: string;
  hasPermission(permission: string): boolean;
  hasRole(role: string): boolean;
}

export function createAnonymousUser(): CurrentUser {
  return {
    isAuthenticated: false,
    userId: null,
    email: null,
    fullName: null,
    roles: [],
    permissions: [],
    assignedShowroomIds: [],
    hasPermission: () => false,
    hasRole: () => false,
  };
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v));
  if (typeof value === 'string' && value.length > 0) return [value];
  return [];
}

export function verifyAccessToken(token: string, config: JwtConfig): CurrentUser | null {
  try {
    const decoded = jwt.verify(token, config.secretKey, {
      algorithms: ['HS256'],
      issuer: config.issuer,
      audience: config.audience,
      clockTolerance: 30,
    }) as Record<string, unknown>;

    const sub = typeof decoded.sub === 'string' ? decoded.sub : null;
    const userId = sub && isUuid(sub) ? normalizeGuid(sub) : null;
    const email = typeof decoded.email === 'string' ? decoded.email : null;
    const fullName = typeof decoded.full_name === 'string' ? decoded.full_name : null;

    const roles = Array.from(
      new Set([...asStringArray(decoded[MS_ROLE_CLAIM]), ...asStringArray(decoded.role)]),
    );
    const permissions = Array.from(new Set(asStringArray(decoded.perm)));
    const assignedShowroomIds = Array.from(
      new Set(
        asStringArray(decoded.showroom_id)
          .filter((v) => isUuid(v))
          .map((v) => normalizeGuid(v)),
      ),
    );

    const permSet = new Set(permissions);
    const roleSet = new Set(roles);

    return {
      isAuthenticated: Boolean(userId),
      userId,
      email,
      fullName,
      roles,
      permissions,
      assignedShowroomIds,
      hasPermission: (p: string) => permSet.has(p),
      hasRole: (r: string) => roleSet.has(r),
    };
  } catch {
    return null;
  }
}

export function signAccessToken(
  params: {
    userId: string;
    email: string;
    fullName: string;
    roles: string[];
    permissions: string[];
    showroomIds: string[];
  },
  config: JwtConfig,
): { accessToken: string; expiresAtUtc: Date } {
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + config.accessTokenMinutes * 60;
  const payload: Record<string, unknown> = {
    sub: normalizeGuid(params.userId),
    email: params.email,
    jti: randomBytes(16).toString('hex'),
    full_name: params.fullName,
    iss: config.issuer,
    aud: config.audience,
    nbf: nowSec,
    exp: expSec,
  };
  if (params.roles.length === 1) {
    payload[MS_ROLE_CLAIM] = params.roles[0];
  } else if (params.roles.length > 1) {
    payload[MS_ROLE_CLAIM] = params.roles;
  }
  if (params.permissions.length === 1) {
    payload.perm = params.permissions[0];
  } else if (params.permissions.length > 1) {
    payload.perm = params.permissions;
  }
  if (params.showroomIds.length === 1) {
    payload.showroom_id = normalizeGuid(params.showroomIds[0]);
  } else if (params.showroomIds.length > 1) {
    payload.showroom_id = params.showroomIds.map(normalizeGuid);
  }

  const accessToken = jwt.sign(payload, config.secretKey, { algorithm: 'HS256' });
  return { accessToken, expiresAtUtc: new Date(expSec * 1000) };
}

export function attachOptionalJwtMiddleware(jwtConfig: JwtConfig) {
  return (req: Request & { user?: CurrentUser }, _res: unknown, next: () => void) => {
    const authHeader = req.headers.authorization;
    if (authHeader && /^Bearer\s+/i.test(authHeader)) {
      const token = authHeader.slice(7).trim();
      const verified = verifyAccessToken(token, jwtConfig);
      if (verified) {
        verified.rawAuthHeader = authHeader;
        req.user = verified;
      } else {
        req.user = createAnonymousUser();
      }
    } else {
      req.user = createAnonymousUser();
    }
    next();
  };
}

export const PERMISSION_METADATA_KEY = 'auto360:permission';
export const REQUIRE_AUTH_KEY = 'auto360:requireAuth';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request & { user?: CurrentUser }>();
    if (!req.user?.isAuthenticated || !req.user.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Vui lòng đăng nhập để truy cập tài nguyên này.');
    }
    return true;
  }
}

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request & { user?: CurrentUser }>();
    if (!req.user?.isAuthenticated || !req.user.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Vui lòng đăng nhập để truy cập tài nguyên này.');
    }
    const required = this.reflector.getAllAndOverride<string | undefined>(PERMISSION_METADATA_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (required && !req.user.hasPermission(required)) {
      throw new ForbiddenException(`Bạn không có quyền '${required}' để thực hiện thao tác này.`);
    }
    return true;
  }
}

export function RequireAuth() {
  return UseGuards(JwtAuthGuard);
}

export function RequirePermission(permission: string) {
  return applyDecorators(
    SetMetadata(PERMISSION_METADATA_KEY, permission),
    UseGuards(PermissionGuard),
  );
}

export const CurrentUserParam = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): CurrentUser => {
    const req = ctx.switchToHttp().getRequest<Request & { user?: CurrentUser }>();
    return req.user || createAnonymousUser();
  },
);

@Injectable()
export class InternalServiceTokenProvider {
  private readonly derivedKey: Buffer;

  constructor(secretKey: string) {
    this.derivedKey = createHash('sha256')
      .update(`AUTO360-INTERNAL-S2S-V1|${secretKey}`, 'utf8')
      .digest();
  }

  createHeaderValue(serviceName: string): string {
    const sanitized = (serviceName || 'AUTO360_Internal').trim().replace(/\./g, '_');
    const ts = Math.floor(Date.now() / 1000);
    const payload = `${sanitized}.${ts}`;
    const mac = createHmac('sha256', this.derivedKey).update(payload, 'utf8').digest('hex');
    return `${payload}.${mac}`;
  }

  validate(headerValue: string | undefined): { valid: boolean; callerService: string | null } {
    if (!headerValue || !headerValue.trim()) return { valid: false, callerService: null };
    const parts = headerValue.trim().split('.');
    if (parts.length !== 3) return { valid: false, callerService: null };

    const [svc, tsStr, hexSig] = parts;
    if (!svc || svc.length > 64) return { valid: false, callerService: null };
    if (!/^\d+$/.test(tsStr)) return { valid: false, callerService: null };
    const ts = Number.parseInt(tsStr, 10);
    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - ts) > INTERNAL_MAX_CLOCK_SKEW_SEC) {
      return { valid: false, callerService: null };
    }
    if (!/^[0-9a-f]{64}$/i.test(hexSig)) return { valid: false, callerService: null };

    const provided = Buffer.from(hexSig, 'hex');
    const expected = createHmac('sha256', this.derivedKey).update(`${svc}.${ts}`, 'utf8').digest();
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      return { valid: false, callerService: null };
    }
    return { valid: true, callerService: svc };
  }
}

@Injectable()
export class InternalServiceGuard implements CanActivate {
  constructor(private readonly provider: InternalServiceTokenProvider) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request & { internalCallerService?: string }>();
    const rawHeader = req.headers[INTERNAL_SERVICE_HEADER];
    const headerVal = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    const { valid, callerService } = this.provider.validate(headerVal);
    if (!valid) {
      throw new ForbiddenException(
        'Endpoint này chỉ dành cho giao tiếp service-to-service đã xác thực trong hệ thống AUTO360.',
        'INTERNAL_SERVICE_ONLY',
      );
    }
    req.internalCallerService = callerService ?? undefined;
    return true;
  }
}

export function RequireInternalService() {
  return UseGuards(JwtAuthGuard, InternalServiceGuard);
}

export function RequireInternalServiceOnly() {
  return UseGuards(InternalServiceGuard);
}

// =========================================================================
// ASP.NET Core Identity Password Hasher (V3 PBKDF2-HMAC-SHA512 / SHA256 / SHA1 + V2)
// Preserves 100% compatibility with existing Users.PasswordHash in auto360_identity_db!
// =========================================================================
export function hashAspNetPasswordV3(password: string): string {
  const iterCount = 100000;
  const saltSize = 16;
  const numBytesRequested = 32;
  const salt = randomBytes(saltSize);
  const subkey = pbkdf2Sync(password, salt, iterCount, numBytesRequested, 'sha512');

  const output = Buffer.alloc(13 + saltSize + numBytesRequested);
  output[0] = 0x01; // Format marker V3
  output.writeUInt32BE(2, 1); // PRF: KeyDerivationPrf.HMACSHA512 = 2
  output.writeUInt32BE(iterCount, 5);
  output.writeUInt32BE(saltSize, 9);
  salt.copy(output, 13);
  subkey.copy(output, 13 + saltSize);
  return output.toString('base64');
}

export function verifyAspNetPasswordHash(hashedPassword: string | null | undefined, password: string): boolean {
  if (!hashedPassword || !password) return false;
  let decoded: Buffer;
  try {
    decoded = Buffer.from(hashedPassword, 'base64');
  } catch {
    return false;
  }
  if (decoded.length === 0) return false;

  const marker = decoded[0];
  if (marker === 0x01) {
    if (decoded.length < 13) return false;
    const prfCode = decoded.readUInt32BE(1);
    const iterCount = decoded.readUInt32BE(5);
    const saltLength = decoded.readUInt32BE(9);
    if (saltLength < 128 / 8 || decoded.length < 13 + saltLength + 16) return false;

    const digest = prfCode === 2 ? 'sha512' : prfCode === 1 ? 'sha256' : prfCode === 0 ? 'sha1' : null;
    if (!digest) return false;

    const salt = decoded.subarray(13, 13 + saltLength);
    const expectedSubkey = decoded.subarray(13 + saltLength);
    const actualSubkey = pbkdf2Sync(password, salt, iterCount, expectedSubkey.length, digest);
    return actualSubkey.length === expectedSubkey.length && timingSafeEqual(actualSubkey, expectedSubkey);
  }

  if (marker === 0x00 && decoded.length === 49) {
    const salt = decoded.subarray(1, 17);
    const expectedSubkey = decoded.subarray(17, 49);
    const actualSubkey = pbkdf2Sync(password, salt, 1000, 32, 'sha1');
    return timingSafeEqual(actualSubkey, expectedSubkey);
  }

  return false;
}
