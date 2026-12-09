import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { GlobalProblemDetailsFilter } from '../../common/errors';
import {
  CORRELATION_HEADER,
  correlationIdMiddleware,
  securityHeadersMiddleware,
} from '../../common/http';
import { attachOptionalJwtMiddleware } from '../../common/security';
import { createGatewayModule, defaultGatewayConfig } from './gateway.module';
import { createGatewayProxyMiddleware } from './gateway.proxy';

async function main() {
  const config = defaultGatewayConfig();
  const AppModule = createGatewayModule(config);

  // bodyParser: false is CRITICAL so proxied POST/PUT/PATCH bodies stream directly to downstream services!
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    logger: ['error', 'warn', 'log'],
  });

  app.set('trust proxy', 2);
  app.disable('x-powered-by');
  app.use(cookieParser());
  app.use(securityHeadersMiddleware);
  app.use(correlationIdMiddleware);

  app.enableCors({
    origin: config.corsOrigins.length > 0 ? config.corsOrigins : false,
    credentials: true,
    exposedHeaders: [CORRELATION_HEADER],
  });

  app.use(attachOptionalJwtMiddleware(config.jwt));
  app.use(createGatewayProxyMiddleware(config));
  app.useGlobalFilters(new GlobalProblemDetailsFilter(config.isDevelopment));
  app.enableShutdownHooks();

  const host = process.env.HOST || '127.0.0.1';
  await app.listen(config.port, host);
  if (!process.env.HOST) {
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
    `[AUTO360.Gateway] NestJS Reverse Proxy ready on http://localhost:${config.port} (env=${config.isDevelopment ? 'Development' : 'Production'})`,
  );
}

main().catch((err) => {
  console.error('[AUTO360.Gateway] Fatal startup error:', err);
  process.exit(1);
});
