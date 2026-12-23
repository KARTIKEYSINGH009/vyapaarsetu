import { defineConfig } from "drizzle-kit";

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL is required for drizzle-kit. Set it in .env.local (never commit it).");
}

export default defineConfig({
  schema: ["./src/db/schema.ts", "./src/db/schema.auth.ts"],
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url },
});
