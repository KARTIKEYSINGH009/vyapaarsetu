import { z } from "zod";

/**
 * LLM provider layer. Plain fetch, no SDK.
 *
 * - GEMINI_API_KEY set  -> Gemini (generativelanguage.googleapis.com),
 *   model from GEMINI_MODEL (default gemini-2.5-flash).
 * - else OPENAI_API_KEY -> OpenAI chat completions,
 *   model from OPENAI_MODEL (default gpt-4o-mini).
 * - neither             -> null; callers must use their honest fallback.
 *
 * Keys are read from the environment at call time and never logged.
 * Responses are structured JSON, validated with zod by the caller schema.
 */

export type LlmProvider = "gemini" | "openai";

export interface LlmConfig {
  provider: LlmProvider;
  model: string;
  apiKey: string;
}

type Env = Record<string, string | undefined>;

export function getLlmConfig(env: Env = process.env): LlmConfig | null {
  const geminiKey = env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    return {
      provider: "gemini",
      model: env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
      apiKey: geminiKey,
    };
  }
  const openaiKey = env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    return {
      provider: "openai",
      model: env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      apiKey: openaiKey,
    };
  }
  return null;
}

export class LlmError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LlmError";
  }
}

export interface ChatJsonOptions {
  system: string;
  user: string;
  /** Per-attempt timeout. Default 20s; one retry on failure. */
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  env?: Env;
  config?: LlmConfig;
}

function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new LlmError("LLM response was not valid JSON.");
  }
}

async function callGemini(
  config: LlmConfig,
  system: string,
  user: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch,
): Promise<string> {
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/` +
    `${encodeURIComponent(config.model)}:generateContent`;
  const res = await fetchImpl(url, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", "x-goog-api-key": config.apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 700,
        responseMimeType: "application/json",
      },
    }),
  });
  if (!res.ok) throw new LlmError(`Gemini request failed (HTTP ${res.status}).`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
  if (!text) throw new LlmError("Gemini returned an empty response.");
  return text;
}

async function callOpenAi(
  config: LlmConfig,
  system: string,
  user: string,
  signal: AbortSignal,
  fetchImpl: typeof fetch,
): Promise<string> {
  const res = await fetchImpl("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    signal,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.7,
      max_tokens: 700,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw new LlmError(`OpenAI request failed (HTTP ${res.status}).`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new LlmError("OpenAI returned an empty response.");
  return text;
}

/**
 * One structured-JSON chat call, zod-validated, with timeout and one retry.
 * Throws LlmError when no key is configured — callers decide the fallback.
 */
export async function chatJson<T>(
  schema: z.ZodType<T>,
  options: ChatJsonOptions,
): Promise<{ value: T; provider: LlmProvider; model: string }> {
  const config = options.config ?? getLlmConfig(options.env);
  if (!config) {
    throw new LlmError("No LLM API key configured (GEMINI_API_KEY / OPENAI_API_KEY).");
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 20_000;
  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const text =
        config.provider === "gemini"
          ? await callGemini(config, options.system, options.user, controller.signal, fetchImpl)
          : await callOpenAi(config, options.system, options.user, controller.signal, fetchImpl);
      const parsed = schema.safeParse(extractJson(text));
      if (!parsed.success) {
        throw new LlmError(`LLM JSON did not match the expected shape: ${parsed.error.message}`);
      }
      return { value: parsed.data, provider: config.provider, model: config.model };
    } catch (err) {
      lastError = err;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 400));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof LlmError
    ? lastError
    : new LlmError("LLM request failed after one retry.");
}
