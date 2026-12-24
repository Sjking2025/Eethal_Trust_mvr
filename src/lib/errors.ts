import crypto from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ZodError } from "zod";

export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(
    message: string,
    code: string,
    statusCode = 500,
    details?: unknown
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationError extends AppError {
  constructor(message = "Request validation failed", details?: unknown) {
    super(message, "VALIDATION_ERROR", 422, details);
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
  constructor(message: string, code = "CONFLICT") {
    super(message, code, 409);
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
  constructor(message = "Service temporarily unavailable", code = "SERVICE_UNAVAILABLE") {
    super(message, code, 503);
  }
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

export function formatErrorResponse(
  error: unknown,
  requestId: string
): { statusCode: number; body: Record<string, unknown>; retryAfterSec?: number } {
  if (error instanceof RateLimitError) {
    return {
      statusCode: error.statusCode,
      retryAfterSec: error.retryAfterSec,
      body: {
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
          request_id: requestId,
        },
      },
    };
  }

  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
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
    console.error(`[${requestId}] ${logContext ?? req.path}:`, error);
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
