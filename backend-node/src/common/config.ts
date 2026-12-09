import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import services from './services.json';

export type ServiceId = keyof typeof services;

export interface JwtConfig {
  secretKey: string;
  issuer: string;
  audience: string;
  accessTokenMinutes: number;
  refreshTokenDays: number;
}

export interface RabbitMqConfig {
  enabled: boolean;
  hostName: string;
  port: number;
  userName: string;
  password: string;
  virtualHost: string;
  exchangeName: string;
  deadLetterExchange: string;
  outboxPollIntervalSeconds: number;
  outboxBatchSize: number;
  maxOutboxRetries: number;
}

export interface ServiceUrlsConfig {
  identityApi: string;
  catalogApi: string;
  configuratorApi: string;
  inventoryApi: string;
  salesApi: string;
  paymentApi: string;
  appointmentApi: string;
  cmsApi: string;
  notificationApi: string;
}

export interface ServiceConfig {
  serviceId: ServiceId;
  serviceName: string;
  port: number;
  isDevelopment: boolean;
  connectionString: string;
  dbKey?: string;
  dbName?: string;
  jwt: JwtConfig;
  rabbitmq: RabbitMqConfig;
  services: ServiceUrlsConfig;
  allowSandboxSimulation: boolean;
  corsOrigins: string[];
  workspaceRoot: string;
}

interface ServiceMeta {
  serviceName: string;
  defaultPort: number;
  userSecretsId: string;
  dbKey?: string;
  dbName?: string;
}

function findWorkspaceRoot(): string {
  let dir = resolve(__dirname);
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, 'storage')) && existsSync(join(dir, 'frontend'))) {
      return dir;
    }
    const parent = resolve(dir, '..');
    if (parent === dir) break;
    dir = parent;
  }
  return resolve(process.cwd(), '..');
}

function flattenJson(obj: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (obj === null || obj === undefined) return out;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => flattenJson(item, `${prefix}${idx}:`, out));
    return out;
  }
  if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      flattenJson(v, `${prefix}${k}:`, out);
    }
    return out;
  }
  if (prefix) {
    out[prefix.slice(0, -1)] = String(obj);
  }
  return out;
}

function readJsonFileSafe(filePath: string): Record<string, string> {
  if (!existsSync(filePath)) return {};
  try {
    const raw = readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    return flattenJson(parsed);
  } catch {
    return {};
  }
}

function getCaseInsensitive(map: Record<string, string>, key: string): string | undefined {
  const lower = key.toLowerCase();
  for (const [k, v] of Object.entries(map)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  const v = value.trim().toLowerCase();
  if (v === 'true' || v === '1' || v === 'yes') return true;
  if (v === 'false' || v === '0' || v === 'no') return false;
  return fallback;
}

function parseIntSafe(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

export function loadServiceConfig(serviceId: ServiceId): ServiceConfig {
  const meta: ServiceMeta = services[serviceId];
  const workspaceRoot = findWorkspaceRoot();
  const envMode = (process.env.NODE_ENV || process.env.ASPNETCORE_ENVIRONMENT || 'development').toLowerCase();
  const isDevelopment = envMode !== 'production';

  const merged: Record<string, string> = {};

  // Reuse existing local credentials without loading files from the old backend.
  const appData = process.env.APPDATA;
  if (appData && meta.userSecretsId) {
    const secretsFile = join(appData, 'Microsoft', 'UserSecrets', meta.userSecretsId, 'secrets.json');
    Object.assign(merged, readJsonFileSafe(secretsFile));
  }

  // Process environment overrides (.NET double-underscore and colon conventions + standard env vars)
  for (const [key, val] of Object.entries(process.env)) {
    if (val === undefined) continue;
    const matchConn = /^(SQLCONNSTR_|SQLAZURECONNSTR_|MYSQLCONNSTR_|CUSTOMCONNSTR_)(.+)$/.exec(key);
    if (matchConn) {
      merged[`ConnectionStrings:${matchConn[2]}`] = val;
    } else if (key.includes('__')) {
      merged[key.replace(/__/g, ':')] = val;
    } else if (key.includes(':')) {
      merged[key] = val;
    }
  }

  const get = (key: string): string | undefined => getCaseInsensitive(merged, key);
  const serviceUrl = (id: Exclude<ServiceId, 'gateway'>, key: string): string =>
    (process.env[`${id.toUpperCase()}_API_URL`] ||
      get(`ReverseProxy:Clusters:${id}-cluster:Destinations:${id}-1:Address`) ||
      get(`Services:${key}`) ||
      `http://localhost:${services[id].defaultPort}`).replace(/\/$/, '');

  const port = parseIntSafe(process.env.PORT, meta.defaultPort);
  const jwtSecret =
    process.env.JWT_SECRET_KEY || get('Jwt:SecretKey') || '';
  if (!jwtSecret || Buffer.byteLength(jwtSecret, 'utf8') < 32 || /CHANGE_ME/i.test(jwtSecret)) {
    throw new Error(
      `[${meta.serviceName}] Jwt:SecretKey chưa được cấu hình hợp lệ (>= 32 bytes UTF-8 và không chứa CHANGE_ME).`,
    );
  }

  const connectionString = meta.dbKey
    ? process.env[`${serviceId.toUpperCase()}_DB_CONNECTION`] ||
      get(`ConnectionStrings:${meta.dbKey}`) ||
      ''
    : '';

  if (meta.dbKey && (!connectionString || /CHANGE_ME/i.test(connectionString))) {
    throw new Error(
      `[${meta.serviceName}] ConnectionStrings:${meta.dbKey} chưa được cấu hình qua User Secrets hoặc biến môi trường.`,
    );
  }

  const corsOrigins: string[] = [];
  for (let i = 0; i < 20; i++) {
    const origin = get(`Cors:AllowedOrigins:${i}`);
    if (origin) corsOrigins.push(origin);
  }
  if (corsOrigins.length === 0 && isDevelopment) {
    corsOrigins.push('http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175');
  }

  const allowSandboxRaw = process.env.PAYMENTS_ALLOW_SANDBOX_SIMULATION ?? get('Payments:AllowSandboxSimulation');
  const allowSandboxSimulation = parseBool(allowSandboxRaw, isDevelopment);

  return {
    serviceId,
    serviceName: meta.serviceName,
    port,
    isDevelopment,
    connectionString,
    dbKey: meta.dbKey,
    dbName: meta.dbName,
    jwt: {
      secretKey: jwtSecret,
      issuer: process.env.JWT_ISSUER || get('Jwt:Issuer') || 'AUTO360.Identity',
      audience: process.env.JWT_AUDIENCE || get('Jwt:Audience') || 'AUTO360.Platform',
      accessTokenMinutes: parseIntSafe(get('Jwt:AccessTokenMinutes'), 15),
      refreshTokenDays: parseIntSafe(get('Jwt:RefreshTokenDays'), 7),
    },
    rabbitmq: {
      enabled: parseBool(process.env.RABBITMQ_ENABLED ?? get('RabbitMq:Enabled'), false),
      hostName: process.env.RABBITMQ_HOST || get('RabbitMq:HostName') || 'localhost',
      port: parseIntSafe(process.env.RABBITMQ_PORT ?? get('RabbitMq:Port'), 5672),
      userName: process.env.RABBITMQ_USER || get('RabbitMq:UserName') || '',
      password: process.env.RABBITMQ_PASS || get('RabbitMq:Password') || '',
      virtualHost: get('RabbitMq:VirtualHost') || '/',
      exchangeName: get('RabbitMq:ExchangeName') || 'auto360.events',
      deadLetterExchange: get('RabbitMq:DeadLetterExchange') || 'auto360.dlx',
      outboxPollIntervalSeconds: parseIntSafe(get('RabbitMq:OutboxPollIntervalSeconds'), 5),
      outboxBatchSize: parseIntSafe(get('RabbitMq:OutboxBatchSize'), 50),
      maxOutboxRetries: parseIntSafe(get('RabbitMq:MaxOutboxRetries'), 10),
    },
    services: {
      identityApi: serviceUrl('identity', 'IdentityApi'),
      catalogApi: serviceUrl('catalog', 'CatalogApi'),
      configuratorApi: serviceUrl('configurator', 'ConfiguratorApi'),
      inventoryApi: serviceUrl('inventory', 'InventoryApi'),
      salesApi: serviceUrl('sales', 'SalesApi'),
      paymentApi: serviceUrl('payment', 'PaymentApi'),
      appointmentApi: serviceUrl('appointment', 'AppointmentApi'),
      cmsApi: serviceUrl('cms', 'CmsApi'),
      notificationApi: serviceUrl('notification', 'NotificationApi'),
    },
    allowSandboxSimulation,
    corsOrigins,
    workspaceRoot,
  };
}
