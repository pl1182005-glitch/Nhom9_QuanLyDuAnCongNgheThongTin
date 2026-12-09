import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { ServiceConfig } from '../../common/config';
import {
  BusinessRuleException,
  ConflictException,
  createPagedResult,
  ForbiddenException,
  NotFoundException,
  type PagedResult,
  UnauthorizedException,
  ValidationServiceException,
} from '../../common/errors';
import { SERVICE_CONFIG_TOKEN, SQL_DB_TOKEN } from '../../common/http';
import { EventRoutingKeys } from '../../common/messaging';
import {
  type CurrentUser,
  hashAspNetPasswordV3,
  PermissionCodes,
  RoleNames,
  signAccessToken,
  verifyAspNetPasswordHash,
} from '../../common/security';
import { isSqlUniqueViolation, type SqlDbService, type SqlExecutor } from '../../common/sql';
import { createUuidV7, isUuid, normalizeGuid, normalizeNullableGuid } from '../../common/uuid';

export interface UserProfileDto {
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
  user: UserProfileDto;
}

export interface IssuedSession {
  response: AuthTokenResponse;
  rawRefreshToken: string;
  refreshExpiresAtUtc: Date;
  csrfToken: string;
}

export interface RoleDto {
  id: string;
  name: string;
  description: string | null;
  isSystemRole: boolean;
  permissions: string[];
}

export interface PermissionDto {
  id: string;
  code: string;
  module: string;
  displayName: string;
}

export interface AuditLogDto {
  id: number;
  userId: string | null;
  userEmail: string | null;
  action: string;
  entityName: string;
  entityId: string;
  correlationId: string | null;
  createdAtUtc: string;
}

const PROTECTED_SUPER_ADMIN_PERMISSIONS: string[] = [
  PermissionCodes.UserManage,
  PermissionCodes.RoleManage,
  PermissionCodes.PermissionManage,
  PermissionCodes.SystemManage,
];

const registerSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ.').max(200),
  password: z.string().min(8, 'Mật khẩu phải có tối thiểu 8 ký tự.').max(100),
  fullName: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự.').max(150),
  phoneNumber: z.string().max(30).optional().nullable(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ.'),
  password: z.string().min(1, 'Mật khẩu không được để trống.'),
});

const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().max(300).optional().nullable(),
  permissionCodes: z.array(z.string()),
});

const updateRolePermsSchema = z.object({
  permissionCodes: z.array(z.string()),
});

const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

const createUserSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ.').max(200),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự.').max(100),
  fullName: z.string().trim().min(2, 'Họ tên tối thiểu 2 ký tự.').max(150),
  phoneNumber: z.string().max(30).optional().nullable(),
  roleNames: z.array(z.string().trim().min(1)).min(1, 'Cần chọn ít nhất một vai trò.'),
  showroomIds: z.array(z.string().uuid()).optional().default([]),
});

const updateUserRolesSchema = z.object({
  roleNames: z.array(z.string().trim().min(1)).min(1, 'Người dùng phải có ít nhất một vai trò.'),
  showroomIds: z.array(z.string().uuid()).optional(),
});

function validateZod<T extends z.ZodTypeAny>(schema: T, body: unknown): z.output<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const errs: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'request';
      (errs[key] ||= []).push(issue.message);
    }
    throw new ValidationServiceException(errs);
  }
  return parsed.data;
}

function generateSecureToken(byteCount: number): string {
  return randomBytes(byteCount).toString('base64');
}

function hashToken(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

interface UserRow {
  Id: string;
  Email: string;
  FullName: string;
  PhoneNumber: string | null;
  PasswordHash: string | null;
  IsActive: boolean;
  LockoutEnabled: boolean;
  LockoutEnd: Date | string | null;
  AccessFailedCount: number;
}

@Injectable()
export class IdentityService {
  constructor(
    @Inject(SQL_DB_TOKEN) private readonly db: SqlDbService,
    @Inject(SERVICE_CONFIG_TOKEN) private readonly config: ServiceConfig,
  ) {}

  async register(body: unknown, ipAddress: string | null, correlationId: string): Promise<UserProfileDto> {
    const req = validateZod(registerSchema, body);
    const normalizedEmailLower = req.email.trim().toLowerCase();
    const normalizedUpper = normalizedEmailLower.toUpperCase();

    const dup = await this.db.queryOne<{ Id: string }>(
      `SELECT TOP (1) [Id] FROM [Users] WHERE ([NormalizedEmail] = @Norm OR [NormalizedUserName] = @Norm) AND [IsDeleted] = 0`,
      { Norm: normalizedUpper },
    );
    if (dup) {
      throw new ConflictException('EMAIL_EXISTS', 'Email này đã được đăng ký tài khoản.');
    }

    const userId = createUuidV7();
    const passwordHash = hashAspNetPasswordV3(req.password);
    const now = new Date();

    try {
      await this.db.withTransaction(async (tx) => {
        const customerRole = await tx.queryOne<{ Id: string }>(
          `SELECT TOP (1) [Id] FROM [Roles] WHERE [NormalizedName] = @RoleName`,
          { RoleName: RoleNames.Customer.toUpperCase() },
        );
        if (!customerRole) {
          throw new BusinessRuleException('ROLE_ASSIGN_FAILED', 'Không tìm thấy vai trò Customer mặc định.');
        }

        await tx.execute(
          `INSERT INTO [Users]
            ([Id], [FullName], [AvatarUrl], [IsActive], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt],
             [UserName], [NormalizedUserName], [Email], [NormalizedEmail], [EmailConfirmed],
             [PasswordHash], [SecurityStamp], [ConcurrencyStamp], [PhoneNumber], [PhoneNumberConfirmed],
             [TwoFactorEnabled], [LockoutEnd], [LockoutEnabled], [AccessFailedCount])
           VALUES
            (@Id, @FullName, NULL, 1, @CreatedAt, NULL, 0, NULL,
             @UserName, @NormalizedUserName, @Email, @NormalizedEmail, 0,
             @PasswordHash, @SecurityStamp, @ConcurrencyStamp, @PhoneNumber, 0,
             0, NULL, 1, 0)`,
          {
            Id: userId,
            FullName: req.fullName,
            CreatedAt: now,
            UserName: normalizedEmailLower,
            NormalizedUserName: normalizedUpper,
            Email: normalizedEmailLower,
            NormalizedEmail: normalizedUpper,
            PasswordHash: passwordHash,
            SecurityStamp: createUuidV7(),
            ConcurrencyStamp: createUuidV7(),
            PhoneNumber: req.phoneNumber?.trim() || null,
          },
        );

        await tx.execute(
          `INSERT INTO [UserRoles] ([UserId], [RoleId]) VALUES (@UserId, @RoleId)`,
          { UserId: userId, RoleId: customerRole.Id },
        );

        await tx.execute(
          `INSERT INTO [AuditLogs] ([UserId], [UserEmailSnapshot], [Action], [EntityName], [EntityId], [IpAddress], [CorrelationId], [CreatedAtUtc])
           VALUES (@UserId, @Email, 'USER_REGISTERED', 'Users', @EntityId, @Ip, @CorrId, @Now)`,
          {
            UserId: userId,
            Email: normalizedEmailLower,
            EntityId: userId,
            Ip: ipAddress,
            CorrId: correlationId,
            Now: now,
          },
        );

        await tx.enqueueOutbox({
          eventType: EventRoutingKeys.UserRegisteredV1,
          producer: 'AUTO360.Identity.API',
          correlationId,
          userId,
          email: normalizedEmailLower,
          fullName: req.fullName,
        });
      });
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('EMAIL_EXISTS', 'Email này đã được đăng ký tài khoản.');
      }
      throw err;
    }

    return this.getProfile(userId);
  }

  async login(body: unknown, ipAddress: string | null): Promise<IssuedSession> {
    const req = validateZod(loginSchema, body);
    const normalizedUpper = req.email.trim().toUpperCase();

    const user = await this.db.queryOne<UserRow>(
      `SELECT TOP (1) [Id], [Email], [FullName], [PhoneNumber], [PasswordHash], [IsActive],
              [LockoutEnabled], [LockoutEnd], [AccessFailedCount]
       FROM [Users]
       WHERE [NormalizedEmail] = @Norm AND [IsDeleted] = 0`,
      { Norm: normalizedUpper },
    );

    if (!user || !user.IsActive) {
      throw new UnauthorizedException('INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
    }

    const now = new Date();
    if (user.LockoutEnabled && user.LockoutEnd) {
      const lockEnd = new Date(user.LockoutEnd);
      if (Number.isFinite(lockEnd.getTime()) && lockEnd.getTime() > now.getTime()) {
        throw new UnauthorizedException(
          'ACCOUNT_LOCKED',
          'Tài khoản tạm bị khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau 15 phút.',
        );
      }
    }

    const valid = verifyAspNetPasswordHash(user.PasswordHash, req.password);
    if (!valid) {
      const nextCount = Number(user.AccessFailedCount || 0) + 1;
      if (user.LockoutEnabled && nextCount >= 5) {
        const lockUntil = new Date(now.getTime() + 15 * 60 * 1000);
        await this.db.execute(
          `UPDATE [Users] SET [AccessFailedCount] = 0, [LockoutEnd] = @LockEnd WHERE [Id] = @Id`,
          { LockEnd: lockUntil, Id: user.Id },
        );
      } else {
        await this.db.execute(
          `UPDATE [Users] SET [AccessFailedCount] = @Count WHERE [Id] = @Id`,
          { Count: nextCount, Id: user.Id },
        );
      }
      throw new UnauthorizedException('INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
    }

    if (Number(user.AccessFailedCount || 0) > 0 || user.LockoutEnd) {
      await this.db.execute(
        `UPDATE [Users] SET [AccessFailedCount] = 0, [LockoutEnd] = NULL WHERE [Id] = @Id`,
        { Id: user.Id },
      );
    }

    const familyId = createUuidV7();
    return this.db.withTransaction((tx) => this.issueSessionTokens(tx, user, familyId, ipAddress));
  }

  async refresh(rawRefreshToken: string, ipAddress: string | null, correlationId: string): Promise<IssuedSession> {
    if (!rawRefreshToken || !rawRefreshToken.trim()) {
      throw new UnauthorizedException('REFRESH_TOKEN_MISSING', 'Thiếu refresh token.');
    }

    const tokenHash = hashToken(rawRefreshToken);
    let reuseInfo: { userId: string; familyId: string } | null = null;

    const rotated = await this.db.withTransaction(async (tx) => {
      const existing = await tx.queryOne<{
        Id: string;
        UserId: string;
        TokenFamilyId: string;
        ExpiresAtUtc: Date;
        RevokedAtUtc: Date | null;
      }>(
        `SELECT [Id], [UserId], [TokenFamilyId], [ExpiresAtUtc], [RevokedAtUtc]
         FROM [RefreshTokens] WHERE [TokenHash] = @Hash`,
        { Hash: tokenHash },
      );

      if (!existing) {
        throw new UnauthorizedException('INVALID_REFRESH_TOKEN', 'Refresh token không hợp lệ.');
      }

      if (existing.RevokedAtUtc !== null && existing.RevokedAtUtc !== undefined) {
        reuseInfo = { userId: existing.UserId, familyId: existing.TokenFamilyId };
        return null;
      }

      const now = new Date();
      if (new Date(existing.ExpiresAtUtc).getTime() <= now.getTime()) {
        throw new UnauthorizedException('REFRESH_TOKEN_EXPIRED', 'Phiên đăng nhập đã hết hạn.');
      }

      const user = await tx.queryOne<UserRow>(
        `SELECT TOP (1) [Id], [Email], [FullName], [PhoneNumber], [PasswordHash], [IsActive],
                [LockoutEnabled], [LockoutEnd], [AccessFailedCount]
         FROM [Users] WHERE [Id] = @Id AND [IsDeleted] = 0`,
        { Id: existing.UserId },
      );
      if (!user || !user.IsActive) {
        throw new UnauthorizedException('USER_INACTIVE', 'Tài khoản không còn hoạt động.');
      }

      const nextRaw = generateSecureToken(64);
      const nextHash = hashToken(nextRaw);

      // Atomic single-use claim: only ONE concurrent request transitions RevokedAtUtc NULL -> timestamp
      const affected = await tx.execute(
        `UPDATE [RefreshTokens]
         SET [RevokedAtUtc] = @Now, [RevokeReason] = 'ROTATED', [ReplacedByTokenHash] = @NewHash
         WHERE [Id] = @Id AND [RevokedAtUtc] IS NULL`,
        { Now: now, NewHash: nextHash, Id: existing.Id },
      );

      if (affected === 0) {
        reuseInfo = { userId: existing.UserId, familyId: existing.TokenFamilyId };
        return null;
      }

      return this.issueSessionTokens(tx, user, existing.TokenFamilyId, ipAddress, nextRaw);
    });

    if (reuseInfo || !rotated) {
      if (reuseInfo) {
        const info = reuseInfo as { userId: string; familyId: string };
        await this.revokeTokenFamilyOnReuse(info.userId, info.familyId, ipAddress, correlationId);
      }
      throw new UnauthorizedException(
        'TOKEN_REUSE_DETECTED',
        'Phát hiện sử dụng lại refresh token đã thu hồi. Toàn bộ phiên đã bị đăng xuất.',
      );
    }

    return rotated;
  }

  async logout(rawRefreshToken: string | undefined, ipAddress: string | null, correlationId: string): Promise<void> {
    if (!rawRefreshToken || !rawRefreshToken.trim()) return;
    const hash = hashToken(rawRefreshToken);

    await this.db.withTransaction(async (tx) => {
      const token = await tx.queryOne<{ Id: string; UserId: string; RevokedAtUtc: Date | null }>(
        `SELECT [Id], [UserId], [RevokedAtUtc] FROM [RefreshTokens] WHERE [TokenHash] = @Hash`,
        { Hash: hash },
      );
      if (token && !token.RevokedAtUtc) {
        const now = new Date();
        await tx.execute(
          `UPDATE [RefreshTokens] SET [RevokedAtUtc] = @Now, [RevokeReason] = 'USER_LOGOUT' WHERE [Id] = @Id`,
          { Now: now, Id: token.Id },
        );
        await tx.execute(
          `INSERT INTO [AuditLogs] ([UserId], [Action], [EntityName], [EntityId], [IpAddress], [CorrelationId], [CreatedAtUtc])
           VALUES (@UserId, 'USER_LOGOUT', 'RefreshTokens', @EntityId, @Ip, @CorrId, @Now)`,
          {
            UserId: token.UserId,
            EntityId: normalizeGuid(token.Id),
            Ip: ipAddress,
            CorrId: correlationId,
            Now: now,
          },
        );
      }
    });
  }

  async getProfile(userId: string): Promise<UserProfileDto> {
    if (!isUuid(userId)) throw new NotFoundException('User', userId);
    const user = await this.db.queryOne<UserRow>(
      `SELECT TOP (1) [Id], [Email], [FullName], [PhoneNumber], [PasswordHash], [IsActive],
              [LockoutEnabled], [LockoutEnd], [AccessFailedCount]
       FROM [Users] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: userId },
    );
    if (!user) throw new NotFoundException('User', userId);
    return this.buildProfile(this.db, user);
  }

  async getAdminProfile(userId: string): Promise<UserProfileDto> {
    if (!isUuid(userId)) {
      throw new UnauthorizedException('USER_INACTIVE', 'Tài khoản không còn hoạt động.');
    }
    const user = await this.db.queryOne<UserRow>(
      `SELECT TOP (1) [Id], [Email], [FullName], [PhoneNumber], [PasswordHash], [IsActive],
              [LockoutEnabled], [LockoutEnd], [AccessFailedCount]
       FROM [Users] WHERE [Id] = @Id AND [IsDeleted] = 0`,
      { Id: userId },
    );
    if (!user || !user.IsActive) {
      throw new UnauthorizedException('USER_INACTIVE', 'Tài khoản không còn hoạt động.');
    }
    const profile = await this.buildProfile(this.db, user);
    if (!profile.roles.includes(RoleNames.SuperAdmin)) {
      throw new ForbiddenException('Cổng quản trị chỉ dành cho tài khoản SuperAdmin.');
    }
    return profile;
  }

  async getUsers(
    page: number,
    pageSize: number,
    roleFilter?: string,
    q?: string,
  ): Promise<PagedResult<UserProfileDto>> {
    const p = Math.max(1, Number.isFinite(page) ? page : 1);
    const ps = Math.min(100, Math.max(1, Number.isFinite(pageSize) ? pageSize : 20));
    const offset = (p - 1) * ps;

    const where: string[] = [`u.[IsDeleted] = 0`];
    const params: Record<string, unknown> = {};

    if (roleFilter && roleFilter.trim()) {
      params.RoleFilter = roleFilter.trim().toUpperCase();
      where.push(
        `EXISTS (SELECT 1 FROM [UserRoles] ur INNER JOIN [Roles] r ON r.[Id] = ur.[RoleId] WHERE ur.[UserId] = u.[Id] AND r.[NormalizedName] = @RoleFilter)`,
      );
    }
    if (q && q.trim()) {
      params.Search = `%${q.trim()}%`;
      where.push(`(u.[Email] LIKE @Search OR u.[FullName] LIKE @Search OR (u.[PhoneNumber] IS NOT NULL AND u.[PhoneNumber] LIKE @Search))`);
    }

    const whereSql = where.join(' AND ');
    const countRow = await this.db.queryOne<{ total: number }>(
      `SELECT COUNT(*) AS total FROM [Users] u WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRow?.total ?? 0);

    const users = await this.db.query<{
      Id: string;
      Email: string;
      FullName: string;
      PhoneNumber: string | null;
      IsActive: boolean;
    }>(
      `SELECT u.[Id], u.[Email], u.[FullName], u.[PhoneNumber], u.[IsActive]
       FROM [Users] u
       WHERE ${whereSql}
       ORDER BY u.[CreatedAt] DESC
       OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY`,
      { ...params, Offset: offset, PageSize: ps },
    );

    if (users.length === 0) {
      return createPagedResult([], p, ps, total);
    }

    const roleRows = await this.db.query<{ UserId: string; RoleName: string }>(
      `SELECT ur.[UserId], r.[Name] AS RoleName
       FROM [UserRoles] ur
       INNER JOIN [Roles] r ON r.[Id] = ur.[RoleId]
       ORDER BY r.[Name] ASC`,
    );
    const showroomRows = await this.db.query<{ UserId: string; ShowroomId: string }>(
      `SELECT [UserId], [ShowroomId] FROM [UserShowroomScopes]`,
    );

    const rolesMap = new Map<string, string[]>();
    for (const r of roleRows) {
      const uid = normalizeGuid(r.UserId);
      const arr = rolesMap.get(uid) || [];
      arr.push(r.RoleName);
      rolesMap.set(uid, arr);
    }

    const showroomsMap = new Map<string, string[]>();
    for (const s of showroomRows) {
      const uid = normalizeGuid(s.UserId);
      const arr = showroomsMap.get(uid) || [];
      const sid = normalizeGuid(s.ShowroomId);
      if (!arr.includes(sid)) arr.push(sid);
      showroomsMap.set(uid, arr);
    }

    const items: UserProfileDto[] = users.map((u) => {
      const uid = normalizeGuid(u.Id);
      return {
        id: uid,
        email: u.Email,
        fullName: u.FullName,
        phoneNumber: u.PhoneNumber ?? null,
        isActive: Boolean(u.IsActive),
        roles: rolesMap.get(uid) || [],
        permissions: [],
        assignedShowroomIds: showroomsMap.get(uid) || [],
      };
    });

    return createPagedResult(items, p, ps, total);
  }

  async createUserByAdmin(
    body: unknown,
    actor: CurrentUser,
    ipAddress: string | null,
    correlationId: string,
  ): Promise<UserProfileDto> {
    const req = validateZod(createUserSchema, body);
    if (!actor.userId) throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng.');

    const normalizedEmailLower = req.email.trim().toLowerCase();
    const normalizedUpper = normalizedEmailLower.toUpperCase();
    const dup = await this.db.queryOne<{ Id: string }>(
      `SELECT TOP (1) [Id] FROM [Users] WHERE ([NormalizedEmail] = @Norm OR [NormalizedUserName] = @Norm) AND [IsDeleted] = 0`,
      { Norm: normalizedUpper },
    );
    if (dup) throw new ConflictException('EMAIL_EXISTS', 'Email này đã được đăng ký tài khoản.');

    const resolvedRoles = await this.resolveRolesWithEscalationCheck(req.roleNames, actor);
    const showroomIds = Array.from(new Set((req.showroomIds || []).map(normalizeGuid)));
    const userId = createUuidV7();
    const passwordHash = hashAspNetPasswordV3(req.password);
    const now = new Date();

    await this.db.withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO [Users]
          ([Id], [FullName], [AvatarUrl], [IsActive], [CreatedAt], [UpdatedAt], [IsDeleted], [DeletedAt],
           [UserName], [NormalizedUserName], [Email], [NormalizedEmail], [EmailConfirmed],
           [PasswordHash], [SecurityStamp], [ConcurrencyStamp], [PhoneNumber], [PhoneNumberConfirmed],
           [TwoFactorEnabled], [LockoutEnd], [LockoutEnabled], [AccessFailedCount])
         VALUES
          (@Id, @FullName, NULL, 1, @CreatedAt, NULL, 0, NULL,
           @UserName, @NormalizedUserName, @Email, @NormalizedEmail, 1,
           @PasswordHash, @SecurityStamp, @ConcurrencyStamp, @PhoneNumber, 0,
           0, NULL, 1, 0)`,
        {
          Id: userId,
          FullName: req.fullName,
          CreatedAt: now,
          UserName: normalizedEmailLower,
          NormalizedUserName: normalizedUpper,
          Email: normalizedEmailLower,
          NormalizedEmail: normalizedUpper,
          PasswordHash: passwordHash,
          SecurityStamp: createUuidV7(),
          ConcurrencyStamp: createUuidV7(),
          PhoneNumber: req.phoneNumber?.trim() || null,
        },
      );

      for (const r of resolvedRoles) {
        await tx.execute(`INSERT INTO [UserRoles] ([UserId], [RoleId]) VALUES (@UserId, @RoleId)`, {
          UserId: userId,
          RoleId: r.Id,
        });
      }

      for (const sid of showroomIds) {
        await tx.execute(
          `INSERT INTO [UserShowroomScopes] ([UserId], [ShowroomId], [AssignedAtUtc]) VALUES (@UserId, @ShowroomId, @Now)`,
          { UserId: userId, ShowroomId: sid, Now: now },
        );
      }

      await tx.execute(
        `INSERT INTO [AuditLogs]
          ([UserId], [UserEmailSnapshot], [Action], [EntityName], [EntityId], [NewValuesJson], [IpAddress], [CorrelationId], [CreatedAtUtc])
         VALUES
          (@ActorId, @ActorEmail, 'USER_CREATED_BY_ADMIN', 'Users', @EntityId, @NewJson, @Ip, @CorrId, @Now)`,
        {
          ActorId: actor.userId,
          ActorEmail: actor.email,
          EntityId: userId,
          NewJson: JSON.stringify({ email: normalizedEmailLower, roles: resolvedRoles.map((r) => r.Name), showroomIds }),
          Ip: ipAddress,
          CorrId: correlationId,
          Now: now,
        },
      );
    });

    return this.getProfile(userId);
  }

  async updateUserRolesAndShowrooms(
    targetUserId: string,
    body: unknown,
    actor: CurrentUser,
    ipAddress: string | null,
    correlationId: string,
  ): Promise<UserProfileDto> {
    if (!isUuid(targetUserId)) throw new NotFoundException('User', targetUserId);
    if (!actor.userId) throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng.');
    const req = validateZod(updateUserRolesSchema, body);

    if (normalizeGuid(targetUserId) === normalizeGuid(actor.userId)) {
      throw new ForbiddenException('Không thể tự thay đổi vai trò của chính tài khoản đang đăng nhập.');
    }

    const resolvedRoles = await this.resolveRolesWithEscalationCheck(req.roleNames, actor);
    const willHaveSuperAdmin = resolvedRoles.some((r) => r.Name === RoleNames.SuperAdmin);

    await this.db.withTransaction(async (tx) => {
      await tx.execute(
        `EXEC sp_getapplock @Resource = 'AUTO360_SuperAdmin_Guard', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;`,
      );

      const user = await tx.queryOne<{ Id: string; Email: string }>(
        `SELECT [Id], [Email] FROM [Users] WHERE [Id] = @Id AND [IsDeleted] = 0`,
        { Id: targetUserId },
      );
      if (!user) throw new NotFoundException('User', targetUserId);

      const oldRoles = await tx.query<{ Name: string }>(
        `SELECT r.[Name] FROM [UserRoles] ur INNER JOIN [Roles] r ON r.[Id] = ur.[RoleId] WHERE ur.[UserId] = @UserId`,
        { UserId: targetUserId },
      );
      const wasSuperAdmin = oldRoles.some((r) => r.Name === RoleNames.SuperAdmin);
      if (wasSuperAdmin && !willHaveSuperAdmin) {
        const countRow = await tx.queryOne<{ cnt: number }>(
          `SELECT COUNT(*) AS cnt FROM [UserRoles] ur
           INNER JOIN [Roles] r ON r.[Id] = ur.[RoleId]
           INNER JOIN [Users] u ON u.[Id] = ur.[UserId]
           WHERE r.[Name] = 'SuperAdmin' AND u.[IsDeleted] = 0 AND u.[IsActive] = 1`,
        );
        if (Number(countRow?.cnt ?? 0) <= 1) {
          throw new BusinessRuleException(
            'LAST_SUPER_ADMIN_PROTECTED',
            'Không được phép gỡ vai trò SuperAdmin khỏi tài khoản SuperAdmin hoạt động cuối cùng.',
          );
        }
      }

      const now = new Date();
      await tx.execute(`DELETE FROM [UserRoles] WHERE [UserId] = @UserId`, { UserId: targetUserId });
      for (const r of resolvedRoles) {
        await tx.execute(`INSERT INTO [UserRoles] ([UserId], [RoleId]) VALUES (@UserId, @RoleId)`, {
          UserId: targetUserId,
          RoleId: r.Id,
        });
      }

      if (req.showroomIds !== undefined) {
        const uniqueShowrooms = Array.from(new Set(req.showroomIds.map(normalizeGuid)));
        await tx.execute(`DELETE FROM [UserShowroomScopes] WHERE [UserId] = @UserId`, { UserId: targetUserId });
        for (const sid of uniqueShowrooms) {
          await tx.execute(
            `INSERT INTO [UserShowroomScopes] ([UserId], [ShowroomId], [AssignedAtUtc]) VALUES (@UserId, @ShowroomId, @Now)`,
            { UserId: targetUserId, ShowroomId: sid, Now: now },
          );
        }
      }

      await tx.execute(
        `INSERT INTO [AuditLogs]
          ([UserId], [UserEmailSnapshot], [Action], [EntityName], [EntityId], [OldValuesJson], [NewValuesJson], [IpAddress], [CorrelationId], [CreatedAtUtc])
         VALUES
          (@ActorId, @ActorEmail, 'USER_ROLES_UPDATED', 'Users', @EntityId, @OldJson, @NewJson, @Ip, @CorrId, @Now)`,
        {
          ActorId: actor.userId,
          ActorEmail: actor.email,
          EntityId: normalizeGuid(targetUserId),
          OldJson: JSON.stringify({ roles: oldRoles.map((r) => r.Name) }),
          NewJson: JSON.stringify({ roles: resolvedRoles.map((r) => r.Name), showroomIds: req.showroomIds }),
          Ip: ipAddress,
          CorrId: correlationId,
          Now: now,
        },
      );

      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.UserPermissionsChangedV1,
        producer: 'AUTO360.Identity.API',
        correlationId,
        userId: normalizeGuid(targetUserId),
        roleId: null,
        roleName: resolvedRoles.map((r) => r.Name).join(','),
        effectivePermissions: [],
      });
    });

    return this.getProfile(targetUserId);
  }

  private async resolveRolesWithEscalationCheck(
    roleNames: string[],
    actor: CurrentUser,
  ): Promise<Array<{ Id: string; Name: string }>> {
    const normalized = Array.from(new Set(roleNames.map((n) => n.trim().toUpperCase()).filter(Boolean)));
    const allRoles = await this.db.query<{ Id: string; Name: string; NormalizedName: string }>(
      `SELECT [Id], [Name], [NormalizedName] FROM [Roles]`,
    );
    const byNorm = new Map(allRoles.map((r) => [r.NormalizedName, r]));
    const resolved: Array<{ Id: string; Name: string }> = [];

    for (const norm of normalized) {
      const found = byNorm.get(norm);
      if (!found) {
        throw new BusinessRuleException('UNKNOWN_ROLE', `Vai trò '${norm}' không tồn tại.`);
      }
      if (found.Name === RoleNames.SuperAdmin && !actor.hasRole(RoleNames.SuperAdmin)) {
        throw new ForbiddenException('Chỉ SuperAdmin mới được gán vai trò SuperAdmin.');
      }
      resolved.push({ Id: found.Id, Name: found.Name });
    }

    // Verify actor possesses every permission granted by the assigned roles
    if (!actor.hasRole(RoleNames.SuperAdmin)) {
      const rolePermRows = await this.db.query<{ RoleId: string; Code: string }>(
        `SELECT rp.[RoleId], p.[Code] FROM [RolePermissions] rp INNER JOIN [Permissions] p ON p.[Id] = rp.[PermissionId]`,
      );
      const selectedRoleIds = new Set(resolved.map((r) => normalizeGuid(r.Id)));
      const grantedCodes = rolePermRows
        .filter((rp) => selectedRoleIds.has(normalizeGuid(rp.RoleId)))
        .map((rp) => rp.Code);
      this.ensureNoSelfEscalation(grantedCodes, actor);
    }

    return resolved;
  }

  async updateUserStatus(
    targetUserId: string,
    body: unknown,
    actor: CurrentUser,
    ipAddress: string | null,
    correlationId: string,
  ): Promise<void> {
    if (!isUuid(targetUserId)) throw new NotFoundException('User', targetUserId);
    const req = validateZod(updateUserStatusSchema, body);
    const actorId = actor.userId;
    if (!actorId) throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng thực hiện.');

    await this.db.withTransaction(async (tx) => {
      await tx.execute(
        `EXEC sp_getapplock @Resource = 'AUTO360_SuperAdmin_Guard', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;`,
      );

      const user = await tx.queryOne<{ Id: string; IsActive: boolean }>(
        `SELECT [Id], [IsActive] FROM [Users] WHERE [Id] = @Id AND [IsDeleted] = 0`,
        { Id: targetUserId },
      );
      if (!user) throw new NotFoundException('User', targetUserId);

      if (!req.isActive) {
        const isSuper = await tx.queryOne<{ found: number }>(
          `SELECT 1 AS found FROM [UserRoles] ur
           INNER JOIN [Roles] r ON r.[Id] = ur.[RoleId]
           WHERE ur.[UserId] = @UserId AND r.[Name] = 'SuperAdmin'`,
          { UserId: targetUserId },
        );
        if (isSuper) {
          const countRow = await tx.queryOne<{ cnt: number }>(
            `SELECT COUNT(*) AS cnt FROM [UserRoles] ur
             INNER JOIN [Roles] r ON r.[Id] = ur.[RoleId]
             INNER JOIN [Users] u ON u.[Id] = ur.[UserId]
             WHERE r.[Name] = 'SuperAdmin' AND u.[IsDeleted] = 0 AND u.[IsActive] = 1`,
          );
          if (Number(countRow?.cnt ?? 0) <= 1) {
            throw new BusinessRuleException(
              'LAST_SUPER_ADMIN_PROTECTED',
              'Không được phép vô hiệu hóa tài khoản SuperAdmin hoạt động cuối cùng.',
            );
          }
        }
      }

      const now = new Date();
      await tx.execute(
        `UPDATE [Users] SET [IsActive] = @IsActive, [UpdatedAt] = @Now WHERE [Id] = @Id`,
        { IsActive: req.isActive ? 1 : 0, Now: now, Id: targetUserId },
      );

      if (!req.isActive) {
        await tx.execute(
          `UPDATE [RefreshTokens] SET [RevokedAtUtc] = @Now, [RevokeReason] = 'USER_DEACTIVATED'
           WHERE [UserId] = @UserId AND [RevokedAtUtc] IS NULL`,
          { Now: now, UserId: targetUserId },
        );
      }

      await tx.execute(
        `INSERT INTO [AuditLogs]
          ([UserId], [UserEmailSnapshot], [Action], [EntityName], [EntityId], [OldValuesJson], [NewValuesJson], [IpAddress], [CorrelationId], [CreatedAtUtc])
         VALUES
          (@ActorId, @ActorEmail, @Action, 'Users', @EntityId, @OldJson, @NewJson, @Ip, @CorrId, @Now)`,
        {
          ActorId: actorId,
          ActorEmail: actor.email,
          Action: req.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
          EntityId: normalizeGuid(targetUserId),
          OldJson: JSON.stringify({ IsActive: Boolean(user.IsActive) }),
          NewJson: JSON.stringify({ IsActive: req.isActive }),
          Ip: ipAddress,
          CorrId: correlationId,
          Now: now,
        },
      );
    });
  }

  async getRoles(): Promise<RoleDto[]> {
    const [roles, rpRows] = await Promise.all([
      this.db.query<{ Id: string; Name: string; Description: string | null; IsSystemRole: boolean }>(
        `SELECT [Id], [Name], [Description], [IsSystemRole] FROM [Roles] ORDER BY [Name] ASC`,
      ),
      this.db.query<{ RoleId: string; Code: string }>(
        `SELECT rp.[RoleId], p.[Code]
         FROM [RolePermissions] rp
         INNER JOIN [Permissions] p ON p.[Id] = rp.[PermissionId]
         ORDER BY p.[Code] ASC`,
      ),
    ]);

    const permMap = new Map<string, string[]>();
    for (const rp of rpRows) {
      const rid = normalizeGuid(rp.RoleId);
      const arr = permMap.get(rid) || [];
      arr.push(rp.Code);
      permMap.set(rid, arr);
    }

    return roles.map((r) => {
      const rid = normalizeGuid(r.Id);
      return {
        id: rid,
        name: r.Name,
        description: r.Description ?? null,
        isSystemRole: Boolean(r.IsSystemRole),
        permissions: permMap.get(rid) || [],
      };
    });
  }

  async createRole(
    body: unknown,
    actor: CurrentUser,
    ipAddress: string | null,
    correlationId: string,
  ): Promise<RoleDto> {
    const req = validateZod(createRoleSchema, body);
    const actorId = actor.userId;
    if (!actorId) throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng thực hiện.');

    const requestedCodes = Array.from(
      new Set(req.permissionCodes.map((c) => c.trim()).filter(Boolean)),
    );
    this.ensureNoSelfEscalation(requestedCodes, actor);

    const name = req.name.trim();
    const normName = name.toUpperCase();
    const dup = await this.db.queryOne<{ Id: string }>(
      `SELECT TOP (1) [Id] FROM [Roles] WHERE [NormalizedName] = @Norm`,
      { Norm: normName },
    );
    if (dup) throw new ConflictException('ROLE_EXISTS', `Vai trò '${name}' đã tồn tại.`);

    const validPerms = await this.resolveAndValidatePermissions(requestedCodes);
    const assignedCodes = validPerms.map((p) => p.Code).sort();
    const roleId = createUuidV7();
    const now = new Date();

    try {
      await this.db.withTransaction(async (tx) => {
        await tx.execute(
          `INSERT INTO [Roles] ([Id], [Name], [NormalizedName], [ConcurrencyStamp], [Description], [IsSystemRole], [CreatedAt])
           VALUES (@Id, @Name, @NormName, @Stamp, @Desc, 0, @Now)`,
          {
            Id: roleId,
            Name: name,
            NormName: normName,
            Stamp: createUuidV7(),
            Desc: req.description?.trim() || null,
            Now: now,
          },
        );

        for (const p of validPerms) {
          await tx.execute(
            `INSERT INTO [RolePermissions] ([RoleId], [PermissionId], [GrantedAt], [GrantedBy])
             VALUES (@RoleId, @PermId, @Now, @ActorId)`,
            { RoleId: roleId, PermId: p.Id, Now: now, ActorId: actorId },
          );
        }

        await tx.execute(
          `INSERT INTO [AuditLogs]
            ([UserId], [UserEmailSnapshot], [Action], [EntityName], [EntityId], [NewValuesJson], [IpAddress], [CorrelationId], [CreatedAtUtc])
           VALUES
            (@ActorId, @ActorEmail, 'ROLE_CREATED', 'Roles', @EntityId, @NewJson, @Ip, @CorrId, @Now)`,
          {
            ActorId: actorId,
            ActorEmail: actor.email,
            EntityId: roleId,
            NewJson: JSON.stringify({ Name: name, Permissions: assignedCodes }),
            Ip: ipAddress,
            CorrId: correlationId,
            Now: now,
          },
        );
      });
    } catch (err) {
      if (isSqlUniqueViolation(err)) {
        throw new ConflictException('ROLE_EXISTS', `Vai trò '${name}' đã tồn tại.`);
      }
      throw err;
    }

    return {
      id: roleId,
      name,
      description: req.description?.trim() || null,
      isSystemRole: false,
      permissions: assignedCodes,
    };
  }

  async updateRolePermissions(
    roleId: string,
    body: unknown,
    actor: CurrentUser,
    ipAddress: string | null,
    correlationId: string,
  ): Promise<RoleDto> {
    if (!isUuid(roleId)) throw new NotFoundException('Role', roleId);
    const req = validateZod(updateRolePermsSchema, body);
    const requestedCodes = Array.from(
      new Set(req.permissionCodes.map((c) => c.trim()).filter(Boolean)),
    );

    this.ensureNoSelfEscalation(requestedCodes, actor);
    const validPerms = await this.resolveAndValidatePermissions(requestedCodes);
    const newCodes = validPerms.map((p) => p.Code).sort();

    return this.db.withTransaction(async (tx) => {
      const role = await tx.queryOne<{
        Id: string;
        Name: string;
        Description: string | null;
        IsSystemRole: boolean;
      }>(`SELECT [Id], [Name], [Description], [IsSystemRole] FROM [Roles] WHERE [Id] = @Id`, {
        Id: roleId,
      });
      if (!role) throw new NotFoundException('Role', roleId);

      if (role.Name === RoleNames.SuperAdmin) {
        const missing = PROTECTED_SUPER_ADMIN_PERMISSIONS.find((c) => !requestedCodes.includes(c));
        if (missing) {
          throw new BusinessRuleException(
            'SUPER_ADMIN_CORE_PERMISSIONS_REQUIRED',
            `Không được gỡ bỏ quyền cốt lõi '${missing}' khỏi vai trò hệ thống SuperAdmin.`,
          );
        }
      }

      const oldRows = await tx.query<{ Code: string }>(
        `SELECT p.[Code] FROM [RolePermissions] rp INNER JOIN [Permissions] p ON p.[Id] = rp.[PermissionId] WHERE rp.[RoleId] = @RoleId`,
        { RoleId: roleId },
      );
      const oldCodes = oldRows.map((x) => x.Code).sort();
      const now = new Date();

      await tx.execute(`DELETE FROM [RolePermissions] WHERE [RoleId] = @RoleId`, { RoleId: roleId });
      for (const p of validPerms) {
        await tx.execute(
          `INSERT INTO [RolePermissions] ([RoleId], [PermissionId], [GrantedAt], [GrantedBy])
           VALUES (@RoleId, @PermId, @Now, @ActorId)`,
          { RoleId: roleId, PermId: p.Id, Now: now, ActorId: actor.userId },
        );
      }

      await tx.execute(
        `INSERT INTO [AuditLogs]
          ([UserId], [UserEmailSnapshot], [Action], [EntityName], [EntityId], [OldValuesJson], [NewValuesJson], [IpAddress], [CorrelationId], [CreatedAtUtc])
         VALUES
          (@ActorId, @ActorEmail, 'ROLE_PERMISSIONS_UPDATED', 'Roles', @EntityId, @OldJson, @NewJson, @Ip, @CorrId, @Now)`,
        {
          ActorId: actor.userId,
          ActorEmail: actor.email,
          EntityId: normalizeGuid(roleId),
          OldJson: JSON.stringify(oldCodes),
          NewJson: JSON.stringify(newCodes),
          Ip: ipAddress,
          CorrId: correlationId,
          Now: now,
        },
      );

      await tx.enqueueOutbox({
        eventType: EventRoutingKeys.UserPermissionsChangedV1,
        producer: 'AUTO360.Identity.API',
        correlationId,
        userId: null,
        roleId: normalizeGuid(roleId),
        roleName: role.Name,
        effectivePermissions: newCodes,
      });

      return {
        id: normalizeGuid(role.Id),
        name: role.Name,
        description: role.Description ?? null,
        isSystemRole: Boolean(role.IsSystemRole),
        permissions: newCodes,
      };
    });
  }

  async getPermissions(): Promise<PermissionDto[]> {
    const rows = await this.db.query<{
      Id: string;
      Code: string;
      Module: string;
      DisplayName: string;
    }>(`SELECT [Id], [Code], [Module], [DisplayName] FROM [Permissions] ORDER BY [Module] ASC, [Code] ASC`);

    return rows.map((p) => ({
      id: normalizeGuid(p.Id),
      code: p.Code,
      module: p.Module,
      displayName: p.DisplayName,
    }));
  }

  async getAuditLogs(page: number, pageSize: number): Promise<PagedResult<AuditLogDto>> {
    const p = Math.max(1, Number.isFinite(page) ? page : 1);
    const ps = Math.min(100, Math.max(1, Number.isFinite(pageSize) ? pageSize : 25));
    const offset = (p - 1) * ps;

    const countRow = await this.db.queryOne<{ total: number }>(`SELECT COUNT(*) AS total FROM [AuditLogs]`);
    const total = Number(countRow?.total ?? 0);

    const rows = await this.db.query<{
      Id: number;
      UserId: string | null;
      UserEmailSnapshot: string | null;
      Action: string;
      EntityName: string;
      EntityId: string;
      CorrelationId: string | null;
      CreatedAtUtc: Date;
    }>(
      `SELECT [Id], [UserId], [UserEmailSnapshot], [Action], [EntityName], [EntityId], [CorrelationId], [CreatedAtUtc]
       FROM [AuditLogs]
       ORDER BY [CreatedAtUtc] DESC
       OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY`,
      { Offset: offset, PageSize: ps },
    );

    const items: AuditLogDto[] = rows.map((a) => ({
      id: Number(a.Id),
      userId: normalizeNullableGuid(a.UserId),
      userEmail: a.UserEmailSnapshot ?? null,
      action: a.Action,
      entityName: a.EntityName,
      entityId: a.EntityId,
      correlationId: a.CorrelationId ?? null,
      createdAtUtc: new Date(a.CreatedAtUtc).toISOString(),
    }));

    return createPagedResult(items, p, ps, total);
  }

  private ensureNoSelfEscalation(requestedCodes: string[], actor: CurrentUser): void {
    const actorPerms = new Set(actor.permissions);
    const unauthorized = requestedCodes.find((code) => !actorPerms.has(code));
    if (unauthorized) {
      throw new ForbiddenException(
        `Không thể tự nâng quyền hoặc cấp quyền '${unauthorized}' mà tài khoản của bạn không sở hữu.`,
      );
    }
  }

  private async resolveAndValidatePermissions(
    requestedCodes: string[],
  ): Promise<Array<{ Id: string; Code: string }>> {
    if (requestedCodes.length === 0) return [];
    const allPerms = await this.db.query<{ Id: string; Code: string }>(
      `SELECT [Id], [Code] FROM [Permissions]`,
    );
    const byCode = new Map(allPerms.map((p) => [p.Code, p]));
    const result: Array<{ Id: string; Code: string }> = [];
    for (const code of requestedCodes) {
      const found = byCode.get(code);
      if (!found) {
        throw new BusinessRuleException(
          'UNKNOWN_PERMISSION_CODE',
          `Mã quyền '${code}' không tồn tại trong hệ thống.`,
        );
      }
      result.push(found);
    }
    return result;
  }

  private async revokeTokenFamilyOnReuse(
    userId: string,
    familyId: string,
    ipAddress: string | null,
    correlationId: string,
  ): Promise<void> {
    await this.db.withTransaction(async (tx) => {
      const now = new Date();
      await tx.execute(
        `UPDATE [RefreshTokens]
         SET [RevokedAtUtc] = @Now, [RevokeReason] = 'TOKEN_REUSE_DETECTED'
         WHERE [TokenFamilyId] = @FamilyId AND [RevokedAtUtc] IS NULL`,
        { Now: now, FamilyId: familyId },
      );
      await tx.execute(
        `INSERT INTO [AuditLogs] ([UserId], [Action], [EntityName], [EntityId], [IpAddress], [CorrelationId], [CreatedAtUtc])
         VALUES (@UserId, 'REFRESH_TOKEN_REUSE_DETECTED', 'RefreshTokens', @EntityId, @Ip, @CorrId, @Now)`,
        {
          UserId: userId,
          EntityId: normalizeGuid(familyId),
          Ip: ipAddress,
          CorrId: correlationId,
          Now: now,
        },
      );
    });
  }

  private async issueSessionTokens(
    tx: SqlExecutor,
    user: UserRow,
    tokenFamilyId: string,
    ipAddress: string | null,
    preGeneratedRawRefresh?: string,
  ): Promise<IssuedSession> {
    const profile = await this.buildProfile(tx, user);
    const { accessToken, expiresAtUtc } = signAccessToken(
      {
        userId: profile.id,
        email: profile.email,
        fullName: profile.fullName,
        roles: profile.roles,
        permissions: profile.permissions,
        showroomIds: profile.assignedShowroomIds,
      },
      this.config.jwt,
    );

    const rawRefreshToken = preGeneratedRawRefresh || generateSecureToken(64);
    const now = new Date();
    const refreshExpiresAtUtc = new Date(
      now.getTime() + this.config.jwt.refreshTokenDays * 24 * 60 * 60 * 1000,
    );

    await tx.execute(
      `INSERT INTO [RefreshTokens]
        ([Id], [UserId], [TokenHash], [TokenFamilyId], [ExpiresAtUtc], [CreatedAtUtc], [CreatedByIp], [RevokedAtUtc], [ReplacedByTokenHash], [RevokeReason])
       VALUES
        (@Id, @UserId, @TokenHash, @TokenFamilyId, @ExpiresAtUtc, @CreatedAtUtc, @CreatedByIp, NULL, NULL, NULL)`,
      {
        Id: createUuidV7(),
        UserId: user.Id,
        TokenHash: hashToken(rawRefreshToken),
        TokenFamilyId: tokenFamilyId,
        ExpiresAtUtc: refreshExpiresAtUtc,
        CreatedAtUtc: now,
        CreatedByIp: ipAddress,
      },
    );

    return {
      response: {
        accessToken,
        expiresAtUtc: expiresAtUtc.toISOString(),
        user: profile,
      },
      rawRefreshToken,
      refreshExpiresAtUtc,
      csrfToken: generateSecureToken(32),
    };
  }

  private async buildProfile(executor: SqlExecutor, user: UserRow): Promise<UserProfileDto> {
    const roleRows = await executor.query<{ Id: string; Name: string }>(
      `SELECT r.[Id], r.[Name]
       FROM [UserRoles] ur
       INNER JOIN [Roles] r ON r.[Id] = ur.[RoleId]
       WHERE ur.[UserId] = @UserId`,
      { UserId: user.Id },
    );

    const roles = roleRows.map((r) => r.Name);
    let permissions: string[] = [];
    if (roleRows.length > 0) {
      const permRows = await executor.query<{ Code: string }>(
        `SELECT DISTINCT p.[Code]
         FROM [UserRoles] ur
         INNER JOIN [RolePermissions] rp ON rp.[RoleId] = ur.[RoleId]
         INNER JOIN [Permissions] p ON p.[Id] = rp.[PermissionId]
         WHERE ur.[UserId] = @UserId
         ORDER BY p.[Code] ASC`,
        { UserId: user.Id },
      );
      permissions = permRows.map((p) => p.Code);
    }

    const showroomRows = await executor.query<{ ShowroomId: string }>(
      `SELECT DISTINCT [ShowroomId] FROM [UserShowroomScopes] WHERE [UserId] = @UserId`,
      { UserId: user.Id },
    );

    return {
      id: normalizeGuid(user.Id),
      email: user.Email,
      fullName: user.FullName,
      phoneNumber: user.PhoneNumber ?? null,
      isActive: Boolean(user.IsActive),
      roles,
      permissions,
      assignedShowroomIds: showroomRows.map((s) => normalizeGuid(s.ShowroomId)),
    };
  }
}
