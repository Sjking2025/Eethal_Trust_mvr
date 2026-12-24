import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import { ConfigurationError } from "../lib/errors.ts";
import * as schema from "./schema.ts";

declare global {
  var _postgresPool: Pool | undefined;
}

const POOL_MAX_CONNECTIONS = 10;
const POOL_IDLE_TIMEOUT_MS = 30_000;
const POOL_CONNECT_TIMEOUT_MS = 15_000;
const DB_STATEMENT_TIMEOUT_MS = 30_000;
const DB_IDLE_IN_TX_TIMEOUT_MS = 30_000;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

/**
 * Resolves PostgreSQL TLS configuration from `SQL_SSL` and `NODE_ENV`.
 * Remote production hosts default to verified TLS unless explicitly disabled.
 * @nist sc-8 "Transmission confidentiality and integrity"
 */
export function resolveDbSslConfig(
  env: NodeJS.ProcessEnv = process.env
): false | { rejectUnauthorized: true } {
  const rawSsl = (env["SQL_SSL"] ?? "").trim().toLowerCase();
  if (rawSsl === "true" || rawSsl === "require" || rawSsl === "1") {
    return { rejectUnauthorized: true };
  }
  if (rawSsl === "false" || rawSsl === "0" || rawSsl === "disable") {
    return false;
  }
  const host = (env["SQL_HOST"] ?? "").trim().toLowerCase();
  if (env["NODE_ENV"] === "production" && host.length > 0 && !LOCAL_HOSTS.has(host)) {
    return { rejectUnauthorized: true };
  }
  return false;
}

function requireEnvValue(
  env: NodeJS.ProcessEnv,
  key: "SQL_HOST" | "SQL_USER" | "SQL_PASSWORD" | "SQL_DB_NAME"
): string {
  const value = env[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ConfigurationError(`Missing required PostgreSQL configuration: ${key}`);
  }
  return key === "SQL_PASSWORD" ? value : value.trim();
}

/**
 * Validates required runtime PostgreSQL environment variables fail-fast.
 */
export function readDbPoolConfig(
  env: NodeJS.ProcessEnv = process.env
): PoolConfig {
  const required = ["SQL_HOST", "SQL_USER", "SQL_PASSWORD", "SQL_DB_NAME"] as const;
  const missing = required.filter((key) => !(env[key] ?? "").trim());
  if (missing.length > 0) {
    throw new ConfigurationError(
      `Missing required PostgreSQL configuration: ${missing.join(", ")}`
    );
  }

  return {
    host: requireEnvValue(env, "SQL_HOST"),
    user: requireEnvValue(env, "SQL_USER"),
    password: requireEnvValue(env, "SQL_PASSWORD"),
    database: requireEnvValue(env, "SQL_DB_NAME"),
    ssl: resolveDbSslConfig(env),
    max: POOL_MAX_CONNECTIONS,
    idleTimeoutMillis: POOL_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: POOL_CONNECT_TIMEOUT_MS,
    statement_timeout: DB_STATEMENT_TIMEOUT_MS,
    idle_in_transaction_session_timeout: DB_IDLE_IN_TX_TIMEOUT_MS,
  };
}

/**
 * Returns the process-wide PostgreSQL connection pool configured with bounded
 * idle/statement/transaction timeouts and TLS selection for payment stability.
 * @nist sc-5 "Denial-of-service protection"
 * @nist sc-8 "Transmission confidentiality"
 */
export const createPool = () => {
  if (!global._postgresPool) {
    const isTestProcess = Boolean(process.env["VITEST"]);
    const config: PoolConfig = isTestProcess
      ? {
          host: process.env["SQL_HOST"],
          user: process.env["SQL_USER"],
          password: process.env["SQL_PASSWORD"],
          database: process.env["SQL_DB_NAME"],
          ssl: resolveDbSslConfig(),
          max: POOL_MAX_CONNECTIONS,
          idleTimeoutMillis: POOL_IDLE_TIMEOUT_MS,
          connectionTimeoutMillis: POOL_CONNECT_TIMEOUT_MS,
          statement_timeout: DB_STATEMENT_TIMEOUT_MS,
          idle_in_transaction_session_timeout: DB_IDLE_IN_TX_TIMEOUT_MS,
        }
      : readDbPoolConfig();

    global._postgresPool = new Pool(config);

    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
