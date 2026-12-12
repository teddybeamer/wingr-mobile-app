import assert from "node:assert/strict";
import test from "node:test";
import {
  AI_CONSENT_RECIPIENTS,
  AI_CONSENT_RECIPIENTS_KEY,
  AI_CONSENT_RECIPIENTS_TEXT,
  AI_CONSENT_VERSION,
  AI_CONSENT_VERSION_HEADER,
  ConsentVerificationError,
  createSupabaseConsentStore,
  createSupabaseConsentVerifier,
  consentCovers,
  consentRecipientsKey,
  isProviderCoveredByConsent,
  LEGACY_AI_CONSENT_VERSION,
  requiredConsentVersion,
  type ConsentStore,
  type ConsentVerifier,
} from "./ai-consent.ts";
import { handleAiConsentRequest } from "./ai-consent-handler.ts";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const TOKEN = "caller-token";

const current = {
  recipients: AI_CONSENT_RECIPIENTS_KEY,
  version: AI_CONSENT_VERSION,
};

test("the consent text names OpenRouter and Mistral AI and only Mistral's endpoint is covered", () => {
  assert.equal(AI_CONSENT_VERSION, "2026-12-v2");
  assert.deepEqual([...AI_CONSENT_RECIPIENTS], ["OpenRouter", "Mistral AI"]);
  assert.equal(AI_CONSENT_RECIPIENTS_TEXT, "OpenRouter and Mistral AI");
  assert.equal(isProviderCoveredByConsent("mistral/fp8"), true);
  assert.equal(isProviderCoveredByConsent("google-vertex/global"), false);
  // TEMPORARY: WiNGR 1.0's text covers Google Vertex only.
  assert.equal(LEGACY_AI_CONSENT_VERSION, "2026-11-v1");
  assert.equal(
    isProviderCoveredByConsent("google-vertex/global", LEGACY_AI_CONSENT_VERSION),
    true,
  );
  assert.equal(
    isProviderCoveredByConsent("mistral/fp8", LEGACY_AI_CONSENT_VERSION),
    false,
  );
  assert.equal(isProviderCoveredByConsent("inference-net/fp8"), false);
  assert.equal(isProviderCoveredByConsent("anything-else"), false);
});

test("by default a consent only counts for the current version and recipients", () => {
  assert.equal(consentCovers(current), true);
  assert.equal(consentCovers({ ...current, version: "older" }), false);
  // The texts of WiNGR 1.0 and the first 1.1 candidate named Google Vertex AI.
  for (const version of ["2026-11-v1", "2026-12-v1"])
    assert.equal(consentCovers({ ...current, version }), false);
  assert.equal(
    consentCovers({ ...current, recipients: "OpenRouter, Google Vertex AI" }),
    false,
  );
  assert.equal(
    consentCovers({ ...current, recipients: "OpenRouter" }),
    false,
  );
  assert.equal(
    consentCovers({ recipients: undefined, version: undefined }),
    false,
  );
});

function verifierWith(response: () => Promise<Response> | Response) {
  const calls: { headers: Headers; url: string }[] = [];
  const verifier = createSupabaseConsentVerifier({
    fetchImpl: (async (url: string, init?: RequestInit) => {
      calls.push({ headers: new Headers(init?.headers), url });
      return response();
    }) as typeof fetch,
    publishableKey: "publishable",
    supabaseUrl: "https://project.supabase.co",
  });
  return { calls, verifier };
}

test("the verifier reads the caller's own consent with the caller's token", async () => {
  const { calls, verifier } = verifierWith(() =>
    Response.json({ granted: true, ...current }),
  );
  assert.equal(await verifier.hasConsent(`Bearer ${TOKEN}`), true);
  assert.equal(
    calls[0].url,
    "https://project.supabase.co/rest/v1/rpc/get_ai_consent",
  );
  assert.equal(calls[0].headers.get("authorization"), `Bearer ${TOKEN}`);
  assert.equal(calls[0].headers.get("apikey"), "publishable");
});

test("a missing, withdrawn, older or differently addressed consent is not a consent", async () => {
  for (const body of [
    { granted: false },
    { granted: false, ...current },
    { granted: true, recipients: current.recipients, version: "older" },
    { granted: true, recipients: "Somebody Else", version: current.version },
  ]) {
    const { verifier } = verifierWith(() => Response.json(body));
    assert.equal(await verifier.hasConsent(`Bearer ${TOKEN}`), false);
  }
});

test("a database or network failure is an unavailable check, never a missing consent", async () => {
  for (const response of [
    () => new Response("nope", { status: 500 }),
    () => new Response("not json", { status: 200 }),
    () => Response.json({ unexpected: true }),
    () => {
      throw new Error("offline");
    },
  ]) {
    const { verifier } = verifierWith(response);
    await assert.rejects(
      verifier.hasConsent(`Bearer ${TOKEN}`),
      ConsentVerificationError,
    );
  }
  const { verifier } = verifierWith(() => Response.json({ granted: true }));
  await assert.rejects(verifier.hasConsent(null), ConsentVerificationError);
});

test("the store records the accepted version and the server's own recipients for the verified user", async () => {
  const bodies: Record<string, unknown>[] = [];
  const urls: string[] = [];
  const store = createSupabaseConsentStore({
    fetchImpl: (async (url: string, init?: RequestInit) => {
      urls.push(url);
      bodies.push(JSON.parse(String(init?.body)));
      assert.equal(
        new Headers(init?.headers).get("authorization"),
        "Bearer service-role",
      );
      return new Response(null, { status: 204 });
    }) as typeof fetch,
    serviceRoleKey: "service-role",
    supabaseUrl: "https://project.supabase.co",
  });
  await store.grant(USER_ID, AI_CONSENT_VERSION);
  await store.withdraw(USER_ID);
  assert.deepEqual(bodies, [
    {
      requested_recipients: AI_CONSENT_RECIPIENTS_KEY,
      requested_version: AI_CONSENT_VERSION,
      target_user_id: USER_ID,
    },
    { target_user_id: USER_ID },
  ]);
  assert.deepEqual(
    urls.map((url) => url.split("/rpc/")[1]),
    ["record_ai_consent", "withdraw_ai_consent"],
  );
});

function consentRequest(
  body: unknown,
  token: string | null = TOKEN,
  headers: Record<string, string> = {},
) {
  return new Request("https://example.test/ai-consent", {
    body: JSON.stringify(body),
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    method: "POST",
  });
}

function handlerHarness() {
  const granted: string[] = [];
  const withdrawn: string[] = [];
  const store: ConsentStore = {
    grant: async (userId) => {
      granted.push(userId);
    },
    withdraw: async (userId) => {
      withdrawn.push(userId);
    },
  };
  const verifier: ConsentVerifier = { hasConsent: async () => true };
  return {
    granted,
    options: {
      getVerifiedUserId: async () => USER_ID,
      store,
      verifier,
    },
    withdrawn,
  };
}

test("accepting stores consent for the verified user and ignores any user id in the body", async () => {
  const { granted, options } = handlerHarness();
  const response = await handleAiConsentRequest(
    consentRequest({
      action: "accept",
      recipients: [...AI_CONSENT_RECIPIENTS],
      userId: "11111111-1111-4111-8111-111111111111",
      version: AI_CONSENT_VERSION,
    }),
    options,
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { granted: true });
  assert.deepEqual(granted, [USER_ID]);
});

test("accepting an outdated or altered consent text is refused and stores nothing", async () => {
  for (const body of [
    {
      action: "accept",
      recipients: [...AI_CONSENT_RECIPIENTS],
      version: "older",
    },
    {
      action: "accept",
      recipients: ["OpenRouter"],
      version: AI_CONSENT_VERSION,
    },
    { action: "accept", version: AI_CONSENT_VERSION },
    { action: "accept" },
  ]) {
    const { granted, options } = handlerHarness();
    const response = await handleAiConsentRequest(
      consentRequest(body),
      options,
    );
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, "consent_version_mismatch");
    assert.equal(granted.length, 0);
  }
});

test("withdrawing and reading status use the verified user", async () => {
  const { options, withdrawn } = handlerHarness();
  const withdraw = await handleAiConsentRequest(
    consentRequest({ action: "withdraw" }),
    options,
  );
  assert.deepEqual(await withdraw.json(), { granted: false });
  assert.deepEqual(withdrawn, [USER_ID]);

  const status = await handleAiConsentRequest(
    consentRequest({ action: "status" }),
    options,
  );
  assert.deepEqual(await status.json(), { granted: true });
});

test("requests without a valid identity, a known action or a working database are refused", async () => {
  const { options } = handlerHarness();
  assert.equal(
    (
      await handleAiConsentRequest(
        consentRequest({ action: "status" }, null),
        options,
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await handleAiConsentRequest(consentRequest({ action: "status" }), {
        ...options,
        getVerifiedUserId: async () => null,
      })
    ).status,
    401,
  );
  assert.equal(
    (await handleAiConsentRequest(consentRequest({ action: "dance" }), options))
      .status,
    400,
  );
  assert.equal(
    (await handleAiConsentRequest(consentRequest({ action: "status" }), {}))
      .status,
    503,
  );
  const unavailable = await handleAiConsentRequest(
    consentRequest({ action: "status" }),
    {
      ...options,
      verifier: {
        hasConsent: async () => {
          throw new ConsentVerificationError();
        },
      },
    },
  );
  assert.equal(unavailable.status, 503);
  assert.equal(
    (await unavailable.json()).code,
    "consent_verification_unavailable",
  );
});

test("a consent counts only for exactly the text it was given to", () => {
  const legacy = {
    recipients: "OpenRouter, Google Vertex AI",
    version: LEGACY_AI_CONSENT_VERSION,
  };
  assert.equal(consentCovers(current, AI_CONSENT_VERSION), true);
  assert.equal(consentCovers(legacy, LEGACY_AI_CONSENT_VERSION), true);
  // Different recipients: neither covers the other.
  assert.equal(consentCovers(legacy, AI_CONSENT_VERSION), false);
  assert.equal(consentCovers(current, LEGACY_AI_CONSENT_VERSION), false);
  // A version this server does not publish never counts, stored or required.
  for (const version of ["unknown", "2026-12-v1"]) {
    assert.equal(consentCovers(current, version), false);
    assert.equal(consentCovers({ ...current, version }, version), false);
  }
  // The right version with other recipients never counts.
  assert.equal(
    consentCovers({ recipients: "Somebody Else", version: AI_CONSENT_VERSION }),
    false,
  );
  assert.equal(
    consentCovers(
      { recipients: AI_CONSENT_RECIPIENTS_KEY, version: LEGACY_AI_CONSENT_VERSION },
      LEGACY_AI_CONSENT_VERSION,
    ),
    false,
  );
});

test("the required consent is the text the app shows: none means WiNGR 1.0, unknown means current", () => {
  const request = (version?: string) =>
    new Request("https://example.test", {
      headers:
        version === undefined ? {} : { [AI_CONSENT_VERSION_HEADER]: version },
    });
  assert.equal(requiredConsentVersion(request()), LEGACY_AI_CONSENT_VERSION);
  assert.equal(
    requiredConsentVersion(request(LEGACY_AI_CONSENT_VERSION)),
    LEGACY_AI_CONSENT_VERSION,
  );
  for (const version of [AI_CONSENT_VERSION, "2026-12-v1", "unknown", ""])
    assert.equal(requiredConsentVersion(request(version)), AI_CONSENT_VERSION);
});

// One user's row, read and written through the real verifier and handler.
function consentBackend() {
  let row: { granted: boolean; recipients: string; version: string } | null =
    null;
  const options = {
    getVerifiedUserId: async () => USER_ID,
    store: {
      grant: async (_userId: string, version: string) => {
        row = {
          granted: true,
          recipients: consentRecipientsKey(version)!,
          version,
        };
      },
      withdraw: async () => {
        if (row) row.granted = false;
      },
    },
    verifier: createSupabaseConsentVerifier({
      fetchImpl: (async () =>
        Response.json(row ?? { granted: false })) as typeof fetch,
      publishableKey: "publishable",
      supabaseUrl: "https://project.supabase.co",
    }),
  };
  const send = async (body: unknown, headers?: Record<string, string>) =>
    (
      await handleAiConsentRequest(
        consentRequest(body, TOKEN, headers),
        options,
      )
    ).json();
  // Exactly what each app sends.
  const app = (recipients: string[], version: string, header = true) => {
    const headers = header
      ? { "x-wingr-ai-consent-version": version }
      : undefined;
    return {
      accept: () => send({ action: "accept", recipients, version }, headers),
      status: () => send({ action: "status" }, headers),
      withdraw: () => send({ action: "withdraw" }, headers),
    };
  };
  return {
    // WiNGR 1.0 names Google Vertex AI and sends no header.
    app10: app(["OpenRouter", "Google Vertex AI"], "2026-11-v1", false),
    current: app(["OpenRouter", "Mistral AI"], "2026-12-v2"),
    // A consent given to an earlier text.
    storeEarlier: (version: string, recipients: string) => {
      row = { granted: true, recipients, version };
    },
    send,
    storedRow: () => row,
    storedVersion: () => row?.version,
  };
}

test("WiNGR 1.0 can still give, read and withdraw its consent, which names Google Vertex AI", async () => {
  const { app10, current, storedRow } = consentBackend();
  assert.deepEqual(await app10.status(), { granted: false });
  assert.deepEqual(await app10.accept(), { granted: true });
  assert.deepEqual(storedRow(), {
    granted: true,
    recipients: "OpenRouter, Google Vertex AI",
    version: "2026-11-v1",
  });
  assert.deepEqual(await app10.status(), { granted: true });
  // It never counts for WiNGR 1.1, whose text names Mistral AI.
  assert.deepEqual(await current.status(), { granted: false });
  await app10.withdraw();
  assert.deepEqual(await app10.status(), { granted: false });
});

test("each app's consent request must name the recipients of the version it sends", async () => {
  const { send, storedRow } = consentBackend();
  const header = { "x-wingr-ai-consent-version": "2026-12-v2" };
  for (const [recipients, version] of [
    [["OpenRouter", "Google Vertex AI"], "2026-12-v2"],
    [["OpenRouter", "Mistral AI"], "2026-11-v1"],
    [["OpenRouter", "Google Vertex AI"], "2026-12-v1"],
  ] as const)
    assert.deepEqual(
      await send({ action: "accept", recipients, version }, header),
      { code: "consent_version_mismatch" },
    );
  assert.equal(storedRow(), null);
});

test("after updating from 1.0 the user is asked again, and the new answer is stored", async () => {
  const { current, storeEarlier, storedVersion } = consentBackend();
  storeEarlier("2026-11-v1", "OpenRouter, Google Vertex AI");
  assert.deepEqual(await current.status(), { granted: false });
  assert.deepEqual(await current.accept(), { granted: true });
  assert.equal(storedVersion(), "2026-12-v2");
  assert.deepEqual(await current.status(), { granted: true });
  await current.withdraw();
  assert.deepEqual(await current.status(), { granted: false });
});
