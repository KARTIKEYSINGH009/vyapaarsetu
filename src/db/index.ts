import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

let cached: NeonHttpDatabase<typeof schema> | null = null;

/**
 * Lazy DB handle so `next build`, typecheck and tests pass without
 * DATABASE_URL. API routes call this at request time and return a clear
 * 503 when the Neon env var has not been configured yet.
 */
export function getDb(): NeonHttpDatabase<typeof schema> {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new DatabaseNotConfiguredError();
  }
  cached = drizzle(neon(url), { schema });
  return cached;
}

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL is not configured. Add the Neon pooled connection string to .env.local / Vercel env vars.");
    this.name = "DatabaseNotConfiguredError";
  }
}

export { schema };
