import { NextResponse } from "next/server";
import { DatabaseNotConfiguredError } from "../db";

export function apiError(err: unknown): NextResponse {
  if (err instanceof DatabaseNotConfiguredError) {
    return NextResponse.json(
      { error: "database_not_configured", message: err.message, simulated: true },
      { status: 503 },
    );
  }
  const message = err instanceof Error ? err.message : "Unexpected error";
  return NextResponse.json({ error: "server_error", message, simulated: true }, { status: 500 });
}

export const dynamic = "force-dynamic";
