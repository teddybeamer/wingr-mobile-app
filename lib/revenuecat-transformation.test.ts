import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Tests the LOGIC of the transformations in posthog/*.hog by translating its few
// constructs to JavaScript. It does not run PostHog's own Hog engine: PostHog's
// test panel is the final check (see posthog/README.md).
type HogEvent = {
  event: string;
  distinct_id: string;
  properties: Record<string, unknown>;
};

function compile(source: string) {
  const javascript = source
    .replace(/for \(let (\w+), (\w+) in (\w+)\)/g, "for (const [$1, $2] of Object.entries($3))")
    .replace(/\bfun (\w+)/g, "function $1")
    .replace(/:=/g, "=")
    .replace(/\bnot /g, "!")
    .replace(/\band\b(?=[^'\n]*[!\w(])/g, "&&")
    .replace(/\) or |' or /g, (match) => match.replace("or", "||"))
    .replace(/accountId or /g, "accountId || ");
  return new Function(
    "event",
    "empty",
    "has",
    "substring",
    javascript,
  ) as (event: HogEvent, ...stl: unknown[]) => HogEvent | null;
}

// Same behaviour as PostHog's standard library (common/hogvm/typescript).
const empty = (value: unknown) =>
  value === null ||
  value === undefined ||
  value === "" ||
  (typeof value === "object" && Object.keys(value as object).length === 0);
const has = (list: unknown, item: unknown) =>
  Array.isArray(list) && list.includes(item);
const substring = (value: string, start: number, length: number) =>
  value.slice(start - 1, start - 1 + length);

const run = (file: string, event: HogEvent) =>
  compile(readFileSync(`posthog/${file}.hog`, "utf8"))(
    structuredClone(event),
    empty,
    has,
    substring,
  );
const transform = (event: HogEvent) => run("revenuecat-events", event);
const guard = (event: HogEvent) => run("revenuecat-guard", event);

const ACCOUNT_ID = "11111111-2222-4333-8444-555555555555";
const ANALYTICS_ID = "01993b7e-0000-7000-8000-000000000001";

// The shape of RevenueCat's documented sample events.
function revenueCatEvent(
  event: string,
  distinctId: string,
  properties: Record<string, unknown> = {},
): HogEvent {
  return {
    event,
    distinct_id: distinctId,
    properties: {
      insert_id: "insert-1",
      currency: "USD",
      revenue: 9.99,
      product_id: "wingr_monthly",
      subscriber_attributes: { $posthogUserId: distinctId },
      period_type: "NORMAL",
      purchased_at: "2026-12-20T10:00:00Z",
      expiration_at: "2027-01-20T10:00:00Z",
      entitlement_ids: ["pro"],
      presented_offering_id: "default",
      transaction_id: "2000000000001",
      original_transaction_id: "2000000000000",
      aliases: [ACCOUNT_ID],
      app_user_id: ACCOUNT_ID,
      original_app_user_id: ACCOUNT_ID,
      store: "APP_STORE",
      app_id: "app123",
      platform: "iOS",
      rc_subscription_status: "active",
      ...properties,
    },
  };
}

test("linked subscription events keep the subscription data and lose the identifiers", () => {
  const result = transform(
    revenueCatEvent("rc_cancellation_event", ANALYTICS_ID, {
      cancel_reason: "UNSUBSCRIBE",
      rc_subscription_status: "cancelled",
    }),
  );
  assert.equal(result?.distinct_id, ANALYTICS_ID);
  assert.deepEqual(result?.properties, {
    insert_id: "insert-1",
    currency: "USD",
    revenue: 9.99,
    product_id: "wingr_monthly",
    period_type: "NORMAL",
    purchased_at: "2026-12-20T10:00:00Z",
    expiration_at: "2027-01-20T10:00:00Z",
    entitlement_ids: ["pro"],
    presented_offering_id: "default",
    store: "APP_STORE",
    app_id: "app123",
    platform: "iOS",
    rc_subscription_status: "cancelled",
    cancel_reason: "UNSUBSCRIBE",
    $geoip_disable: true,
    rc_environment: "production",
  });
  assert.ok(!JSON.stringify(result).includes(ACCOUNT_ID));
});

test("events without the analytics ID are dropped", () => {
  const anonymous = "$RCAnonymousID:0123456789abcdef0123456789abcdef";
  for (const event of [
    revenueCatEvent("rc_renewal_event", ACCOUNT_ID, { subscriber_attributes: {} }),
    revenueCatEvent("rc_renewal_event", anonymous),
    revenueCatEvent("rc_renewal_event", "older-account", { original_app_user_id: "older-account" }),
    revenueCatEvent("rc_renewal_event", "older-account", { aliases: [ACCOUNT_ID, "older-account"] }),
    revenueCatEvent("rc_renewal_event", ANALYTICS_ID, { app_user_id: null }),
    revenueCatEvent("rc_renewal_event", ""),
  ]) {
    assert.equal(transform(event), null);
  }
});

test("missing aliases do not drop a linked event", () => {
  assert.ok(transform(revenueCatEvent("rc_renewal_event", ANALYTICS_ID, { aliases: null })));
});

test("person properties keep the status, never the account ID or the server's location", () => {
  const result = transform(
    revenueCatEvent("rc_renewal_event", ANALYTICS_ID, {
      $ip: "203.0.113.7",
      $geoip_country_code: "US",
      $set: {
        rc_subscription_status: "active",
        app_user_id: ACCOUNT_ID,
        renamed_account: ACCOUNT_ID,
        $geoip_city_name: "Ashburn",
      },
      $set_once: { $initial_geoip_country_code: "US", first_plan: "monthly" },
    }),
  );
  assert.deepEqual(result?.properties.$set, { rc_subscription_status: "active" });
  assert.deepEqual(result?.properties.$set_once, { first_plan: "monthly" });
  assert.equal(result?.properties.$ip, undefined);
  assert.equal(result?.properties.$geoip_country_code, undefined);
});

test("the app's own events are not touched", () => {
  for (const name of ["reply_copied", "Application Opened", "onboarding_step_viewed"]) {
    const event: HogEvent = {
      event: name,
      distinct_id: ANALYTICS_ID,
      properties: { $ip: "203.0.113.9", $geoip_country_code: "DK", $session_id: "s", tone: "playful" },
    };
    assert.deepEqual(transform(event), event);
  }
});

test("the guard drops what the first transformation did not clean, and nothing else", () => {
  const linked = revenueCatEvent("rc_renewal_event", ANALYTICS_ID);
  // The first transformation failed: PostHog passes the event on unchanged.
  assert.equal(guard(linked), null);
  const cleaned = transform(linked);
  assert.ok(cleaned);
  assert.deepEqual(guard(cleaned), cleaned);
  const own: HogEvent = {
    event: "reply_copied",
    distinct_id: ANALYTICS_ID,
    properties: { tone: "playful" },
  };
  assert.deepEqual(guard(own), own);
});
