import crypto from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ZodError } from "zod";
import { redactSensitiveText } from "./pii.ts";

export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(
    message: string,
    code: string,
    statusCode = 500,
    details?: unknown,
    options?: { cause?: unknown }
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationError extends AppError {
  constructor(
    message = "Request validation failed",
    details?: unknown,
    options?: { cause?: unknown }
  ) {
    super(message, "VALIDATION_ERROR", 422, details, options);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required", code = "UNAUTHORIZED") {
    super(message, code, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Access denied", code = "FORBIDDEN") {
    super(message, code, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string | number) {
    const suffix = id !== undefined ? `: ${id}` : "";
    super(`${resource} not found${suffix}`, "NOT_FOUND", 404);
  }
}

export class ConflictError extends AppError {
  constructor(
    message: string,
    code = "CONFLICT",
    options?: { cause?: unknown }
  ) {
    super(message, code, 409, undefined, options);
  }
}

export class RateLimitError extends AppError {
  public readonly retryAfterSec: number;

  constructor(retryAfterSec: number) {
    super("Rate limit exceeded. Please retry shortly.", "RATE_LIMITED", 429, {
      retry_after_sec: retryAfterSec,
    });
    this.retryAfterSec = retryAfterSec;
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(
    message = "Service temporarily unavailable",
    code = "SERVICE_UNAVAILABLE",
    options?: { cause?: unknown }
  ) {
    super(message, code, 503, undefined, options);
  }
}

export class ConfigurationError extends AppError {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, "CONFIGURATION_ERROR", 500, undefined, options);
  }
}

export class DatabaseError extends AppError {
  constructor(
    message = "Database operation failed. Please try again later.",
    code = "DATABASE_ERROR",
    statusCode = 500,
    options?: { cause?: unknown }
  ) {
    super(message, code, statusCode, undefined, options);
  }
}

export type Result<T, E = AppError> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

const PG_SQLSTATE_REGEX = /^[0-9A-Z]{5}$/;
const TRANSIENT_PG_CODES = new Set([
  "40001", // serialization_failure
  "40P01", // deadlock_detected
  "55P03", // lock_not_available
  "53300", // too_many_connections
  "53400", // configuration_limit_exceeded
  "57014", // query_canceled / statement_timeout
  "57P03", // cannot_connect_now
  "08000", // connection_exception
  "08001", // sqlclient_unable_to_establish_sqlconnection
  "08003", // connection_does_not_exist
  "08006", // connection_failure
]);
const TRANSIENT_NODE_CODES = new Set([
  "ECONNRESET",
  "ETIMEDOUT",
  "EPIPE",
  "ECONNREFUSED",
]);

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readErrorStringProp(error: unknown, key: string): string | undefined {
  if (!isUnknownRecord(error)) return undefined;
  const val = error[key];
  return typeof val === "string" ? val : undefined;
}

/**
 * Walks an error and its ES2022 `.cause` chain (e.g. Drizzle wrapping `pg`)
 * to extract a PostgreSQL 5-character SQLSTATE code if present.
 */
export function extractPgErrorCode(error: unknown, maxDepth = 4): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < maxDepth && current !== undefined; depth += 1) {
    const code = readErrorStringProp(current, "code");
    if (code && PG_SQLSTATE_REGEX.test(code)) {
      return code;
    }
    if (isUnknownRecord(current) && "cause" in current) {
      current = current["cause"];
    } else {
      break;
    }
  }
  return undefined;
}

export function isTransientPgError(error: unknown): boolean {
  const pgCode = extractPgErrorCode(error);
  if (pgCode && TRANSIENT_PG_CODES.has(pgCode)) {
    return true;
  }
  const sysCode = readErrorStringProp(error, "code");
  if (sysCode && TRANSIENT_NODE_CODES.has(sysCode)) {
    return true;
  }
  return error instanceof ServiceUnavailableError;
}

/**
 * Translates raw PostgreSQL / Drizzle exceptions into typed `AppError` instances
 * while keeping SQL internals strictly out of client-visible messages.
 */
export function mapPgErrorToAppError(error: unknown, context: string): AppError {
  if (error instanceof AppError) {
    return error;
  }
  const pgCode = extractPgErrorCode(error);
  if (pgCode === "23505") {
    return new ConflictError(
      "A conflicting record already exists.",
      "DUPLICATE_RECORD",
      { cause: error }
    );
  }
  if (pgCode === "23001" || pgCode === "23503") {
    return new ConflictError(
      "Referenced record constraint prevented this operation.",
      "FOREIGN_KEY_CONFLICT",
      { cause: error }
    );
  }
  if (
    pgCode === "23514" ||
    pgCode === "22P02" ||
    pgCode === "23502" ||
    pgCode === "22001" ||
    pgCode === "22003"
  ) {
    return new ValidationError(
      "Input violated database integrity constraints.",
      undefined,
      { cause: error }
    );
  }
  if (isTransientPgError(error)) {
    return new ServiceUnavailableError(
      "Database is temporarily busy. Please retry shortly.",
      "DB_TEMPORARILY_UNAVAILABLE",
      { cause: error }
    );
  }
  return new DatabaseError(
    `Database operation failed (${context}). Please try again later.`,
    "DATABASE_ERROR",
    500,
    { cause: error }
  );
}

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  signal?: AbortSignal;
  retryIf?: (error: unknown) => boolean;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export function isRetriableError(error: unknown): boolean {
  if (error instanceof AppError && error.statusCode < 500) {
    return false;
  }
  if (isTransientPgError(error)) {
    return true;
  }
  return false;
}

/**
 * Retries transient failures using exponential backoff with jitter.
 * Deterministic 4xx/constraint errors and aborted signals are never retried.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 150);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 5_000);
  const retryIf = options.retryIf ?? isRetriableError;
  const sleep = options.sleep ?? defaultSleep;
  const signal = options.signal;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    signal?.throwIfAborted();
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (signal?.aborted || attempt === maxAttempts || !retryIf(error)) {
        throw error;
      }
      const jitter = Math.random() * baseDelayMs;
      const delayMs = Math.min(baseDelayMs * 2 ** (attempt - 1) + jitter, maxDelayMs);
      await sleep(delayMs);
    }
  }
  throw lastError;
}

const USER_ERROR_MESSAGES: Record<string, string> = {
  NOT_FOUND: "The requested record could not be found.",
  UNAUTHORIZED: "Please sign in to continue.",
  FORBIDDEN: "You do not have permission to perform this action.",
  EMAIL_NOT_VERIFIED:
    "Please verify your email address before accessing or claiming receipts.",
  VALIDATION_ERROR: "Please check the entered details and try again.",
  RATE_LIMITED: "Too many requests. Please wait a moment and try again.",
  CONFLICT: "This action conflicts with an existing record.",
  DUPLICATE_RECORD: "This reference or record has already been submitted.",
  FOREIGN_KEY_CONFLICT: "A linked payment record prevents this change.",
  SERVICE_UNAVAILABLE: "Service is temporarily busy. Please try again shortly.",
  DB_TEMPORARILY_UNAVAILABLE:
    "Our ledger is temporarily busy. Please retry in a few seconds.",
  DATABASE_ERROR: "We could not save your request right now. Please try again.",
  MISSING_EXPECTED_ROW: "We could not complete your request right now. Please try again.",
  CONFIGURATION_ERROR: "Service configuration is incomplete. Please contact support.",
  GATEWAY_TIMEOUT:
    "The selected payment provider timed out. Please retry or choose another gateway.",
  GATEWAY_UPSTREAM_ERROR:
    "The payment provider could not process this request right now. Please try another option.",
  INVALID_SIGNATURE:
    "We could not verify the payment response signature. Your money has not been charged twice.",
  PAYMENT_DECLINED:
    "Your payment was declined by the bank or provider. Please retry or choose another payment option.",
  GATEWAY_CIRCUIT_OPEN:
    "This payment provider is temporarily busy. Please choose one of the other available options.",
  REQUEST_CANCELLED: "The payment request was cancelled.",
  INTERNAL_ERROR: "Something went wrong on our end. Please try again later.",
};

export function getUserMessage(code: string): string {
  return USER_ERROR_MESSAGES[code] ?? USER_ERROR_MESSAGES["INTERNAL_ERROR"]!;
}

export interface RequestWithId extends Request {
  requestId?: string;
}

const REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{8,64}$/;

export function getRequestId(req: Request): string {
  const withId = req as RequestWithId;
  if (withId.requestId) return withId.requestId;
  const header = req.headers["x-request-id"];
  if (typeof header === "string" && REQUEST_ID_PATTERN.test(header)) {
    withId.requestId = header;
    return header;
  }
  const generated = crypto.randomUUID();
  withId.requestId = generated;
  return generated;
}

export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const requestId = getRequestId(req);
  res.setHeader("X-Request-Id", requestId);
  next();
}

function readRetryAfterSec(error: AppError): number | undefined {
  if (!isUnknownRecord(error) || !("retryAfterSec" in error)) return undefined;
  const val = error["retryAfterSec"];
  return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : undefined;
}

export function formatErrorResponse(
  error: unknown,
  requestId: string
): { statusCode: number; body: Record<string, unknown>; retryAfterSec?: number } {
  if (error instanceof AppError) {
    const retryAfterSec = readRetryAfterSec(error);
    return {
      statusCode: error.statusCode,
      ...(retryAfterSec !== undefined ? { retryAfterSec } : {}),
      body: {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
          request_id: requestId,
        },
      },
    };
  }

  if (error instanceof ZodError) {
    return {
      statusCode: 422,
      body: {
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
          request_id: requestId,
        },
      },
    };
  }

  return {
    statusCode: 500,
    body: {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred.",
        request_id: requestId,
      },
    },
  };
}

export function sendApiError(
  res: Response,
  error: unknown,
  req: Request,
  logContext?: string
): void {
  const requestId = getRequestId(req);
  const formatted = formatErrorResponse(error, requestId);

  if (formatted.statusCode >= 500) {
    const safeSummary =
      error instanceof Error
        ? redactSensitiveText(`${error.name}: ${error.message}`)
        : redactSensitiveText(String(error));
    console.error(`[${requestId}] ${logContext ?? req.path}: ${safeSummary}`);
  }
  if (formatted.retryAfterSec !== undefined) {
    res.setHeader("Retry-After", String(formatted.retryAfterSec));
  }
  res.status(formatted.statusCode).json(formatted.body);
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch((err: unknown) => {
      sendApiError(res, err, req);
    });
  };
}

function isJsonSyntaxError(error: unknown): boolean {
  return (
    error instanceof SyntaxError &&
    isUnknownRecord(error) &&
    error["status"] === 400 &&
    "body" in error
  );
}

/**
 * Terminal 4-argument Express error middleware converting malformed JSON
 * bodies and unhandled synchronous errors into the standard JSON envelope.
 */
export function terminalErrorMiddleware(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (isJsonSyntaxError(error)) {
    sendApiError(
      res,
      new ValidationError("Malformed JSON request body."),
      req,
      "express.json"
    );
    return;
  }
  sendApiError(res, error, req, "express.terminal");
}
