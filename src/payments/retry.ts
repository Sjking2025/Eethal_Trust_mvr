import type { PaymentGateway } from "../db/schema.ts";
import {
  AppError,
  ConfigurationError,
  err,
  ok,
  withRetry,
  type Result,
} from "../lib/errors.ts";
import { redactSensitiveText } from "../lib/pii.ts";

const DEFAULT_GATEWAY_TIMEOUT_MS = 5_000;
const MIN_GATEWAY_TIMEOUT_MS = 200;
const MAX_GATEWAY_TIMEOUT_MS = 15_000;
const DEFAULT_RETRY_ATTEMPTS = 3;
const DEFAULT_RETRY_BASE_MS = 400;

export class GatewayTimeoutError extends AppError {
  public readonly gateway: PaymentGateway;

  constructor(gateway: PaymentGateway, timeoutMs: number, options?: { cause?: unknown }) {
    super(
      `${gateway} request timed out after ${timeoutMs}ms.`,
      "GATEWAY_TIMEOUT",
      504,
      { gateway, timeoutMs },
      options
    );
    this.gateway = gateway;
  }
}

export class GatewayUpstreamError extends AppError {
  public readonly gateway: PaymentGateway;
  public readonly upstreamStatus: number;
  public readonly retriable: boolean;

  constructor(
    gateway: PaymentGateway,
    message: string,
    upstreamStatus = 502,
    retriable = upstreamStatus >= 500 || upstreamStatus === 429,
    options?: { cause?: unknown }
  ) {
    const httpStatus = upstreamStatus === 429 || upstreamStatus >= 500 ? 502 : 422;
    super(redactSensitiveText(message), "GATEWAY_UPSTREAM_ERROR", httpStatus, {
      gateway,
      upstreamStatus,
    }, options);
    this.gateway = gateway;
    this.upstreamStatus = upstreamStatus;
    this.retriable = retriable;
  }
}

export class GatewaySignatureError extends AppError {
  constructor(gateway: PaymentGateway, message = "Invalid gateway signature.") {
    super(message, "INVALID_SIGNATURE", 401, { gateway });
  }
}

export class GatewayDeclinedError extends AppError {
  constructor(
    gateway: PaymentGateway,
    message = "Payment was declined by the gateway.",
    details?: unknown
  ) {
    super(redactSensitiveText(message), "PAYMENT_DECLINED", 402, details ?? { gateway });
  }
}

export class GatewayCircuitOpenError extends AppError {
  public readonly gateway: PaymentGateway;
  public readonly retryAfterSec: number;

  constructor(
    gateway: PaymentGateway,
    retryAfterSec: number,
    alternatives: readonly PaymentGateway[]
  ) {
    super(
      `${gateway} is temporarily unavailable. Please choose another payment option.`,
      "GATEWAY_CIRCUIT_OPEN",
      503,
      { gateway, retry_after_sec: retryAfterSec, alternatives }
    );
    this.gateway = gateway;
    this.retryAfterSec = retryAfterSec;
  }
}

const HTTP_STATUS_CLIENT_CLOSED = 499;

export class GatewayCancelledError extends AppError {
  public readonly gateway: PaymentGateway;

  constructor(gateway: PaymentGateway, options?: { cause?: unknown }) {
    super(
      "Payment request was cancelled.",
      "REQUEST_CANCELLED",
      HTTP_STATUS_CLIENT_CLOSED,
      { gateway },
      options
    );
    this.gateway = gateway;
  }
}

export interface GatewayFetchOptions {
  readonly gateway: PaymentGateway;
  readonly url: string;
  readonly init?: RequestInit;
  readonly timeoutMs?: number;
  readonly retriable?: boolean;
  readonly maxAttempts?: number;
  readonly baseDelayMs?: number;
  readonly fetchImpl?: typeof fetch;
  readonly sleep?: (ms: number) => Promise<void>;
}

function buildAbortSignal(timeoutMs: number, callerSignal?: AbortSignal | null): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!callerSignal) return timeoutSignal;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([callerSignal, timeoutSignal]);
  }
  return callerSignal.aborted ? callerSignal : timeoutSignal;
}

function isAbortOrTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === "TimeoutError" || error.name === "AbortError";
}

function isRetriableGatewayError(error: unknown): boolean {
  if (error instanceof GatewayTimeoutError) return true;
  if (error instanceof GatewayUpstreamError) return error.retriable;
  return false;
}

async function executeSingleGatewayFetch(
  options: GatewayFetchOptions,
  timeoutMs: number
): Promise<Response> {
  if (options.init?.signal?.aborted) {
    throw new GatewayCancelledError(options.gateway);
  }
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const signal = buildAbortSignal(timeoutMs, options.init?.signal);
  try {
    const response = await fetchFn(options.url, { ...options.init, signal });
    if (!response.ok) {
      await response.body?.cancel().catch((cancelErr) => {
        console.warn(`[retry:${options.gateway}] Failed to cancel error body:`, cancelErr);
      });
      const retriable = response.status === 429 || response.status >= 500;
      throw new GatewayUpstreamError(
        options.gateway,
        `${options.gateway} responded with HTTP ${response.status}.`,
        response.status,
        retriable
      );
    }
    return response;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (options.init?.signal?.aborted) {
      throw new GatewayCancelledError(options.gateway, { cause: error });
    }
    if (isAbortOrTimeout(error)) {
      throw new GatewayTimeoutError(options.gateway, timeoutMs, { cause: error });
    }
    const msg = error instanceof Error ? error.message : String(error);
    throw new GatewayUpstreamError(options.gateway, msg, 502, true, { cause: error });
  }
}

const PRIVATE_IPV4_RE =
  /^(?:127\.|10\.|169\.254\.|192\.168\.|0\.|172\.(?:1[6-9]|2\d|3[01])\.)/;

function isPrivateOrLoopbackHost(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    return true;
  }
  if (host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) {
    return true;
  }
  return PRIVATE_IPV4_RE.test(host);
}

/**
 * Validates that an outbound payment gateway endpoint uses TLS (`https:`),
 * carries no embedded URL credentials, and does not target loopback/private SSRF hosts.
 *
 * @param rawUrl - Gateway endpoint URL string
 * @returns Parsed `URL` instance
 * @throws {ConfigurationError} When URL is malformed, non-HTTPS, or targets private network
 * @nist sc-8 "Transmission confidentiality and integrity"
 * @nist sc-7 "Boundary protection (SSRF prevention)"
 */
export function assertSecureGatewayUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch (cause) {
    throw new ConfigurationError("Gateway endpoint URL is invalid.", { cause });
  }
  if (parsed.protocol !== "https:") {
    throw new ConfigurationError("Gateway endpoint URL must use HTTPS.");
  }
  if (parsed.username.length > 0 || parsed.password.length > 0) {
    throw new ConfigurationError("Gateway endpoint URL must not embed credentials.");
  }
  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    throw new ConfigurationError("Gateway endpoint host is blocked by SSRF policy.");
  }
  return parsed;
}

/**
 * Executes an outbound payment gateway HTTP request with hard `<= 5s` default timeout
 * and transient-only exponential backoff retry when `retriable: true`.
 *
 * @param options - URL, RequestInit, timeout, and retry settings
 * @returns `Result<Response, AppError>` (`ok` on HTTP 2xx; typed `AppError` otherwise)
 * @nist sc-5 "Denial-of-service & bounded external I/O protection"
 */
export async function fetchGatewayWithRetry(
  options: GatewayFetchOptions
): Promise<Result<Response, AppError>> {
  const rawTimeout = options.timeoutMs ?? DEFAULT_GATEWAY_TIMEOUT_MS;
  const timeoutMs = Math.max(
    MIN_GATEWAY_TIMEOUT_MS,
    Math.min(rawTimeout, MAX_GATEWAY_TIMEOUT_MS)
  );
  const attempts = options.retriable
    ? Math.max(1, options.maxAttempts ?? DEFAULT_RETRY_ATTEMPTS)
    : 1;

  try {
    assertSecureGatewayUrl(options.url);
    const response = await withRetry(
      () => executeSingleGatewayFetch(options, timeoutMs),
      {
        maxAttempts: attempts,
        baseDelayMs: options.baseDelayMs ?? DEFAULT_RETRY_BASE_MS,
        ...(options.init?.signal ? { signal: options.init.signal } : {}),
        ...(options.sleep ? { sleep: options.sleep } : {}),
        retryIf: (error) => Boolean(options.retriable) && isRetriableGatewayError(error),
      }
    );
    return ok(response);
  } catch (error) {
    if (error instanceof AppError) return err(error);
    if (options.init?.signal?.aborted) {
      return err(new GatewayCancelledError(options.gateway, { cause: error }));
    }
    const msg = error instanceof Error ? error.message : "Gateway request failed.";
    return err(new GatewayUpstreamError(options.gateway, msg, 502, false, { cause: error }));
  }
}
