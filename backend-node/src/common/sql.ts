import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type * as MssqlTypes from 'mssql';
import { createUuidV7 } from './uuid';

export interface OutboxEventPayload {
  messageId?: string;
  eventType: string;
  version?: string;
  correlationId: string;
  producer: string;
  occurredAtUtc?: string;
  [key: string]: unknown;
}

export interface SqlParamValue {
  type?: MssqlTypes.ISqlTypeFactory | MssqlTypes.ISqlType;
  value: unknown;
}

export type SqlParams = Record<string, unknown | SqlParamValue>;

export interface SqlExecutor {
  query<T = Record<string, unknown>>(sqlText: string, params?: SqlParams): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sqlText: string, params?: SqlParams): Promise<T | null>;
  execute(sqlText: string, params?: SqlParams): Promise<number>;
  enqueueOutbox(event: OutboxEventPayload): Promise<void>;
}

interface ParsedAdoConnection {
  server: string;
  port?: number;
  database: string;
  user?: string;
  password?: string;
  integratedSecurity: boolean;
  encrypt: boolean;
  trustServerCertificate: boolean;
}

export function parseAdoConnectionString(connStr: string): ParsedAdoConnection {
  const kv: Record<string, string> = {};
  for (const part of connStr.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim().toLowerCase();
    const val = trimmed.slice(eq + 1).trim();
    kv[key] = val;
  }

  let rawServer = kv['server'] || kv['data source'] || kv['addr'] || 'localhost';
  rawServer = rawServer.replace(/^(tcp|lpc|np):/i, '');
  let port: number | undefined;
  const commaIdx = rawServer.indexOf(',');
  if (commaIdx !== -1) {
    const p = Number.parseInt(rawServer.slice(commaIdx + 1), 10);
    if (Number.isFinite(p)) port = p;
    rawServer = rawServer.slice(0, commaIdx);
  }

  const database = kv['database'] || kv['initial catalog'] || '';
  const user = kv['user id'] || kv['uid'] || kv['user'];
  const password = kv['password'] || kv['pwd'];
  const integratedRaw = kv['integrated security'] || kv['trusted_connection'] || '';
  const integratedSecurity =
    !user && (/^(true|sspi|yes|1)$/i.test(integratedRaw) || (!user && !password));

  const encryptRaw = kv['encrypt'];
  const encrypt = encryptRaw !== undefined ? /^(true|yes|1|mandatory)$/i.test(encryptRaw) : false;
  const trustRaw = kv['trustservercertificate'] || kv['trust server certificate'];
  const trustServerCertificate = trustRaw !== undefined ? /^(true|yes|1)$/i.test(trustRaw) : true;

  return {
    server: rawServer,
    port,
    database,
    user,
    password,
    integratedSecurity,
    encrypt,
    trustServerCertificate,
  };
}

function isSqlParamWrapper(val: unknown): val is SqlParamValue {
  return (
    typeof val === 'object' &&
    val !== null &&
    'value' in val &&
    'type' in val &&
    Object.keys(val).every((k) => k === 'type' || k === 'value')
  );
}

function bindParams(request: MssqlTypes.Request, params?: SqlParams): void {
  if (!params) return;
  for (const [name, raw] of Object.entries(params)) {
    if (isSqlParamWrapper(raw) && raw.type) {
      request.input(name, raw.type as MssqlTypes.ISqlType, raw.value);
    } else {
      request.input(name, raw as unknown);
    }
  }
}

export function isSqlUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as Record<string, unknown>;
  const numbers: number[] = [];

  const collect = (obj: unknown, depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > 4) return;
    const rec = obj as Record<string, unknown>;
    if (typeof rec.number === 'number') numbers.push(rec.number);
    if (typeof rec.code === 'number') numbers.push(rec.code);
    if (rec.originalError) collect(rec.originalError, depth + 1);
    if (rec.precedingErrors && Array.isArray(rec.precedingErrors)) {
      for (const e of rec.precedingErrors) collect(e, depth + 1);
    }
    if (rec.cause) collect(rec.cause, depth + 1);
  };
  collect(anyErr);

  if (numbers.some((n) => n === 2627 || n === 2601)) return true;

  const msg = String(anyErr.message || '');
  return /duplicate key|UNIQUE KEY|PRIMARY KEY constraint|Cannot insert duplicate/i.test(msg);
}

@Injectable()
export class SqlDbService implements OnModuleDestroy, SqlExecutor {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private driver: any;
  private pool: MssqlTypes.ConnectionPool | null = null;
  private connectPromise: Promise<MssqlTypes.ConnectionPool> | null = null;
  private readonly parsed: ParsedAdoConnection;

  constructor(private readonly connectionString: string) {
    this.parsed = parseAdoConnectionString(connectionString);
  }

  get databaseName(): string {
    return this.parsed.database;
  }

  private async ensurePool(): Promise<MssqlTypes.ConnectionPool> {
    if (this.pool?.connected) return this.pool;
    if (this.connectPromise) return this.connectPromise;

    this.connectPromise = (async () => {
      if (this.parsed.integratedSecurity) {
        // Windows Integrated Security via msnodesqlv8 + ODBC Driver 18/17
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const mssqlNative = require('mssql/msnodesqlv8');
        this.driver = mssqlNative;
        const serverPart = this.parsed.port
          ? `${this.parsed.server},${this.parsed.port}`
          : this.parsed.server;
        const driversToTry = ['ODBC Driver 18 for SQL Server', 'ODBC Driver 17 for SQL Server'];
        let lastErr: unknown;
        for (const odbcDriver of driversToTry) {
          const odbcConn =
            `Driver={${odbcDriver}};Server=${serverPart};Database=${this.parsed.database};` +
            `Trusted_Connection=yes;Encrypt=${this.parsed.encrypt ? 'yes' : 'no'};` +
            `TrustServerCertificate=${this.parsed.trustServerCertificate ? 'yes' : 'no'};`;
          const pool = new mssqlNative.ConnectionPool({
            connectionString: odbcConn,
            pool: { max: 20, min: 0, idleTimeoutMillis: 30000 },
            requestTimeout: 30000,
          });
          try {
            await pool.connect();
            this.pool = pool;
            return pool;
          } catch (err) {
            lastErr = err;
            try {
              await pool.close();
            } catch {
              // ignore
            }
          }
        }
        throw lastErr;
      } else {
        // SQL Login (Docker / Linux / explicit credentials) via pure JS tedious driver
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const mssqlTedious = require('mssql');
        this.driver = mssqlTedious;
        const pool = new mssqlTedious.ConnectionPool({
          server: this.parsed.server,
          port: this.parsed.port || 1433,
          database: this.parsed.database,
          user: this.parsed.user,
          password: this.parsed.password,
          options: {
            encrypt: this.parsed.encrypt,
            trustServerCertificate: this.parsed.trustServerCertificate,
          },
          pool: { max: 20, min: 0, idleTimeoutMillis: 30000 },
          requestTimeout: 30000,
        });
        await pool.connect();
        this.pool = pool;
        return pool;
      }
    })();

    try {
      return await this.connectPromise;
    } finally {
      this.connectPromise = null;
    }
  }

  get sqlTypes(): typeof MssqlTypes {
    if (!this.driver) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      this.driver = this.parsed.integratedSecurity ? require('mssql/msnodesqlv8') : require('mssql');
    }
    return this.driver;
  }

  async canConnect(): Promise<boolean> {
    try {
      const rows = await this.query<{ ok: number }>('SELECT 1 AS ok');
      return rows.length === 1 && rows[0].ok === 1;
    } catch {
      return false;
    }
  }

  async query<T = Record<string, unknown>>(sqlText: string, params?: SqlParams): Promise<T[]> {
    const pool = await this.ensurePool();
    const req = pool.request();
    bindParams(req, params);
    const result = await req.query<T>(sqlText);
    return result.recordset || [];
  }

  async queryOne<T = Record<string, unknown>>(sqlText: string, params?: SqlParams): Promise<T | null> {
    const rows = await this.query<T>(sqlText, params);
    return rows.length > 0 ? rows[0] : null;
  }

  async execute(sqlText: string, params?: SqlParams): Promise<number> {
    const pool = await this.ensurePool();
    const req = pool.request();
    bindParams(req, params);
    const result = await req.query(sqlText);
    return result.rowsAffected?.[0] ?? 0;
  }

  async enqueueOutbox(event: OutboxEventPayload): Promise<void> {
    await insertOutboxRecord(this, event);
  }

  async withTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
    const pool = await this.ensurePool();
    const transaction = new this.driver.Transaction(pool) as MssqlTypes.Transaction;
    await transaction.begin();

    // Serialize operations on the same SQL Server transaction connection so Promise.all never throws TransactionError
    let queue: Promise<unknown> = Promise.resolve();
    const runSerialized = <R>(op: () => Promise<R>): Promise<R> => {
      const next = queue.then(op, op);
      queue = next.catch(() => {});
      return next;
    };

    const txExecutor: SqlExecutor = {
      query: <R = Record<string, unknown>>(sqlText: string, params?: SqlParams): Promise<R[]> =>
        runSerialized(async () => {
          const req = new this.driver.Request(transaction) as MssqlTypes.Request;
          bindParams(req, params);
          const result = await req.query<R>(sqlText);
          return result.recordset || [];
        }),
      queryOne: async <R = Record<string, unknown>>(sqlText: string, params?: SqlParams): Promise<R | null> => {
        const rows = await txExecutor.query<R>(sqlText, params);
        return rows.length > 0 ? rows[0] : null;
      },
      execute: (sqlText: string, params?: SqlParams): Promise<number> =>
        runSerialized(async () => {
          const req = new this.driver.Request(transaction) as MssqlTypes.Request;
          bindParams(req, params);
          const result = await req.query(sqlText);
          return result.rowsAffected?.[0] ?? 0;
        }),
      enqueueOutbox: async (event: OutboxEventPayload): Promise<void> => {
        await insertOutboxRecord(txExecutor, event);
      },
    };

    let committed = false;
    try {
      const value = await fn(txExecutor);
      await transaction.commit();
      committed = true;
      return value;
    } catch (err) {
      if (!committed) {
        try {
          await transaction.rollback();
        } catch {
          // ignore rollback error when connection already aborted
        }
      }
      throw err;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      try {
        await this.pool.close();
      } catch {
        // ignore close error
      }
      this.pool = null;
    }
  }
}

async function insertOutboxRecord(executor: SqlExecutor, event: OutboxEventPayload): Promise<void> {
  const id = createUuidV7();
  const messageId = event.messageId || createUuidV7();
  const version = event.version || 'v1';
  const occurredAtUtc = event.occurredAtUtc ? new Date(event.occurredAtUtc) : new Date();
  const now = new Date();
  const payload = JSON.stringify({
    ...event,
    messageId,
    version,
    occurredAtUtc: occurredAtUtc.toISOString(),
  });

  await executor.execute(
    `INSERT INTO [OutboxMessages]
      ([Id], [MessageId], [EventType], [EventVersion], [CorrelationId], [Producer], [PayloadJson], [OccurredAtUtc], [CreatedAtUtc], [ProcessedAtUtc], [RetryCount], [NextAttemptAtUtc], [LastError])
     VALUES
      (@Id, @MessageId, @EventType, @EventVersion, @CorrelationId, @Producer, @PayloadJson, @OccurredAtUtc, @CreatedAtUtc, NULL, 0, @NextAttemptAtUtc, NULL)`,
    {
      Id: id,
      MessageId: messageId,
      EventType: event.eventType,
      EventVersion: version,
      CorrelationId: event.correlationId,
      Producer: event.producer,
      PayloadJson: payload,
      OccurredAtUtc: occurredAtUtc,
      CreatedAtUtc: now,
      NextAttemptAtUtc: now,
    },
  );
}
