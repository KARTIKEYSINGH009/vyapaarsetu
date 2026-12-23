import crypto from "node:crypto";
import { getServerEnv } from "./env";
import { hmacSha256Hex, sha256Hex } from "./crypto";
import { AppError } from "./errors";

const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9_-]{8,80}$/;

export function getRequestId(request: Request): string {
  const incoming = request.headers.get("x-request-id")?.trim();
  if (incoming && SAFE_REQUEST_ID_RE.test(incoming)) return incoming;
  return crypto.randomUUID();
}

export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function getClientIpHash(request: Request): string {
  const ip = getClientIp(request);
  const env = getServerEnv();
  const salt = env.IP_HASH_SALT || sha256Hex(`ip-salt:${env.SESSION_SECRET}`);
  return hmacSha256Hex(salt, ip).slice(0, 32);
}

export function sanitizeNextPath(
  input: string | null | undefined,
  fallback = "/settings/team"
): string {
  if (!input) return fallback;
  const trimmed = input.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  if (/[\r\n\t\\]/.test(trimmed)) return fallback;
  if (/%5c/i.test(trimmed)) return fallback;
  return trimmed;
}

export function assertSameOrigin(request: Request): void {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;

  const env = getServerEnv();
  const allowedOrigins = new Set<string>();
  allowedOrigins.add(new URL(env.resolvedAppUrl).origin);

  if (env.VERCEL_URL) {
    allowedOrigins.add(
      `https://${env.VERCEL_URL.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`
    );
  }

  const hostHeader = request.headers.get("host");
  if (hostHeader) {
    // Same-origin means Origin host equals the Host actually serving this
    // request. This keeps CSRF protection correct on every alias domain
    // (for example vyapaarsetu-ai.vercel.app) without depending on
    // APP_URL being set to that exact alias.
    allowedOrigins.add(`https://${hostHeader}`);
    if (env.NODE_ENV !== "production") {
      allowedOrigins.add(`http://${hostHeader}`);
    }
  }

  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");

  let candidateOrigin: string | null = null;
  if (originHeader) {
    try {
      candidateOrigin = new URL(originHeader).origin;
    } catch {
      throw new AppError(403, "FORBIDDEN", "Invalid Origin header.");
    }
  } else if (refererHeader) {
    try {
      candidateOrigin = new URL(refererHeader).origin;
    } catch {
      throw new AppError(403, "FORBIDDEN", "Invalid Referer header.");
    }
  }

  if (candidateOrigin && !allowedOrigins.has(candidateOrigin)) {
    throw new AppError(403, "FORBIDDEN", "Cross-origin request blocked.");
  }

  if (!candidateOrigin && env.NODE_ENV === "production") {
    throw new AppError(403, "FORBIDDEN", "Missing Origin header.");
  }
}

export async function safeReadJson<T = unknown>(
  request: Request,
  maxBytes = 32 * 1024
): Promise<T> {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new AppError(400, "BAD_REQUEST", "Expected application/json body.");
  }

  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    throw new AppError(400, "BAD_REQUEST", "Request body exceeds allowed size.");
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AppError(400, "BAD_REQUEST", "Invalid JSON body.");
  }
}

export function slugifyWorkspaceName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);
  return base || "workspace";
}
