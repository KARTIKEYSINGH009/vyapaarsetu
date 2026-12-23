import { lt, sql } from "drizzle-orm";
import { getDb, rateLimits } from "@/db";
import { AppError } from "./errors";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  retryAfterSeconds: number;
}

export async function checkRateLimit(opts: {
  bucketKey: string;
  limit: number;
  windowSeconds: number;
}): Promise<RateLimitResult> {
  const db = getDb();
  const windowMs = opts.windowSeconds * 1000;
  const nowMs = Date.now();
  const windowStartMs = Math.floor(nowMs / windowMs) * windowMs;
  const windowStart = new Date(windowStartMs);
  const expiresAt = new Date(windowStartMs + windowMs * 2);

  const [row] = await db
    .insert(rateLimits)
    .values({
      bucketKey: opts.bucketKey,
      windowStart,
      count: 1,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: [rateLimits.bucketKey, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });

  const currentCount = row?.count ?? 1;
  const remaining = Math.max(0, opts.limit - currentCount);
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowStartMs + windowMs - nowMs) / 1000)
  );

  // Move full cleanup to a scheduled cron in Batch 4; opportunistic trim keeps dev tables small.
  if (Math.random() < 0.01) {
    db.delete(rateLimits)
      .where(lt(rateLimits.expiresAt, new Date(nowMs)))
      .catch(() => {});
  }

  return { allowed: currentCount <= opts.limit, remaining, limit: opts.limit, retryAfterSeconds };
}

export async function enforceRateLimit(opts: {
  bucketKey: string;
  limit: number;
  windowSeconds: number;
}): Promise<void> {
  const res = await checkRateLimit(opts);
  if (!res.allowed) {
    throw new AppError(
      429,
      "RATE_LIMITED",
      `Too many requests. Wait ${res.retryAfterSeconds}s and try again.`,
      { retryAfterSeconds: res.retryAfterSeconds }
    );
  }
}
