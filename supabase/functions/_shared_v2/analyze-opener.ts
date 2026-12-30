// Start Conversation (ai-opener endpoint): one dating-profile screenshot in, a
// read of the profile and openers out. Same order and the same safeguards as
// Get Replies (ai-request.ts): authentication, consent before anything else,
// a bounded body, the Pro entitlement, the shared quota lease and its
// settlement. There is no free onboarding path.
import {
  providersCoveredByConsent,
  type ConsentVerifier,
} from "../_shared/ai-consent.ts";
import { handleCors } from "../_shared/cors.ts";
import { error, json } from "../_shared/http.ts";
import type { RevenueCatEntitlementVerifier } from "../_shared/revenuecat-entitlement.ts";
import {
  authenticate,
  checkConsent,
  checkProAccess,
  generationErrorResponse,
  readJsonBody,
  recordProviderLatency,
  settleGeneration,
} from "./ai-request.ts";
import { ConversationError } from "./conversation.ts";
import {
  isUnusableProfileReason,
  OPENER_OUTPUT_CONTRACT,
  openerSchemaWithLanguageFor,
  parseOpenerRequest,
  parseProviderOpenerResultWithLanguage,
  toPublicOpenerResult,
  UnusableProfileError,
  type OpenerRequest,
  type ProviderOpenerResult,
  type UnusableProfileReason,
} from "./opener.ts";
import { buildOpenerPrompt, openerSystemPrompt } from "./opener-prompting.ts";
import {
  AI_TIMEOUT_MS,
  MIN_RETRY_MS,
  newAngleCall,
  PROVIDER,
  requestStructuredResult,
  SECOND_ANSWER_TIMEOUT_MS,
  type StructuredCall,
  type StructuredCallOptions,
} from "./openrouter.ts";
import { isRepeat } from "./repeats.ts";
import { type AgeAware, saysAdult } from "./tones.ts";
import type {
  GenerationLease,
  SettlementOutcome,
  UsageLimiter,
} from "./usage-limit.ts";

// The configuration is never an option: Openers always use the current one.
export type OpenerHandlerOptions = Omit<
  StructuredCallOptions,
  "configuration" | "onProviderDispatch" | "onProviderLatency" | "signal"
> & {
  consentVerifier?: ConsentVerifier;
  // Providers the consent text names. Only tests set this.
  consentCoveredProviders?: readonly string[];
  entitlementVerifier?: RevenueCatEntitlementVerifier;
  getVerifiedUserId?: (accessToken: string) => Promise<string | null>;
  usageLimiter?: UsageLimiter;
};

export function openerCall(
  request: AgeAware<OpenerRequest>,
): StructuredCall<ProviderOpenerResult> {
  return {
    contract: OPENER_OUTPUT_CONTRACT,
    image: request.screenshot,
    parse: (value) => parseProviderOpenerResultWithLanguage(value, request),
    schema: openerSchemaWithLanguageFor(request.kind),
    schemaName: "wingr_profile_openers",
    systemPrompt: openerSystemPrompt(request),
    userText: buildOpenerPrompt(request),
  };
}

// One request, and a second one only when "another" repeats an earlier opener.
// Both share one time budget and one usage lease, and the first answer is valid,
// so it is used whenever the second fails or repeats too.
export async function requestOpeners(
  request: AgeAware<OpenerRequest>,
  apiKey: string,
  options: StructuredCallOptions = {},
): Promise<ProviderOpenerResult> {
  const deadline = Date.now() + (options.timeoutMs ?? AI_TIMEOUT_MS);
  const call = openerCall(request);
  const first = await requestStructuredResult(call, apiKey, options);
  const repeats = ({ openers }: ProviderOpenerResult) =>
    openers.some(({ text }) => isRepeat(text, request.previousOpeners));
  const remainingMs = deadline - Date.now();
  if (!first.usable || !repeats(first) || remainingMs < MIN_RETRY_MS)
    return first;
  try {
    const second = await requestStructuredResult(newAngleCall(call), apiKey, {
      ...options,
      onProviderDispatch: undefined,
      timeoutMs: Math.min(remainingMs, SECOND_ANSWER_TIMEOUT_MS),
    });
    return second.usable && !repeats(second) ? second : first;
  } catch (error) {
    // The user left: settled as before, not as a success.
    if (options.signal?.aborted) throw error;
    return first;
  }
}

// User-facing messages that differ from Get Replies' wording.
const OPENER_MESSAGES: Partial<Record<ConversationError["kind"], string>> = {
  invalid_output: "WiNGR could not write reliable openers. Please try again.",
  invalid_request: "Choose a PNG, JPEG, or WebP image under 10 MB.",
  provider: "WiNGR could not read that image right now. Please try again.",
  timeout: "WiNGR took too long to read that image. Please try again.",
  unusable_screenshot: "WiNGR couldn’t read that image. Try another one.",
};

// One outcome line per POST, like Get Replies, with `feature` to tell the two
// apart. Closed labels, a status and a duration only.
type OutcomeStage =
  "auth" | "consent" | "body" | "entitlement" | "quota" | "provider" | "done";
type RequestTrace = { stage: OutcomeStage };

const OUTCOME_CATEGORIES = {
  ai_consent_required: "consent",
  ai_provider_not_disclosed: "technical",
  authentication_verification_unavailable: "technical",
  consent_verification_unavailable: "technical",
  generation_in_progress: "quota",
  generation_protection_unavailable: "technical",
  invalid_output: "provider",
  invalid_request: "client_input",
  payload_too_large: "client_input",
  provider: "provider",
  subscription_required: "entitlement",
  subscription_verification_unavailable: "technical",
  timeout: "provider",
  unauthorized: "authentication",
  unusable_screenshot: "invalid_screenshot",
  usage_limit: "quota",
} as const;

async function recordRequestOutcome({
  durationMs,
  response,
  stage,
}: {
  durationMs: number;
  response: Response | null;
  stage: OutcomeStage;
}) {
  try {
    let category: string = "technical";
    let code: string = "unknown";
    let reason: UnusableProfileReason | null = null;
    if (response?.ok) {
      category = "ok";
      code = "ok";
    } else if (response) {
      let body: { code?: unknown; reason?: unknown } | null = null;
      try {
        body = await response.clone().json();
      } catch {
        // Not one of our JSON errors: reported as unknown.
      }
      if (
        typeof body?.code === "string" &&
        Object.hasOwn(OUTCOME_CATEGORIES, body.code)
      ) {
        code = body.code;
        category =
          OUTCOME_CATEGORIES[body.code as keyof typeof OUTCOME_CATEGORIES];
        if (
          code === "unusable_screenshot" &&
          isUnusableProfileReason(body.reason)
        )
          reason = body.reason;
      }
    }
    const log = response ? console.info : console.error;
    log("[Wingr AI] request outcome", {
      category,
      code,
      durationMs,
      event: "ai_request_outcome",
      feature: "start_conversation",
      generation: "subscription",
      reason,
      stage,
      status: response?.status ?? 500,
    });
  } catch {
    // Logging must never change the response.
  }
}

async function handleRequest(
  request: Request,
  apiKey: string,
  options: OpenerHandlerOptions,
  trace: RequestTrace,
) {
  const corsResponse = handleCors(request);
  if (corsResponse) return corsResponse;
  if (request.method !== "POST") return error("Method not allowed.", 405);

  const {
    consentCoveredProviders = providersCoveredByConsent(),
    consentVerifier,
    entitlementVerifier,
    getVerifiedUserId,
    usageLimiter,
    ...providerOptions
  } = options;

  const authentication = await authenticate(request, getVerifiedUserId);
  if ("response" in authentication) return authentication.response;

  // Consent before the body is read, the entitlement is looked up, a lease is
  // taken, or the screenshot goes to a provider. Always the current consent: the
  // text in WiNGR 1.0 does not cover photos, and that app has no Openers.
  trace.stage = "consent";
  const consentFailure = await checkConsent(request, {
    consentCoveredProviders,
    consentVerifier,
    provider: PROVIDER,
  });
  if (consentFailure) return consentFailure;

  try {
    trace.stage = "body";
    const input: AgeAware<OpenerRequest> = {
      ...parseOpenerRequest(await readJsonBody(request)),
      adult: saysAdult(request),
    };

    trace.stage = "entitlement";
    const access = await checkProAccess(
      entitlementVerifier,
      authentication.userId,
      request.signal,
    );
    if ("response" in access) return access.response;

    const authorization = request.headers.get("authorization");
    const lease: { current: GenerationLease | null } = { current: null };
    // Anything not decided below (timeouts, provider errors, invalid output,
    // aborts) stays "failure" and costs nothing.
    let settlement: SettlementOutcome = "failure";
    trace.stage = "provider";
    try {
      const result = await requestOpeners(input, apiKey, {
        ...providerOptions,
        signal: request.signal,
        onProviderLatency: (measurement) =>
          recordProviderLatency("subscription", measurement),
        onProviderDispatch: async () => {
          trace.stage = "quota";
          if (!usageLimiter)
            throw new ConversationError("generation_protection_unavailable");
          lease.current = await usageLimiter.reserve(
            authorization,
            access.plan,
          );
          trace.stage = "provider";
        },
      });
      if (!result.usable) {
        const reason = result.failureReason ?? "unknown";
        // An unreadable image counts toward the same
        // one-in-five rule as invalid chat screenshots; anything else is free.
        settlement = reason === "unknown" ? "failure" : "invalid_screenshot";
        throw new UnusableProfileError(reason);
      }
      settlement = "success";
      trace.stage = "done";
      return json(toPublicOpenerResult(result));
    } finally {
      if (lease.current && usageLimiter)
        await settleGeneration({
          authorization,
          generation: "subscription",
          leaseId: lease.current.leaseId,
          settlement,
          usageLimiter,
        });
    }
  } catch (failure) {
    return generationErrorResponse(
      failure,
      (safeError) =>
        safeError instanceof UnusableProfileError
          ? safeError.reason
          : undefined,
      (kind) => OPENER_MESSAGES[kind],
    );
  }
}

export async function handleOpenerRequest(
  request: Request,
  apiKey: string,
  options: OpenerHandlerOptions = {},
) {
  const trace: RequestTrace = { stage: "auth" };
  // Only a POST is a generation request.
  if (request.method !== "POST")
    return handleRequest(request, apiKey, options, trace);
  const startedAt = Date.now();
  let response: Response;
  try {
    response = await handleRequest(request, apiKey, options, trace);
  } catch (failure) {
    await recordRequestOutcome({
      durationMs: Date.now() - startedAt,
      response: null,
      stage: trace.stage,
    });
    throw failure;
  }
  await recordRequestOutcome({
    durationMs: Date.now() - startedAt,
    response,
    stage: trace.stage,
  });
  return response;
}
