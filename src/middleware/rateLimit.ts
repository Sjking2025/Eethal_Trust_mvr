import type { NextFunction, Request, RequestHandler, Response } from "express";
import { RateLimitError, sendApiError } from "../lib/errors.ts";

interface Bucket {
  timestamps: number[];
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  keyFn?: (req: Request) => string;
}

const MAX_BUCKETS = 10_000;

/**
 * Sliding-window in-memory rate limiter with bounded bucket eviction.
 */
export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const { windowMs, maxRequests, keyPrefix, keyFn } = options;
  const buckets = new Map<string, Bucket>();

  const sweepTimer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, bucket] of buckets.entries()) {
      const fresh = bucket.timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        bucket.timestamps = fresh;
      }
    }
  }, Math.max(windowMs, 30_000));
  sweepTimer.unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const identity = keyFn ? keyFn(req) : req.ip || "unknown";
    const key = `${keyPrefix}:${identity}`;

    if (buckets.size >= MAX_BUCKETS && !buckets.has(key)) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) {
        buckets.delete(oldestKey);
      }
    }

    const existing = buckets.get(key);
    const active = existing
      ? existing.timestamps.filter((ts) => ts > cutoff)
      : [];

    if (active.length >= maxRequests) {
      const oldestTs = active[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldestTs + windowMs - now) / 1000));
      res.setHeader("X-RateLimit-Limit", String(maxRequests));
      res.setHeader("X-RateLimit-Remaining", "0");
      sendApiError(res, new RateLimitError(retryAfterSec), req, `rateLimit:${keyPrefix}`);
      return;
    }

    const updated = [...active, now];
    buckets.set(key, { timestamps: updated });
    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader(
      "X-RateLimit-Remaining",
      String(Math.max(0, maxRequests - updated.length))
    );
    next();
  };
}
