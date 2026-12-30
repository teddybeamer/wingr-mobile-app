import assert from "node:assert/strict";
import test from "node:test";
import {
  AI_CONSENT_VERSION,
  AI_CONSENT_VERSION_HEADER,
} from "../supabase/functions/_shared/ai-consent";
import { ADULT_HEADER } from "../supabase/functions/_shared_v2/tones";
import { saveAgeRange } from "./age-group";
import { ConversationApiError, postJsonToWingrBackend } from "./wingr-api";
import { input, result } from "../supabase/functions/_shared/test-fixtures";
import { ConversationError } from "../supabase/functions/_shared/conversation";

const authentication = async () => ({
  accessToken: "user-token",
  publishableKey: "publishable-key",
  userId: "user-id",
});

test("app preserves only validated availability timestamps on usage-limit errors", async (t) => {
  const previous = process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
  process.env.EXPO_PUBLIC_WINGR_API_BASE_URL = "https://wingr.example";
  t.after(() => {
    if (previous === undefined)
      delete process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
    else process.env.EXPO_PUBLIC_WINGR_API_BASE_URL = previous;
  });
  const values = [
    "2026-10-09T16:34:00+02:00",
    undefined,
    "PRIVATE",
    "2026-02-30T12:00:00Z",
  ];
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      { code: "usage_limit", retryAt: values.shift(), error: "PRIVATE" },
      { status: 429 },
    ),
  );
  for (const expected of [
    "2026-10-09T14:34:00.000Z",
    undefined,
    undefined,
    undefined,
  ]) {
    await assert.rejects(
      postJsonToWingrBackend(
        "/ai-conversation",
        input,
        undefined,
        authentication,
      ),
      (failure: unknown) => {
        assert.ok(failure instanceof ConversationError);
        assert.equal(failure.kind, "usage_limit");
        assert.equal(failure.retryAt, expected);
        assert.ok(!failure.message.includes("PRIVATE"));
        return true;
      },
    );
  }
  assert.equal(mock.mock.callCount(), 4);
});

test("app posts the image and selected tone to the sole endpoint once", async (t) => {
  const previous = process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
  process.env.EXPO_PUBLIC_WINGR_API_BASE_URL =
    "https://wingr.example/functions/v1/";
  t.after(() => {
    if (previous === undefined)
      delete process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
    else process.env.EXPO_PUBLIC_WINGR_API_BASE_URL = previous;
  });
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, init: RequestInit) => {
      assert.equal(url, "https://wingr.example/functions/v1/ai-conversation");
      assert.deepEqual(JSON.parse(String(init.body)), input);
      assert.equal(
        new Headers(init.headers).get("authorization"),
        "Bearer user-token",
      );
      assert.equal(new Headers(init.headers).get("apikey"), "publishable-key");
      assert.equal(
        new Headers(init.headers).get(AI_CONSENT_VERSION_HEADER),
        AI_CONSENT_VERSION,
      );
      assert.ok(init.signal);
      return Response.json(result);
    },
  );
  assert.deepEqual(
    await postJsonToWingrBackend(
      "/ai-conversation",
      input,
      undefined,
      authentication,
    ),
    result,
  );
  assert.equal(mock.mock.callCount(), 1);
});
test("app fails closed without a configured backend, with no mock replies", async (t) => {
  const previous = process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
  delete process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
  t.after(() => {
    if (previous !== undefined)
      process.env.EXPO_PUBLIC_WINGR_API_BASE_URL = previous;
  });
  const mock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected fetch");
  });
  await assert.rejects(
    postJsonToWingrBackend("/ai-conversation", input),
    /not configured/,
  );
  assert.equal(mock.mock.callCount(), 0);
});
test("app timeout includes stalled body reads and never starts a second request", async (t) => {
  const previous = process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
  process.env.EXPO_PUBLIC_WINGR_API_BASE_URL = "https://wingr.example";
  t.after(() => {
    if (previous === undefined)
      delete process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
    else process.env.EXPO_PUBLIC_WINGR_API_BASE_URL = previous;
  });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      const response = new Response();
      response.json = () =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener("abort", () =>
            reject(new Error("aborted")),
          ),
        );
      return response;
    },
  );
  const pending = postJsonToWingrBackend(
    "/ai-conversation",
    input,
    undefined,
    authentication,
    async () => false,
  );
  // The request is out, so its timer is running.
  while (mock.mock.callCount() === 0)
    await new Promise((resolve) => setImmediate(resolve));
  const rejection = assert.rejects(pending, /took too long/);
  t.mock.timers.tick(35_000);
  await rejection;
  assert.equal(mock.mock.callCount(), 1);
});

test("app preserves safe backend error codes without displaying provider metadata or response text", async (t) => {
  const previous = process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
  process.env.EXPO_PUBLIC_WINGR_API_BASE_URL = "https://wingr.example";
  t.after(() => {
    if (previous === undefined)
      delete process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
    else process.env.EXPO_PUBLIC_WINGR_API_BASE_URL = previous;
  });
  const responses = [
    { code: "provider", providerStatus: 402, error: "PRIVATE CHAT" },
    { code: "invalid_output", error: "PRIVATE CHAT" },
    {
      code: "PRIVATE CHAT",
      providerStatus: "PRIVATE CHAT",
      error: "PRIVATE CHAT",
    },
    { code: "provider", providerStatus: "PRIVATE CHAT", error: "PRIVATE CHAT" },
  ];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(responses.shift(), { status: 502 }),
  );
  for (const expected of [
    /could not analyze/,
    /reliable reply/,
    /could not analyze/,
    /could not analyze/,
  ]) {
    await assert.rejects(
      postJsonToWingrBackend(
        "/ai-conversation",
        input,
        undefined,
        authentication,
      ),
      (failure: unknown) => {
        assert.ok(failure instanceof Error);
        assert.match(failure.message, expected);
        assert.ok(!failure.message.includes("PRIVATE"));
        return true;
      },
    );
  }
});

test("app validates semantic reasons and preserves the HTTP status", async (t) => {
  const previous = process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
  process.env.EXPO_PUBLIC_WINGR_API_BASE_URL = "https://wingr.example";
  t.after(() => {
    if (previous === undefined)
      delete process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
    else process.env.EXPO_PUBLIC_WINGR_API_BASE_URL = previous;
  });
  const reasons = [
    "unreadable_image",
    "no_conversation",
    "ownership_unclear",
    "no_replyable_message",
    "unknown",
    "PRIVATE CHAT",
    null,
    undefined,
  ];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      {
        code: "unusable_screenshot",
        error: "PRIVATE CHAT",
        reason: reasons.shift(),
      },
      { status: 422 },
    ),
  );
  for (const expected of [
    "unreadable_image",
    "no_conversation",
    "ownership_unclear",
    "no_replyable_message",
    "unknown",
    "unknown",
    "unknown",
    "unknown",
  ]) {
    await assert.rejects(
      postJsonToWingrBackend(
        "/ai-conversation-v2",
        input,
        undefined,
        authentication,
      ),
      (failure: unknown) => {
        assert.ok(failure instanceof ConversationApiError);
        assert.equal(failure.errorCode, "unusable_screenshot");
        assert.equal(failure.failureReason, expected);
        assert.equal(failure.httpStatus, 422);
        assert.ok(!failure.message.includes("PRIVATE"));
        return true;
      },
    );
  }
});

test("the app says 18 or over only when the user has answered so", async (t) => {
  const previous = process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
  process.env.EXPO_PUBLIC_WINGR_API_BASE_URL = "https://wingr.example";
  const values = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
  t.after(() => {
    if (previous === undefined)
      delete process.env.EXPO_PUBLIC_WINGR_API_BASE_URL;
    else process.env.EXPO_PUBLIC_WINGR_API_BASE_URL = previous;
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  const sent: (string | null)[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: unknown, init?: RequestInit) => {
      sent.push(new Headers(init?.headers).get(ADULT_HEADER));
      return Response.json(result);
    },
  );
  const ask = () =>
    postJsonToWingrBackend("/ai-opener", input, undefined, authentication);
  await ask();
  await saveAgeRange("13-17");
  await ask();
  await saveAgeRange("18-24");
  await ask();
  assert.deepEqual(sent, [null, null, "1"]);
});
