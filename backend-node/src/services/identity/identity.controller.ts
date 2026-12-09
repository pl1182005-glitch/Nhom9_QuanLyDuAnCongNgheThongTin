import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import type { ServiceConfig } from '../../common/config';
import { ForbiddenException, UnauthorizedException } from '../../common/errors';
import { SERVICE_CONFIG_TOKEN } from '../../common/http';
import {
  type CurrentUser,
  CurrentUserParam,
  PermissionCodes,
  RequireAuth,
  RequirePermission,
} from '../../common/security';
import { IdentityService, type IssuedSession } from './identity.service';

const REFRESH_COOKIE = 'auto360_rt';
const CSRF_COOKIE = 'XSRF-TOKEN';
const CSRF_HEADER = 'x-xsrf-token';

function getClientIp(req: Request): string | null {
  return req.ip || req.socket?.remoteAddress || null;
}

function validateCsrfDoubleSubmit(req: Request): void {
  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerRaw = req.headers[CSRF_HEADER];
  const headerToken = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;
  if (!cookieToken || !headerToken || !String(cookieToken).trim() || !String(headerToken).trim()) {
    throw new ForbiddenException('Xác thực CSRF token không hợp lệ.');
  }
  const cookieBytes = Buffer.from(String(cookieToken), 'utf8');
  const headerBytes = Buffer.from(String(headerToken), 'utf8');
  if (cookieBytes.length !== headerBytes.length || !timingSafeEqual(cookieBytes, headerBytes)) {
    throw new ForbiddenException('Xác thực CSRF token không hợp lệ.');
  }
}

@Controller('api/v1/auth')
export class AuthController {
  constructor(
    private readonly identityService: IdentityService,
    @Inject(SERVICE_CONFIG_TOKEN) private readonly config: ServiceConfig,
  ) {}

  @Post('register')
  @HttpCode(201)
  async register(
    @Body() body: unknown,
    @Req() req: Request & { correlationId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const profile = await this.identityService.register(
      body,
      getClientIp(req),
      req.correlationId || 'unknown',
    );
    res.setHeader('Location', '/api/v1/auth/me');
    return profile;
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.identityService.login(body, getClientIp(req));
    this.appendSessionCookies(req, res, session);
    return session.response;
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request & { correlationId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    validateCsrfDoubleSubmit(req);
    const rawToken = req.cookies?.[REFRESH_COOKIE];
    if (!rawToken) {
      throw new UnauthorizedException('REFRESH_TOKEN_MISSING', 'Không tìm thấy refresh token cookie.');
    }
    const session = await this.identityService.refresh(
      String(rawToken),
      getClientIp(req),
      req.correlationId || 'unknown',
    );
    this.appendSessionCookies(req, res, session);
    return session.response;
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() req: Request & { correlationId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    if (req.cookies && REFRESH_COOKIE in req.cookies) {
      validateCsrfDoubleSubmit(req);
      await this.identityService.logout(
        String(req.cookies[REFRESH_COOKIE]),
        getClientIp(req),
        req.correlationId || 'unknown',
      );
    }

    const secure = !this.config.isDevelopment || req.secure;
    res.clearCookie(REFRESH_COOKIE, {
      path: '/api/v1/auth',
      httpOnly: true,
      secure,
      sameSite: 'strict',
    });
    res.clearCookie(CSRF_COOKIE, {
      path: '/',
      httpOnly: false,
      secure,
      sameSite: 'strict',
    });
  }

  @Get('me')
  @RequireAuth()
  me(@CurrentUserParam() user: CurrentUser) {
    if (!user.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    return this.identityService.getProfile(user.userId);
  }

  @Get('admin-session')
  @RequireAuth()
  adminSession(
    @CurrentUserParam() user: CurrentUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    if (!user.userId) {
      throw new UnauthorizedException('INVALID_TOKEN', 'Không xác định được người dùng từ JWT.');
    }
    return this.identityService.getAdminProfile(user.userId);
  }

  private appendSessionCookies(req: Request, res: Response, session: IssuedSession) {
    const secure = !this.config.isDevelopment || req.secure;
    res.cookie(REFRESH_COOKIE, session.rawRefreshToken, {
      httpOnly: true,
      secure,
      sameSite: 'strict',
      path: '/api/v1/auth',
      expires: session.refreshExpiresAtUtc,
    });
    res.cookie(CSRF_COOKIE, session.csrfToken, {
      httpOnly: false,
      secure,
      sameSite: 'strict',
      path: '/',
      expires: session.refreshExpiresAtUtc,
    });
  }
}

@Controller('api/v1/users')
export class UsersController {
  constructor(private readonly identityService: IdentityService) {}

  @Get()
  @RequirePermission(PermissionCodes.UserManage)
  getUsers(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('role') role?: string,
    @Query('q') q?: string,
  ) {
    return this.identityService.getUsers(Number(page || 1), Number(pageSize || 20), role, q);
  }

  @Get('customers')
  @RequirePermission(PermissionCodes.CustomerManage)
  getCustomers(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('q') q?: string,
  ) {
    return this.identityService.getUsers(Number(page || 1), Number(pageSize || 20), 'Customer', q);
  }

  @Post()
  @HttpCode(201)
  @RequirePermission(PermissionCodes.UserManage)
  createUser(
    @Body() body: unknown,
    @CurrentUserParam() actor: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.identityService.createUserByAdmin(
      body,
      actor,
      getClientIp(req),
      req.correlationId || 'unknown',
    );
  }

  @Put(':id/roles')
  @RequirePermission(PermissionCodes.UserManage)
  updateRoles(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUserParam() actor: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.identityService.updateUserRolesAndShowrooms(
      id,
      body,
      actor,
      getClientIp(req),
      req.correlationId || 'unknown',
    );
  }

  @Patch(':id/status')
  @HttpCode(204)
  @RequirePermission(PermissionCodes.UserManage)
  async updateStatus(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUserParam() actor: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    await this.identityService.updateUserStatus(
      id,
      body,
      actor,
      getClientIp(req),
      req.correlationId || 'unknown',
    );
  }
}

@Controller('api/v1/roles')
export class RolesController {
  constructor(private readonly identityService: IdentityService) {}

  @Get()
  @RequirePermission(PermissionCodes.RoleManage)
  getRoles() {
    return this.identityService.getRoles();
  }

  @Post()
  @HttpCode(201)
  @RequirePermission(PermissionCodes.RoleManage)
  async createRole(
    @Body() body: unknown,
    @CurrentUserParam() actor: CurrentUser,
    @Req() req: Request & { correlationId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const role = await this.identityService.createRole(
      body,
      actor,
      getClientIp(req),
      req.correlationId || 'unknown',
    );
    res.setHeader('Location', `/api/v1/roles?id=${role.id}`);
    return role;
  }

  @Put(':id/permissions')
  @RequirePermission(PermissionCodes.PermissionManage)
  updatePermissions(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUserParam() actor: CurrentUser,
    @Req() req: Request & { correlationId?: string },
  ) {
    return this.identityService.updateRolePermissions(
      id,
      body,
      actor,
      getClientIp(req),
      req.correlationId || 'unknown',
    );
  }
}

@Controller('api/v1/permissions')
export class PermissionsController {
  constructor(private readonly identityService: IdentityService) {}

  @Get()
  @RequirePermission(PermissionCodes.RoleManage)
  getPermissions() {
    return this.identityService.getPermissions();
  }
}

@Controller('api/v1/audit-logs')
export class AuditLogsController {
  constructor(private readonly identityService: IdentityService) {}

  @Get()
  @RequirePermission(PermissionCodes.AuditView)
  getAuditLogs(@Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.identityService.getAuditLogs(Number(page || 1), Number(pageSize || 25));
  }
}
