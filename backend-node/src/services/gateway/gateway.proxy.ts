import httpProxy from 'http-proxy';
import type { NextFunction, Request, Response } from 'express';
import type { ServiceConfig } from '../../common/config';
import { buildProblemDetails } from '../../common/errors';
import { CORRELATION_HEADER } from '../../common/http';
import { type CurrentUser, verifyAccessToken } from '../../common/security';

type RateLimitPolicy = 'gateway-default' | 'gateway-auth' | 'gateway-checkout';

interface GatewayRouteRule {
  target: string;
  requireAuth: boolean;
  rateLimit: RateLimitPolicy;
  methods?: string[];
  match: (pathname: string) => boolean;
}

class FixedWindowRateLimiter {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  check(key: string, limit: number, windowMs = 60_000): boolean {
    const now = Date.now();
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      if (this.buckets.size > 10_000) {
        for (const [k, v] of this.buckets.entries()) {
          if (v.resetAt <= now) this.buckets.delete(k);
        }
      }
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (existing.count >= limit) return false;
    existing.count++;
    return true;
  }
}

function buildRouteTable(config: ServiceConfig): GatewayRouteRule[] {
  const s = config.services;
  return [
    // Identity
    {
      target: s.identityApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      match: (p) => p === '/api/v1/auth/admin-session',
    },
    {
      target: s.identityApi,
      requireAuth: false,
      rateLimit: 'gateway-auth',
      match: (p) => p.startsWith('/api/v1/auth/'),
    },
    {
      target: s.identityApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      match: (p) => /^\/api\/v1\/(users|roles|permissions|audit-logs)(\/|$)/.test(p),
    },
    // Catalog
    {
      target: s.catalogApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      methods: ['GET', 'HEAD', 'OPTIONS'],
      match: (p) => p === '/api/v1/brands/manage' || p === '/api/v1/cars/manage' || p === '/api/v1/assets3d',
    },
    {
      target: s.catalogApi,
      requireAuth: false,
      rateLimit: 'gateway-default',
      methods: ['GET', 'HEAD', 'OPTIONS'],
      match: (p) => /^\/api\/v1\/(brands|segments|cars|variants|assets3d)(\/|$)/.test(p),
    },
    {
      target: s.catalogApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      methods: ['POST', 'PUT', 'PATCH', 'DELETE'],
      match: (p) => /^\/api\/v1\/(brands|segments|cars|variants|assets3d)(\/|$)/.test(p),
    },
    {
      target: s.catalogApi,
      requireAuth: false,
      rateLimit: 'gateway-default',
      match: (p) => p.startsWith('/storage/'),
    },
    // Configurator
    {
      target: s.configuratorApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      methods: ['GET', 'HEAD', 'OPTIONS'],
      match: (p) => p === '/api/v1/options/manage',
    },
    {
      target: s.configuratorApi,
      requireAuth: false,
      rateLimit: 'gateway-default',
      methods: ['GET', 'HEAD', 'OPTIONS'],
      match: (p) => p.startsWith('/api/v1/options/'),
    },
    {
      target: s.configuratorApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      methods: ['POST', 'PUT', 'PATCH', 'DELETE'],
      match: (p) => /^\/api\/v1\/options(\/|$)/.test(p),
    },
    {
      target: s.configuratorApi,
      requireAuth: false,
      rateLimit: 'gateway-default',
      methods: ['POST', 'OPTIONS'],
      match: (p) => p === '/api/v1/configurations/evaluate',
    },
    {
      target: s.configuratorApi,
      requireAuth: false,
      rateLimit: 'gateway-default',
      methods: ['GET', 'HEAD', 'OPTIONS'],
      match: (p) => /^\/api\/v1\/configurations\/share\/[^/]+$/.test(p),
    },
    {
      target: s.configuratorApi,
      requireAuth: false,
      rateLimit: 'gateway-auth',
      methods: ['POST', 'OPTIONS'],
      match: (p) => p === '/api/v1/configurations',
    },
    {
      target: s.configuratorApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      match: (p) => p.startsWith('/api/v1/configurations/'),
    },
    // Inventory (internal /api/v1/inventory/reservations* intentionally NOT matched -> 404!)
    {
      target: s.inventoryApi,
      requireAuth: false,
      rateLimit: 'gateway-default',
      methods: ['GET', 'HEAD', 'OPTIONS'],
      match: (p) => p === '/api/v1/showrooms',
    },
    {
      target: s.inventoryApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      match: (p) => p === '/api/v1/showrooms/manage' || /^\/api\/v1\/showrooms(\/|$)/.test(p),
    },
    {
      target: s.inventoryApi,
      requireAuth: false,
      rateLimit: 'gateway-default',
      methods: ['GET', 'HEAD', 'OPTIONS'],
      match: (p) => p === '/api/v1/inventory/availability',
    },
    {
      target: s.inventoryApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      match: (p) => /^\/api\/v1\/inventory\/vehicles(\/|$)/.test(p),
    },
    // Sales
    {
      target: s.salesApi,
      requireAuth: true,
      rateLimit: 'gateway-checkout',
      methods: ['POST', 'OPTIONS'],
      match: (p) => p === '/api/v1/orders' || /^\/api\/v1\/orders\/[^/]+\/deposit$/.test(p),
    },
    {
      target: s.salesApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      match: (p) => /^\/api\/v1\/(quotations|orders)(\/|$)/.test(p),
    },
    // Payment (internal /api/v1/payments/deposit intentionally NOT matched -> 404!)
    {
      target: s.paymentApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      methods: ['GET', 'HEAD', 'OPTIONS'],
      match: (p) => p === '/api/v1/payments/my' || p === '/api/v1/payments',
    },
    {
      target: s.paymentApi,
      requireAuth: true,
      rateLimit: 'gateway-checkout',
      methods: ['POST', 'OPTIONS'],
      match: (p) => /^\/api\/v1\/payments\/[^/]+\/refund$/.test(p),
    },
    // Appointment (Phase E)
    {
      target: s.appointmentApi,
      requireAuth: false,
      rateLimit: 'gateway-default',
      methods: ['GET', 'HEAD', 'OPTIONS'],
      match: (p) => p === '/api/v1/appointments/slots',
    },
    {
      target: s.appointmentApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      match: (p) => /^\/api\/v1\/appointments(\/|$)/.test(p),
    },
    // CMS (Phase E)
    {
      target: s.cmsApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      methods: ['GET', 'HEAD', 'OPTIONS'],
      match: (p) =>
        p === '/api/v1/cms/banners/manage' ||
        p === '/api/v1/cms/articles/manage' ||
        p === '/api/v1/cms/promotions/manage' ||
        p === '/api/v1/cms/pages' ||
        p === '/api/v1/cms/settings',
    },
    {
      target: s.cmsApi,
      requireAuth: false,
      rateLimit: 'gateway-default',
      methods: ['GET', 'HEAD', 'OPTIONS'],
      match: (p) => /^\/api\/v1\/cms\/(banners|articles|promotions|pages|settings\/public)(\/|$)/.test(p),
    },
    {
      target: s.cmsApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      methods: ['POST', 'PUT', 'PATCH', 'DELETE'],
      match: (p) => /^\/api\/v1\/cms(\/|$)/.test(p),
    },
    // Notification (Phase E — internal /api/v1/notifications/internal/* intentionally NOT matched -> 404!)
    {
      target: s.notificationApi,
      requireAuth: true,
      rateLimit: 'gateway-default',
      match: (p) =>
        /^\/api\/v1\/notifications(\/|$)/.test(p) &&
        !p.startsWith('/api/v1/notifications/internal'),
    },
  ];
}

export function createGatewayProxyMiddleware(config: ServiceConfig) {
  const routes = buildRouteTable(config);
  const limiter = new FixedWindowRateLimiter();
  const proxy = httpProxy.createProxyServer({
    changeOrigin: true,
    xfwd: true,
    proxyTimeout: 25_000,
    timeout: 25_000,
  });

  proxy.on('error', (err, req, res) => {
    const expressReq = req as Request & { correlationId?: string };
    const expressRes = res as Response;
    if (expressRes && typeof expressRes.writeHead === 'function' && !expressRes.headersSent) {
      expressRes
        .status(502)
        .contentType('application/problem+json')
        .json(
          buildProblemDetails(
            502,
            'Bad Gateway',
            'DOWNSTREAM_UNAVAILABLE',
            `Dịch vụ đích tạm thời không phản hồi: ${err.message}`,
            expressReq.path || '/',
            expressReq.correlationId || 'unknown',
          ),
        );
    }
  });

  return (req: Request & { user?: CurrentUser; correlationId?: string }, res: Response, next: NextFunction) => {
    const pathname = req.path || '/';
    if (
      pathname === '/health' ||
      pathname === '/health/live' ||
      pathname === '/health/ready' ||
      pathname === '/gateway/info'
    ) {
      return next();
    }

    // Edge JWT Defense: reject invalid/expired Bearer token immediately at Gateway edge
    const authHeader = req.headers.authorization;
    if (authHeader && /^Bearer\s+/i.test(authHeader)) {
      const token = authHeader.slice(7).trim();
      const verified = verifyAccessToken(token, config.jwt);
      if (!verified) {
        res
          .status(401)
          .contentType('application/problem+json')
          .json(
            buildProblemDetails(
              401,
              'Token không hợp lệ hoặc đã hết hạn',
              'INVALID_TOKEN',
              'JWT Bearer token không vượt qua bước xác thực tại API Gateway.',
              pathname,
              req.correlationId || 'unknown',
            ),
          );
        return;
      }
      req.user = verified;
    }

    const method = req.method.toUpperCase();
    const matched = routes.find(
      (r) => r.match(pathname) && (!r.methods || r.methods.includes(method)),
    );
    if (!matched) {
      res
        .status(404)
        .contentType('application/problem+json')
        .json(
          buildProblemDetails(
            404,
            'Không tìm thấy tuyến API',
            'ROUTE_NOT_FOUND',
            `Tuyến '${method} ${pathname}' không tồn tại trên API Gateway.`,
            pathname,
            req.correlationId || 'unknown',
          ),
        );
      return;
    }

    // Rate limiting
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const userId = req.user?.isAuthenticated ? req.user.userId : null;
    let allowed = true;
    if (matched.rateLimit === 'gateway-auth') {
      allowed = limiter.check(`auth-ip:${ip}`, 25);
    } else if (matched.rateLimit === 'gateway-checkout') {
      allowed = limiter.check(userId ? `checkout-user:${userId}` : `checkout-ip:${ip}`, 30);
    } else {
      allowed = limiter.check(userId ? `user:${userId}` : `ip:${ip}`, 120);
    }

    if (!allowed) {
      res
        .status(429)
        .contentType('application/problem+json')
        .json(
          buildProblemDetails(
            429,
            'Quá giới hạn tần suất yêu cầu',
            'RATE_LIMIT_EXCEEDED',
            'Bạn gửi quá nhiều yêu cầu trong một phút. Vui lòng thử lại sau.',
            pathname,
            req.correlationId || 'unknown',
          ),
        );
      return;
    }

    if (matched.requireAuth && method !== 'OPTIONS' && !req.user?.isAuthenticated) {
      res
        .status(401)
        .contentType('application/problem+json')
        .json(
          buildProblemDetails(
            401,
            'Yêu cầu xác thực',
            'UNAUTHORIZED',
            'Vui lòng đăng nhập trước khi truy cập tuyến API này.',
            pathname,
            req.correlationId || 'unknown',
          ),
        );
      return;
    }

    if (req.correlationId) {
      req.headers[CORRELATION_HEADER.toLowerCase()] = req.correlationId;
    }

    proxy.web(req, res, { target: matched.target });
  };
}
