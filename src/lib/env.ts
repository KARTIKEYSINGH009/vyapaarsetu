import { z } from "zod";
import { AppError } from "./errors";

const ServerEnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET must be at least 32 characters long"),
  APP_URL: z.string().url().optional(),
  VERCEL_URL: z.string().optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  ADMIN_EMAILS: z.string().default(""),
  IP_HASH_SALT: z.string().optional(),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema> & {
  resolvedAppUrl: string;
  adminEmailSet: Set<string>;
};

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;

  const parsed = ServerEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new AppError(
      503,
      "SERVICE_UNAVAILABLE",
      `Server is not configured correctly (${issues}). ` +
        "Set SESSION_SECRET (at least 32 characters) and DATABASE_URL in the deployment environment, then redeploy."
    );
  }

  const data = parsed.data;
  const resolvedAppUrl =
    data.APP_URL?.replace(/\/+$/, "") ??
    (data.VERCEL_URL
      ? `https://${data.VERCEL_URL.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`
      : "http://localhost:3000");

  const adminEmailSet = new Set(
    data.ADMIN_EMAILS.split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );

  cachedEnv = { ...data, resolvedAppUrl, adminEmailSet };
  return cachedEnv;
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}
