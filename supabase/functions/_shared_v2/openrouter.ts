import {
  AI_OUTPUT_CONTRACT,
  ConversationError,
  conversationSchema,
  orderedConversationSchema,
  parseOrderedConversationResult,
  parseProviderConversationResult,
  withCleanReplies,
  type ConversationRequest,
  type ProviderConversationResult,
} from "./conversation.ts";
import {
  buildConversationPrompt,
  REPLIES_SYSTEM_PROMPT,
  SYSTEM_PROMPT,
} from "./prompting.ts";
import { LEGACY_AI_CONSENT_VERSION } from "../_shared/ai-consent.ts";

// The AI configuration for every feature: DeepSeek V4.1 Flash served by Mistral
// (fp8). Exactly one provider is pinned, with no provider or model fallback, and
// ZDR / data_collection:deny are on for every request. Mistral's endpoint is
// strict zero data retention on OpenRouter (no safety retention) and supports
// strict structured outputs.
//
// The consent text names the provider (see _shared/ai-consent.ts) and a request
// to any provider it does not name is refused, so changing the model or the
// provider also needs a new consent text and version.
export const MODEL = "deepseek/deepseek-v4.1-flash-1017";
export const PROVIDER = "mistral/fp8";
// Owner decision 2026-12-09 (speed): reasoning off. DeepSeek thinks at "high"
// when no effort is sent, so "none" is always sent explicitly.
export const REASONING_EFFORT = "none";

export type AiConfiguration = {
  model: string;
  provider: string;
  reasoningEffort: string;
};
export const AI_CONFIGURATION: AiConfiguration = {
  model: MODEL,
  provider: PROVIDER,
  reasoningEffort: REASONING_EFFORT,
};

// TEMPORARY, until WiNGR 1.1 is released and 1.0 is retired: Get Replies for
// WiNGR 1.0, whose consent (LEGACY_AI_CONSENT_VERSION) names Google Vertex AI.
// Exactly what 1.0 used before: Gemini on Vertex with low reasoning. Remove
// together with the legacy consent.
export const LEGACY_AI_CONFIGURATION: AiConfiguration = {
  model: "google/gemini-3.8-flash",
  provider: "google-vertex/global",
  reasoningEffort: "low",
};

// The configuration for a request that needs this consent version.
export function aiConfigurationFor(consentVersion: string) {
  return consentVersion === LEGACY_AI_CONSENT_VERSION
    ? LEGACY_AI_CONFIGURATION
    : AI_CONFIGURATION;
}
export const AI_TIMEOUT_MS = 25_000;
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
export type ProviderLatencyMeasurement = {
  durationMs: number;
  // Fixed configuration strings (never request or response content).
  model: string;
  outcome: "success" | "provider" | "invalid_output" | "timeout";
  // Which response contract was requested (e.g. AI_OUTPUT_CONTRACT).
  outputContract: string;
  provider: string;
};

// One structured request to the pinned provider: a system prompt, a text part and
// one image, answered as JSON that must match `schema` and is then checked by the
// caller's strict parser. Get Replies and Start Conversation differ only in these
// fields; routing, privacy pinning, limits and error handling are shared.
export type StructuredCall<T> = {
  // Fixed label for latency telemetry (never request or response content).
  contract: string;
  image: string;
  parse: (value: unknown) => T;
  schema: object;
  schemaName: string;
  systemPrompt: string;
  // Sent only when set; otherwise the provider's default applies.
  temperature?: number;
  userText: string;
};

export function buildStructuredRequest<T>(
  call: StructuredCall<T>,
  configuration: AiConfiguration = AI_CONFIGURATION,
) {
  return {
    model: configuration.model,
    reasoning: { effort: configuration.reasoningEffort },
    service_tier: "default",
    provider: {
      only: [configuration.provider],
      zdr: true,
      data_collection: "deny",
      allow_fallbacks: false,
      require_parameters: true,
    },
    messages: [
      { role: "system", content: call.systemPrompt },
      {
        role: "user",
        content: [
          { type: "text", text: call.userText },
          { type: "image_url", image_url: { url: call.image } },
        ],
      },
    ],
    max_tokens: 5000,
    ...(call.temperature === undefined
      ? {}
      : { temperature: call.temperature }),
    response_format: {
      type: "json_schema",
      json_schema: {
        name: call.schemaName,
        strict: true,
        schema: call.schema,
      },
    },
  };
}

// WiNGR 1.1 and later get REPLIES_SYSTEM_PROMPT with its ordered schema; WiNGR
// 1.0 (Gemini) keeps exactly the prompt and schema it had. Both return the same
// result, and every reply loses stray leading characters before it is checked.
function conversationCall(
  request: ConversationRequest,
  configuration: AiConfiguration = AI_CONFIGURATION,
): StructuredCall<ProviderConversationResult> {
  const legacy = configuration === LEGACY_AI_CONFIGURATION;
  const parse = legacy
    ? parseProviderConversationResult
    : parseOrderedConversationResult;
  return {
    contract: AI_OUTPUT_CONTRACT,
    image: request.screenshot,
    parse: (value) => parse(withCleanReplies(value)),
    schema: legacy ? conversationSchema : orderedConversationSchema,
    schemaName: "wingr_conversation",
    systemPrompt: legacy ? SYSTEM_PROMPT : REPLIES_SYSTEM_PROMPT,
    userText: buildConversationPrompt(request),
  };
}

export function buildOpenRouterRequest(
  request: ConversationRequest,
  configuration: AiConfiguration = AI_CONFIGURATION,
) {
  return buildStructuredRequest(
    conversationCall(request, configuration),
    configuration,
  );
}

// Classify only fixed configuration-error signatures. Never return or log the
// provider message, metadata, or raw response, which may contain private input.
export function getProviderErrorReason(payload: unknown) {
  const error = (
    payload as {
      error?: { message?: unknown; metadata?: { raw?: unknown } };
    } | null
  )?.error;
  const message = typeof error?.message === "string" ? error.message : "";
  const raw =
    typeof error?.metadata?.raw === "string" ? error.metadata.raw : "";
  const details = `${message} ${raw}`;
  if (
    /not a valid model|invalid model (?:id|identifier)|model[^.]*not found/i.test(
      details,
    )
  )
    return "model_unavailable";
  if (/(?:user|user_id)[^.]{0,60}(?:required|must be provided)/i.test(details))
    return "user_required";
  if (
    /invalid[^.]*schema|schema[^.]*(?:invalid|unsupported|too complex)|unknown name[^.]*(?:additionalProperties|anyOf|maxItems|minLength)/i.test(
      details,
    )
  )
    return "schema_rejected";
  if (
    /invalid image|unable to (?:decode|process) (?:the )?image|unsupported image|image[^.]*invalid/i.test(
      details,
    )
  )
    return "image_rejected";
  if (
    /no endpoints found|no available providers|no endpoints[^.]*data policy/i.test(
      details,
    )
  )
    return "routing_unavailable";
  return undefined;
}

export type StructuredCallOptions = {
  configuration?: AiConfiguration;
  fetchImpl?: typeof fetch;
  onProviderDispatch?: () => Promise<void>;
  onProviderLatency?: (measurement: ProviderLatencyMeasurement) => void;
  timeoutMs?: number;
  signal?: AbortSignal;
};

// A retry gets what is left of the one time budget, so the whole call never
// takes longer than timeoutMs; with less than this left it is not tried.
export const MIN_RETRY_MS = 5_000;

// Get Replies asks once more, at most, when the model's answer is invalid
// (malformed, cut off or breaking the contract), within the same time budget.
// The retry does not dispatch again: the usage lease reserved before the first
// request covers both, so a request is still charged at most once.
export async function analyzeConversationScreenshot(
  request: ConversationRequest,
  apiKey: string,
  options: StructuredCallOptions = {},
) {
  const call = conversationCall(request, options.configuration);
  const timeoutMs = options.timeoutMs ?? AI_TIMEOUT_MS;
  const deadline = Date.now() + timeoutMs;
  try {
    return await requestStructuredResult(call, apiKey, {
      ...options,
      timeoutMs,
    });
  } catch (error) {
    const remainingMs = deadline - Date.now();
    if (
      !(error instanceof ConversationError) ||
      error.kind !== "invalid_output" ||
      options.signal?.aborted ||
      remainingMs < MIN_RETRY_MS
    )
      throw error;
    return requestStructuredResult(call, apiKey, {
      ...options,
      onProviderDispatch: undefined,
      timeoutMs: remainingMs,
    });
  }
}

export async function requestStructuredResult<T>(
  call: StructuredCall<T>,
  apiKey: string,
  {
    configuration = AI_CONFIGURATION,
    fetchImpl = fetch,
    onProviderDispatch,
    onProviderLatency,
    timeoutMs = AI_TIMEOUT_MS,
    signal,
  }: StructuredCallOptions = {},
): Promise<T> {
  if (!apiKey.trim()) throw new ConversationError("provider");
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) abort();
  const body = JSON.stringify(buildStructuredRequest(call, configuration));
  let providerStartedAt: number | null = null;
  let providerOutcome: ProviderLatencyMeasurement["outcome"] = "provider";
  // Includes response body consumption, not just response headers.
  const timer = setTimeout(abort, timeoutMs);
  try {
    if (controller.signal.aborted) throw new ConversationError("timeout");
    await onProviderDispatch?.();
    providerStartedAt = Date.now();
    const response = await fetchImpl(OPENROUTER_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body,
    });
    if (!response.ok) {
      const failure = await response.json().catch(() => null);
      throw new ConversationError(
        "provider",
        response.status,
        getProviderErrorReason(failure),
      );
    }
    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new ConversationError("invalid_output");
    }
    if (payload?.error)
      throw new ConversationError(
        "provider",
        payload.error.code,
        getProviderErrorReason(payload),
      );
    const choice = payload?.choices?.[0];
    if (
      choice?.finish_reason !== "stop" ||
      typeof choice?.message?.content !== "string" ||
      choice.message.refusal
    ) {
      throw new ConversationError("invalid_output");
    }
    let result;
    try {
      result = JSON.parse(choice.message.content);
    } catch {
      throw new ConversationError("invalid_output");
    }
    const parsed = call.parse(result);
    providerOutcome = "success";
    return parsed;
  } catch (error) {
    if (controller.signal.aborted) {
      providerOutcome = "timeout";
      throw new ConversationError("timeout");
    }
    // Never expose upstream bodies, messages, or request content in logs/errors.
    const safeError =
      error instanceof ConversationError
        ? error
        : new ConversationError("provider");
    if (safeError.kind === "invalid_output") providerOutcome = "invalid_output";
    else if (safeError.kind === "timeout") providerOutcome = "timeout";
    else providerOutcome = "provider";
    throw safeError;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
    if (providerStartedAt !== null) {
      try {
        onProviderLatency?.({
          durationMs: Date.now() - providerStartedAt,
          model: configuration.model,
          outcome: providerOutcome,
          outputContract: call.contract,
          provider: configuration.provider,
        });
      } catch {
        // Observability must never affect an AI request.
      }
    }
  }
}
