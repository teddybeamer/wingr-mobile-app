import assert from "node:assert/strict";
import test from "node:test";
import {
  AI_CONSENT_RECIPIENTS_KEY,
  AI_CONSENT_VERSION,
  AI_CONSENT_VERSION_HEADER,
  ConsentVerificationError,
  consentRecipientsKey,
  createSupabaseConsentVerifier,
  LEGACY_AI_CONSENT_VERSION,
} from "../_shared/ai-consent.ts";
import { handleConversationRequest } from "./analyze-conversation.ts";
import { handleOpenerRequest } from "./analyze-opener.ts";
import { asProviderResult, input, result } from "./test-fixtures.ts";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const TRIAL_ID = "00000000-0000-4000-8000-000000000002";

// Every place a request could spend something or send data. Consent must be
// checked before ANY of them, so a refused request leaves all of these at zero.
function createSpies() {
  const calls = {
    bodyRead: 0,
    entitlement: 0,
    prepare: 0,
    provider: 0,
    reserve: 0,
    settle: 0,
  };
  const options = {
    entitlementVerifier: {
      verifyAccess: async () => {
        calls.entitlement++;
        return { hasActivePro: true, plan: "monthly" as const };
      },
    },
    fetchImpl: (async (_url, init) => {
      calls.provider++;
      return Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content: JSON.stringify(asProviderResult(result, init)),
            },
          },
        ],
      });
    }) as typeof fetch,
    getVerifiedUserId: async () => USER_ID,
    onboardingTrialManager: {
      async prepare() {
        calls.prepare++;
        return {
          abandon: async () => {},
          complete: async (value: typeof result) => value,
          kind: "generate" as const,
        };
      },
    },
    usageLimiter: {
      reserve: async () => {
        calls.reserve++;
        return {
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          leaseId: "00000000-0000-4000-8000-000000000101",
        };
      },
      settle: async () => {
        calls.settle++;
        return { applied: true, charged: true };
      },
    },
  };
  return { calls, options };
}

const untouched = {
  bodyRead: 0,
  entitlement: 0,
  prepare: 0,
  provider: 0,
  reserve: 0,
  settle: 0,
};

function subscriptionRequest() {
  return new Request("http://localhost/ai-conversation-v2", {
    body: JSON.stringify(input),
    headers: { authorization: "Bearer signed-user", "x-wingr-ai-consent-version": AI_CONSENT_VERSION },
    method: "POST",
  });
}

function onboardingRequest() {
  return new Request("http://localhost/ai-conversation-v2", {
    body: JSON.stringify({
      ...input,
      deviceCheckToken: "dGVzdC1kZXZpY2UtdG9rZW4=",
      isOnboardingGeneration: true,
      onboardingTrialId: TRIAL_ID,
    }),
    headers: { authorization: "Bearer signed-user", "x-wingr-ai-consent-version": AI_CONSENT_VERSION },
    method: "POST",
  });
}

const noConsent = { hasConsent: async () => false };
const hasConsent = { hasConsent: async () => true };

test("without consent both generation paths are refused before the body, DeviceCheck trial, entitlement, quota lease or provider", async () => {
  for (const build of [subscriptionRequest, onboardingRequest]) {
    const { calls, options } = createSpies();
    const response = await handleConversationRequest(build(), "key", {
      ...options,
      consentVerifier: noConsent,
    });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "ai_consent_required");
    assert.deepEqual(calls, untouched);
  }
});

test("declining first keeps the free DeviceCheck generation: it is only spent once consent is given", async () => {
  const { calls, options } = createSpies();
  const declined = await handleConversationRequest(onboardingRequest(), "key", {
    ...options,
    consentVerifier: noConsent,
  });
  assert.equal(declined.status, 403);
  assert.equal(calls.prepare, 0);
  assert.equal(calls.provider, 0);

  // The same user accepts later and the very same request now generates.
  const accepted = await handleConversationRequest(onboardingRequest(), "key", {
    ...options,
    consentVerifier: hasConsent,
  });
  assert.equal(accepted.status, 200);
  assert.equal(calls.prepare, 1);
  assert.equal(calls.provider, 1);
});

test("a refused subscription request takes no quota lease, so nothing is charged or left locked", async () => {
  const { calls, options } = createSpies();
  await handleConversationRequest(subscriptionRequest(), "key", {
    ...options,
    consentVerifier: noConsent,
  });
  assert.equal(calls.reserve, 0);
  assert.equal(calls.settle, 0);

  const accepted = await handleConversationRequest(
    subscriptionRequest(),
    "key",
    { ...options, consentVerifier: hasConsent },
  );
  assert.equal(accepted.status, 200);
  assert.equal(calls.reserve, 1);
  assert.equal(calls.settle, 1);
});

test("a consent check that cannot be completed is an unavailable service, not a missing consent, and sends nothing", async () => {
  for (const consentVerifier of [
    undefined,
    {
      hasConsent: async () => {
        throw new ConsentVerificationError();
      },
    },
  ]) {
    const { calls, options } = createSpies();
    const response = await handleConversationRequest(
      subscriptionRequest(),
      "key",
      { ...options, consentVerifier },
    );
    assert.equal(response.status, 503);
    assert.equal(
      (await response.json()).code,
      "consent_verification_unavailable",
    );
    assert.deepEqual(calls, untouched);
  }
});

test("a consent decision of another user cannot be used: the caller's own token is what is checked", async () => {
  const { options } = createSpies();
  const seen: (string | null)[] = [];
  await handleConversationRequest(subscriptionRequest(), "key", {
    ...options,
    consentVerifier: {
      hasConsent: async (authorization) => {
        seen.push(authorization);
        return true;
      },
    },
  });
  assert.deepEqual(seen, ["Bearer signed-user"]);
});

test("a provider the consent text does not name is refused before anything is sent", async () => {
  const { calls, options } = createSpies();
  const response = await handleConversationRequest(
    subscriptionRequest(),
    "key",
    {
      ...options,
      consentVerifier: hasConsent,
      // A consent text that names another provider than the configured one.
      consentCoveredProviders: ["google-vertex/global"],
    },
  );
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "ai_provider_not_disclosed");
  assert.equal(calls.provider, 0);
  assert.equal(calls.reserve, 0);
});

test("requests go to the disclosed provider only", async () => {
  const sent: { provider?: { allow_fallbacks?: boolean; only?: string[] } }[] =
    [];
  const { options } = createSpies();
  const response = await handleConversationRequest(
    subscriptionRequest(),
    "key",
    {
      ...options,
      consentVerifier: hasConsent,
      fetchImpl: (async (_url: unknown, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)));
        return options.fetchImpl(_url as never, init);
      }) as typeof fetch,
    },
  );
  assert.equal(response.status, 200);
  assert.deepEqual(sent[0].provider?.only, ["mistral/fp8"]);
  assert.equal(sent[0].provider?.allow_fallbacks, false);
});

// The real verifier, with a stored consent for the given version.
function storedConsent(version: string) {
  return createSupabaseConsentVerifier({
    fetchImpl: (async () =>
      Response.json({
        granted: true,
        recipients: consentRecipientsKey(version) ?? "unknown",
        version,
      })) as typeof fetch,
    publishableKey: "publishable",
    supabaseUrl: "https://project.supabase.co",
  });
}

test("Get Replies needs the consent of the text the app shows before anything is sent", async () => {
  // WiNGR 1.0 sends no header and shows LEGACY_AI_CONSENT_VERSION.
  const cases = [
    { header: undefined, stored: LEGACY_AI_CONSENT_VERSION, status: 200 },
    { header: undefined, stored: AI_CONSENT_VERSION, status: 403 },
    { header: undefined, stored: "unknown", status: 403 },
    { header: AI_CONSENT_VERSION, stored: LEGACY_AI_CONSENT_VERSION, status: 403 },
    { header: AI_CONSENT_VERSION, stored: AI_CONSENT_VERSION, status: 200 },
    { header: "2026-12-v1", stored: LEGACY_AI_CONSENT_VERSION, status: 403 },
  ];
  for (const { header, status, stored } of cases) {
    const { calls, options } = createSpies();
    const request = subscriptionRequest();
    if (header) request.headers.set(AI_CONSENT_VERSION_HEADER, header);
    else request.headers.delete(AI_CONSENT_VERSION_HEADER);
    const response = await handleConversationRequest(request, "key", {
      ...options,
      consentVerifier: storedConsent(stored),
      legacyApiKey: "legacy-key",
    });
    assert.equal(response.status, status, `${header} / ${stored}`);
    if (status === 403) {
      assert.equal((await response.json()).code, "ai_consent_required");
      assert.deepEqual(calls, untouched);
    }
  }
});

test("TEMPORARY: WiNGR 1.0 is answered by Gemini on Vertex, WiNGR 1.1 by DeepSeek on Mistral", async () => {
  for (const [header, stored, expected] of [
    [
      undefined,
      LEGACY_AI_CONSENT_VERSION,
      {
        model: "google/gemini-3.8-flash",
        only: ["google-vertex/global"],
        reasoning: { effort: "low" },
      },
    ],
    [
      AI_CONSENT_VERSION,
      AI_CONSENT_VERSION,
      {
        model: "deepseek/deepseek-v4.1-flash-1017",
        only: ["mistral/fp8"],
        reasoning: { effort: "none" },
      },
    ],
  ] as const) {
    const sent: {
      model?: string;
      provider?: { allow_fallbacks?: boolean; only?: string[]; zdr?: boolean };
      reasoning?: unknown;
    }[] = [];
    const { options } = createSpies();
    const request = subscriptionRequest();
    if (header) request.headers.set(AI_CONSENT_VERSION_HEADER, header);
    else request.headers.delete(AI_CONSENT_VERSION_HEADER);
    const response = await handleConversationRequest(request, "key", {
      ...options,
      consentVerifier: storedConsent(stored),
      legacyApiKey: "legacy-key",
      fetchImpl: (async (_url: unknown, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)));
        return options.fetchImpl(_url as never, init);
      }) as typeof fetch,
    });
    assert.equal(response.status, 200);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].model, expected.model);
    assert.deepEqual(sent[0].provider?.only, expected.only);
    assert.deepEqual(sent[0].reasoning, expected.reasoning);
    assert.equal(sent[0].provider?.zdr, true);
    assert.equal(sent[0].provider?.allow_fallbacks, false);
  }
});

test("Openers need the current consent, with or without the header", async () => {
  for (const header of [undefined, LEGACY_AI_CONSENT_VERSION, AI_CONSENT_VERSION]) {
    const { calls, options } = createSpies();
    const request = subscriptionRequest();
    if (header) request.headers.set(AI_CONSENT_VERSION_HEADER, header);
    else request.headers.delete(AI_CONSENT_VERSION_HEADER);
    const response = await handleOpenerRequest(request, "key", {
      ...options,
      // WiNGR 1.0's consent never reaches Openers.
      consentVerifier: storedConsent(LEGACY_AI_CONSENT_VERSION),
    });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "ai_consent_required");
    assert.deepEqual(calls, untouched);
  }
});

test("TEMPORARY: WiNGR 1.0 uses the existing key, WiNGR 1.1 the ZDR key, with no fallback between them", async () => {
  const send = async (
    header: string | undefined,
    stored: string,
    keys: { legacy: string; zdr: string },
  ) => {
    const used: (string | null)[] = [];
    const { calls, options } = createSpies();
    const request = subscriptionRequest();
    if (header) request.headers.set(AI_CONSENT_VERSION_HEADER, header);
    else request.headers.delete(AI_CONSENT_VERSION_HEADER);
    const response = await handleConversationRequest(request, keys.zdr, {
      ...options,
      consentVerifier: storedConsent(stored),
      legacyApiKey: keys.legacy,
      fetchImpl: (async (_url: unknown, init?: RequestInit) => {
        used.push(new Headers(init?.headers).get("authorization"));
        return options.fetchImpl(_url as never, init);
      }) as typeof fetch,
    });
    return { calls, status: response.status, used };
  };
  const keys = { legacy: "legacy-key", zdr: "zdr-key" };
  assert.deepEqual(
    (await send(undefined, LEGACY_AI_CONSENT_VERSION, keys)).used,
    ["Bearer legacy-key"],
  );
  assert.deepEqual(
    (await send(AI_CONSENT_VERSION, AI_CONSENT_VERSION, keys)).used,
    ["Bearer zdr-key"],
  );
  // A missing key fails before anything is sent or reserved; the other key is
  // never tried.
  for (const [header, stored, missing] of [
    [undefined, LEGACY_AI_CONSENT_VERSION, { legacy: "", zdr: "zdr-key" }],
    [AI_CONSENT_VERSION, AI_CONSENT_VERSION, { legacy: "legacy-key", zdr: "" }],
  ] as const) {
    const { calls, status, used } = await send(header, stored, missing);
    assert.equal(status, 502);
    assert.deepEqual(used, []);
    assert.equal(calls.reserve, 0);
  }
});
