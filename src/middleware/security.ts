import type { NextFunction, Request, Response } from "express";

/**
 * Applies defensive HTTP response headers aligned with SEC §4.1 API Security
 * while preserving Google Sign-In popup compatibility (`same-origin-allow-popups`).
 * @nist sc-8 "Transmission confidentiality"
 * @nist si-10 "Information input validation"
 */
export function securityHeadersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'self'");

  const forwardedProto = req.headers["x-forwarded-proto"];
  const isHttps =
    req.secure ||
    forwardedProto === "https" ||
    process.env["NODE_ENV"] === "production";
  if (isHttps) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    );
  }

  next();
}
