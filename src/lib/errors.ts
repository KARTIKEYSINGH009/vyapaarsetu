import { NextResponse } from "next/server";
import { logEvent } from "./logger";

export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INVALID_TRANSITION"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  public readonly status: number;
  public readonly code: ErrorCode;
  public readonly details?: unknown;
  public readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    opts?: { details?: unknown; retryAfterSeconds?: number }
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = opts?.details;
    this.retryAfterSeconds = opts?.retryAfterSeconds;
  }
}

interface PgLikeError {
  code?: string;
  cause?: { code?: string };
}

function getPgCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const pg = err as PgLikeError;
  return pg.code ?? pg.cause?.code;
}

export function errorResponse(err: unknown, requestId: string): NextResponse {
  const headers: Record<string, string> = { "x-request-id": requestId };

  if (err instanceof AppError) {
    if (err.retryAfterSeconds) {
      headers["Retry-After"] = String(err.retryAfterSeconds);
    }
    if (err.status >= 500) {
      logEvent("error", "app.error", {
        requestId,
        code: err.code,
        status: err.status,
        message: err.message,
      });
    }
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
        requestId,
        ...(err.details ? { details: err.details } : {}),
      },
      { status: err.status, headers }
    );
  }

  if (err instanceof Error && err.name === "DatabaseNotConfiguredError") {
    return NextResponse.json(
      { error: err.message, code: "SERVICE_UNAVAILABLE", requestId },
      { status: 503, headers }
    );
  }

  const pgCode = getPgCode(err);
  if (pgCode === "23505") {
    return NextResponse.json(
      {
        error: "A record with this unique value already exists.",
        code: "CONFLICT",
        requestId,
      },
      { status: 409, headers }
    );
  }

  if (pgCode === "23503") {
    return NextResponse.json(
      {
        error: "Referenced record does not exist.",
        code: "BAD_REQUEST",
        requestId,
      },
      { status: 400, headers }
    );
  }

  logEvent("error", "unhandled.error", {
    requestId,
    message: err instanceof Error ? err.message : "Unknown error",
    name: err instanceof Error ? err.name : typeof err,
  });

  return NextResponse.json(
    {
      error: "Something went wrong. Please try again.",
      code: "INTERNAL_ERROR",
      requestId,
    },
    { status: 500, headers }
  );
}
