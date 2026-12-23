import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as demoSchema from "./schema";
import * as authSchema from "./schema.auth";

const mergedSchema = { ...demoSchema, ...authSchema };
export type AppDatabase = NeonHttpDatabase<typeof mergedSchema>;

let cached: AppDatabase | null = null;

/**
 * Lazy DB handle so `next build`, typecheck and tests pass without
 * DATABASE_URL. API routes call this at request time and return a clear
 * 503 when the Neon env var has not been configured yet.
 * Deliberately does not require SESSION_SECRET, so demo routes and
 * /api/health keep working; auth paths enforce it via getServerEnv().
 */
export function getDb(): AppDatabase {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new DatabaseNotConfiguredError();
  }
  cached = drizzle(neon(url), { schema: mergedSchema });
  return cached;
}

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL is not configured. Add the Neon pooled connection string to .env.local / Vercel env vars.");
    this.name = "DatabaseNotConfiguredError";
  }
}

export const schema = mergedSchema;
export * from "./schema";
export * from "./schema.auth";
