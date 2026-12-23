export type LogLevel = "debug" | "info" | "warn" | "error";

const SENSITIVE_KEY_PATTERN =
  /(password|pass|token|secret|cookie|authorization|auth_header|database_url|api[_-]?key|otp|pin|pan|aadhaar|cvv|bank[_-]?account|previewUrl)/i;

export function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[max-depth]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    if (value.startsWith("postgres://") || value.startsWith("postgresql://")) {
      return "[redacted-db-url]";
    }
    if (value.startsWith("Bearer ")) {
      return "Bearer [redacted]";
    }
    return value.length > 1000 ? `${value.slice(0, 1000)}…` : value;
  }
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.slice(0, 40).map((item) => redactValue(item, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = "[redacted]";
    } else {
      out[key] = redactValue(val, depth + 1);
    }
  }
  return out;
}

export function logEvent(
  level: LogLevel,
  event: string,
  meta: Record<string, unknown> = {}
): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: "vyapaarsetu",
    event,
    ...(redactValue(meta) as Record<string, unknown>),
  };

  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
