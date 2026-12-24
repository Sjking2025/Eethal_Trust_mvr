import { auth } from "./firebase";

const DEFAULT_TIMEOUT_MS = 10_000;

export class ApiRequestError extends Error {
  constructor(message, { status = 500, code = "API_ERROR", details, requestId } = {}) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

/**
 * Sends a request with a short-lived Firebase ID token in the Authorization header
 * when a user is signed in. Never persists tokens in localStorage.
 */
export async function authFetch(input, init = {}) {
  await auth.authStateReady();
  const user = auth.currentUser;
  const headers = new Headers(init.headers);

  if (user) {
    const token = await user.getIdToken();
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let signal = init.signal;
  if (!signal && typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    signal = AbortSignal.timeout(DEFAULT_TIMEOUT_MS);
  }

  return fetch(input, {
    cache: "no-store",
    ...init,
    headers,
    signal,
  });
}

export async function apiJson(url, options = {}) {
  const res = await authFetch(url, options);
  const data =
    res.status === 204
      ? {}
      : await res.json().catch((parseError) => {
          const contentType = res.headers.get("content-type") || "";
          if (contentType.includes("json") || res.ok) {
            console.warn(`[api] Failed to parse JSON from ${url} (${res.status}):`, parseError);
          }
          return {};
        });
  if (!res.ok) {
    const errObj = data?.error;
    const message =
      typeof errObj === "string"
        ? errObj
        : errObj?.message || `Request failed (${res.status})`;
    const code = typeof errObj === "object" ? errObj?.code : undefined;
    const details = typeof errObj === "object" ? errObj?.details : undefined;
    const requestId = typeof errObj === "object" ? errObj?.request_id : undefined;
    throw new ApiRequestError(message, {
      status: res.status,
      code: code || "API_ERROR",
      details,
      requestId,
    });
  }
  return data;
}
