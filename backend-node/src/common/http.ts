import { Controller, Get, Inject, Optional, Res, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { randomBytes } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { ServiceConfig } from './config';
import { GlobalProblemDetailsFilter } from './errors';
import { attachOptionalJwtMiddleware } from './security';
import type { SqlDbService } from './sql';

export const CORRELATION_HEADER = 'X-Correlation-Id';
export const SERVICE_CONFIG_TOKEN = 'AUTO360_SERVICE_CONFIG';
export const SQL_DB_TOKEN = 'AUTO360_SQL_DB';

export function correlationIdMiddleware(
  req: Request & { correlationId?: string },
  res: Response,
  next: NextFunction,
) {
  const incoming = req.header(CORRELATION_HEADER);
  const correlationId =
    incoming && incoming.trim().length > 0 && incoming.trim().length <= 100
      ? incoming.trim()
      : randomBytes(16).toString('hex');
  req.correlationId = correlationId;
  res.setHeader(CORRELATION_HEADER, correlationId);
  next();
}

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  if (req.path.toLowerCase().startsWith('/storage')) {
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  } else {
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  }
  next();
}

@Controller()
export class HealthController {
  constructor(
    @Inject(SERVICE_CONFIG_TOKEN) private readonly config: ServiceConfig,
    @Optional() @Inject(SQL_DB_TOKEN) private readonly db?: SqlDbService,
  ) {}

  @Get('health/live')
  live() {
    return {
      status: 'Healthy',
      timestampUtc: new Date().toISOString(),
      checks: {},
    };
  }

  @Get(['health/ready', 'health'])
  async ready(@Res() res: Response) {
    const checks: Record<string, { status: string; description: string; data?: Record<string, unknown> }> = {};
    let healthy = true;

    if (this.db && this.config.dbName) {
      const ok = await this.db.canConnect();
      const key = `sqlserver_${this.config.dbName}`;
      if (!ok) {
        healthy = false;
        checks[key] = {
          status: 'Unhealthy',
          description: `Cannot connect to ${this.config.dbName} SQL Server database.`,
        };
      } else {
        checks[key] = {
          status: 'Healthy',
          description: `${this.config.serviceName} DB ready.`,
          ...(this.config.isDevelopment ? { data: { database: this.config.dbName } } : {}),
        };
      }
    }

    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'Healthy' : 'Unhealthy',
      timestampUtc: new Date().toISOString(),
      checks,
    });
  }
}

export async function bootstrapMicroservice(
  AppModule: Type<unknown>,
  config: ServiceConfig,
  configureApp?: (app: NestExpressApplication) => void,
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  app.set('trust proxy', 2);
  app.disable('x-powered-by');
  app.use(cookieParser());
  app.use(securityHeadersMiddleware);
  app.use(correlationIdMiddleware);
  app.use(attachOptionalJwtMiddleware(config.jwt));
  app.useGlobalFilters(new GlobalProblemDetailsFilter(config.isDevelopment));

  if (configureApp) {
    configureApp(app);
  }

  app.enableShutdownHooks();

  const host = process.env.HOST || '127.0.0.1';
  await app.listen(config.port, host);
  if (!process.env.HOST) {
    // Also listen on IPv6 loopback (::1) like Kestrel on http://localhost:PORT so Windows IPv6-first localhost has 0ms latency
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const http = require('node:http') as typeof import('node:http');
    const ipv6Server = http.createServer(app.getHttpAdapter().getInstance());
    ipv6Server.on('error', () => {
      // Ignore if IPv6 loopback is disabled
    });
    ipv6Server.listen(config.port, '::1');
    const closeV6 = () => ipv6Server.close();
    process.once('SIGINT', closeV6);
    process.once('SIGTERM', closeV6);
  }
  console.log(
    `[${config.serviceName}] NestJS ready on http://localhost:${config.port} (env=${config.isDevelopment ? 'Development' : 'Production'})`,
  );
  return app;
}
