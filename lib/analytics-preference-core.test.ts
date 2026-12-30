import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  createAnalyticsPreference,
  type AnalyticsClient,
} from "./analytics-preference-core";

function fakeClient(optedOut: boolean) {
  const calls: string[] = [];
  let ready = false;
  const client: AnalyticsClient = {
    async ready() {
      ready = true;
    },
    get optedOut() {
      return optedOut;
    },
    optIn() {
      assert.ok(ready, "optIn only after the stored choice has loaded");
      optedOut = false;
      calls.push("optIn");
    },
    optOut() {
      assert.ok(ready, "optOut only after the stored choice has loaded");
      optedOut = true;
      calls.push("optOut");
    },
    clearQueue() {
      calls.push("clearQueue");
    },
  };
  return { calls, client };
}

test("the switch reflects the SDK's stored opt-out", async () => {
  assert.equal(await createAnalyticsPreference(fakeClient(false).client).isEnabled(), true);
  assert.equal(await createAnalyticsPreference(fakeClient(true).client).isEnabled(), false);
  assert.equal(createAnalyticsPreference(fakeClient(true).client).isEnabledNow(), false);
});

test("turning it off opts out and drops events still waiting on the device", async () => {
  const { calls, client } = fakeClient(false);
  const preference = createAnalyticsPreference(client);
  await preference.setEnabled(false);
  assert.deepEqual(calls, ["optOut", "clearQueue"]);
  assert.equal(await preference.isEnabled(), false);
});

test("turning it on opts in", async () => {
  const { calls, client } = fakeClient(true);
  const preference = createAnalyticsPreference(client);
  await preference.setEnabled(true);
  assert.deepEqual(calls, ["optIn"]);
  assert.equal(await preference.isEnabled(), true);
});

test("every change is passed on after the choice is stored", async () => {
  const { client } = fakeClient(false);
  const seen: boolean[] = [];
  const preference = createAnalyticsPreference({
    ready: () => client.ready(),
    get optedOut() {
      return client.optedOut;
    },
    optIn: () => client.optIn(),
    optOut: () => client.optOut(),
    clearQueue: () => client.clearQueue(),
    onChange: () => seen.push(client.optedOut),
  });
  await preference.setEnabled(false);
  await preference.setEnabled(true);
  assert.deepEqual(seen, [true, false]);
});

test("deleting the account keeps the analytics choice and resets every PostHog identifier", () => {
  const source = readFileSync("lib/account-local-state.ts", "utf8");
  assert.match(source, /posthog\.reset\(\[PostHogPersistedProperty\.OptedOut\]\)/);
});

test("PostHog starts from the agreed default and never asks for feature flags or surveys", () => {
  const source = readFileSync("lib/posthog.ts", "utf8");
  assert.match(source, /defaultOptIn: ANALYTICS_ENABLED_BY_DEFAULT/);
  assert.match(source, /disableRemoteFeatureFlags: true/);
  assert.match(source, /preloadFeatureFlags: false/);
  assert.match(source, /disableSurveys: true/);
});
