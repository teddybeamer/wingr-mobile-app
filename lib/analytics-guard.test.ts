import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { ANALYTICS_EVENTS, sanitizeAnalyticsEvent } from "./analytics-guard";
import {
  AGE_QUESTION,
  CHANGE_QUESTION,
  LOSE_QUESTION,
} from "../onboarding/welcome/questions";

test("WiNGR's own events keep their codes and numbers", () => {
  assert.deepEqual(
    sanitizeAnalyticsEvent({
      event: "screenshot_analysis_failed",
      properties: {
        $os: "iOS",
        duration_ms: 4210,
        error_code: "unusable_screenshot",
        failure_reason: "unreadable_image",
        flow: "pro",
        http_status: 422,
        output_contract: "vibe_reply_no_transcript_v1",
      },
    }),
    {
      event: "screenshot_analysis_failed",
      properties: {
        $os: "iOS",
        duration_ms: 4210,
        error_code: "unusable_screenshot",
        failure_reason: "unreadable_image",
        flow: "pro",
        http_status: 422,
        output_contract: "vibe_reply_no_transcript_v1",
      },
    },
  );
});

test("content never leaves the device, even if a property carries it by mistake", () => {
  const result = sanitizeAnalyticsEvent({
    event: "reply_copied",
    properties: {
      tone: "Haha okay, but what did the dog think of it?",
      reply: "Haha okay, but what did the dog think of it?",
      screenshot: "data:image/jpeg;base64,/9j/4AAQSkZJRg",
      context: "we matched yesterday",
      error_code: "a".repeat(65),
    },
  });
  assert.deepEqual(result, { event: "reply_copied", properties: {} });
});

test("onboarding, picker and consent events keep only their codes", () => {
  assert.deepEqual(
    sanitizeAnalyticsEvent({
      event: "photo_permission_denied",
      properties: {
        can_ask_again: false,
        flow: "onboarding",
        uri: "file:///a.png",
      },
    }),
    {
      event: "photo_permission_denied",
      properties: { can_ask_again: false, flow: "onboarding" },
    },
  );
  assert.deepEqual(
    sanitizeAnalyticsEvent({
      event: "ai_consent_declined",
      properties: { flow: "pro", source: "prompt" },
    }),
    {
      event: "ai_consent_declined",
      properties: { flow: "pro", source: "prompt" },
    },
  );
  assert.deepEqual(
    sanitizeAnalyticsEvent({
      event: "onboarding_completed",
      properties: { method: "restore", source: "Restored my purchase" },
    }),
    { event: "onboarding_completed", properties: { method: "restore" } },
  );
});

test("the welcome answers are sent as ids, never as label text", () => {
  // Every answer id of the welcome questions passes the guard as it is.
  for (const question of [AGE_QUESTION, LOSE_QUESTION, CHANGE_QUESTION]) {
    for (const choice of question.choices) {
      assert.deepEqual(
        sanitizeAnalyticsEvent({
          event: "onboarding_answers_submitted",
          properties: { struggle: choice.id },
        })?.properties,
        { struggle: choice.id },
      );
    }
  }
  assert.deepEqual(
    sanitizeAnalyticsEvent({
      event: "onboarding_answers_submitted",
      properties: {
        age_range: "25-34",
        hoped_change: "Turning chats into dates",
        onboarding_flow: "story",
        struggle: "starting",
      },
    })?.properties,
    { age_range: "25-34", onboarding_flow: "story", struggle: "starting" },
  );
});

test("an opener that Get Replies asked for says so with its source", () => {
  assert.deepEqual(
    sanitizeAnalyticsEvent({
      event: "opener_starters_started",
      properties: {
        output_contract: "opener_angle_v1",
        source: "replies_fallback",
      },
    })?.properties,
    { output_contract: "opener_angle_v1", source: "replies_fallback" },
  );
});

test("taps, screens, exceptions and unknown events are dropped", () => {
  for (const event of [
    "$autocapture",
    "$screen",
    "$exception",
    "$identify",
    "something_new",
  ]) {
    assert.equal(
      sanitizeAnalyticsEvent({ event, properties: { tone: "playful" } }),
      null,
    );
  }
  assert.equal(sanitizeAnalyticsEvent(null), null);
});

test("lifecycle events keep versions but not the opening link, and UI text is stripped", () => {
  assert.deepEqual(
    sanitizeAnalyticsEvent({
      event: "Application Opened",
      properties: {
        $app_version: "1.1.0",
        $el_text: "Get Replies",
        $elements_chain: "Pressable:text=Get Replies",
        build: "12",
        url: "wingr://openers?photo=abc",
        version: "1.1.0",
      },
    }),
    {
      event: "Application Opened",
      properties: { $app_version: "1.1.0", build: "12", version: "1.1.0" },
    },
  );
});

// Every event name the app passes to PostHog must be allowed, or it would be
// dropped silently.
test("every event the app captures is in the allowlist", () => {
  const root = join(__dirname, "..");
  const files: string[] = [join(root, "App.tsx")];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.tsx?$/.test(name) && !name.includes(".test."))
        files.push(path);
    }
  };
  for (const dir of ["components", "hooks", "lib", "onboarding", "screens"]) {
    walk(join(root, dir));
  }
  const captured = new Set<string>();
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const call of source.matchAll(/capture\(\s*([^,)]*)/g)) {
      for (const literal of call[1].matchAll(/["']([^"']+)["']/g)) {
        captured.add(literal[1]);
      }
    }
    for (const literal of source.matchAll(
      /copyEvent\s*=\s*["']([^"']+)["']/g,
    )) {
      captured.add(literal[1]);
    }
  }
  assert.ok(captured.size >= 25, `only found ${captured.size} events`);
  const allowed = new Set<string>(ANALYTICS_EVENTS);
  assert.deepEqual(
    [...captured].filter((name) => !allowed.has(name)),
    [],
  );
});

test("a finished purchase says which plan, and missing prices say why", () => {
  for (const [event, properties] of [
    ["paywall_purchase_completed", { plan: "weekly" }],
    ["paywall_purchase_completed", { plan: "monthly" }],
    ["paywall_prices_unavailable", { reason: "request_failed" }],
    ["paywall_prices_unavailable", { reason: "no_plans" }],
  ] as const) {
    assert.deepEqual(sanitizeAnalyticsEvent({ event, properties }), {
      event,
      properties,
    });
  }
});

test("every onboarding page reports itself, so the funnel has no blind spots", () => {
  const source = readFileSync(
    join(__dirname, "../onboarding/screens/WelcomeScreen.tsx"),
    "utf8",
  );
  const pages = source.match(/const PAGE = \{([^}]*)\}/)![1];
  const ids = [
    ...source.match(/const PAGE_IDS = \[([^\]]*)\]/)![1].matchAll(/"([^"]+)"/g),
  ].map((match) => match[1]);
  // Same pages in the same order: "wrapUp: 8" is reported as "wrap-up".
  assert.deepEqual(
    ids,
    [...pages.matchAll(/(\w+): \d+/g)].map((match) =>
      match[1].replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`),
    ),
  );
  for (const page_id of ids) {
    const event = {
      event: "onboarding_page_viewed",
      properties: { page_id },
    };
    assert.deepEqual(sanitizeAnalyticsEvent(event), event);
  }
});
