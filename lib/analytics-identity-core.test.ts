import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createAnalyticsIdentity, markerFor } from "./analytics-identity-core";

const ID = "01993b7e-0000-7000-8000-000000000001";

function setup({
  disabled = false,
  optedOut = false,
  stored = null as string | null,
  sync = async () => {},
} = {}) {
  const state = {
    distinctId: ID,
    marker: stored,
    optedOut,
    ready: false,
    sync: sync as () => Promise<unknown>,
  };
  const calls: string[] = [];
  const identity = createAnalyticsIdentity({
    analytics: {
      isDisabled: disabled,
      get optedOut() {
        assert.ok(state.ready, "the stored choice is read after ready()");
        return state.optedOut;
      },
      async ready() {
        await Promise.resolve();
        state.ready = true;
      },
      // Like the SDK: empty until its file has loaded.
      getDistinctId: () => (state.ready ? state.distinctId : ""),
    },
    revenueCat: {
      async setAttributes(attributes) {
        calls.push(`set:${attributes.$posthogUserId}`);
      },
      async syncAttributes() {
        calls.push("sync");
        await state.sync();
      },
    },
    marker: {
      get: async () => state.marker,
      set: async (value) => {
        state.marker = value;
      },
    },
    purchaseWaitMs: 20,
  });
  return { calls, identity, state };
}

test("a new user's analytics ID reaches RevenueCat at launch, before any purchase", async () => {
  const { calls, identity } = setup();
  await identity.link("user");
  assert.deepEqual(calls, [`set:${ID}`, "sync"]);
  await identity.beforePurchase();
  await identity.link("user");
  assert.deepEqual(calls, [`set:${ID}`, "sync"], "nothing is sent twice");
});

test("a later launch without changes makes no network call", async () => {
  const { calls, identity } = setup({ stored: markerFor("user", ID) });
  await identity.link("user");
  // Local only: RevenueCat's SDK ignores an unchanged value.
  assert.deepEqual(calls, [`set:${ID}`]);
});

test("a purchase right after launch waits for the sync in progress", async () => {
  let finish = () => {};
  const { calls, identity } = setup({
    sync: () => new Promise<void>((resolve) => (finish = resolve)),
  });
  void identity.link("user");
  let purchased = false;
  const purchase = identity.beforePurchase().then(() => (purchased = true));
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(purchased, false);
  finish();
  await purchase;
  assert.deepEqual(calls, [`set:${ID}`, "sync"]);
});

test("a hanging or failing sync never blocks or fails a purchase", async () => {
  const hanging = setup({ sync: () => new Promise(() => {}) });
  void hanging.identity.link("user");
  await hanging.identity.beforePurchase();

  const offline = setup({ sync: async () => Promise.reject(new Error("offline")) });
  await offline.identity.link("user");
  await offline.identity.beforePurchase();
  assert.equal(offline.state.marker, null);

  // Back online: the next call sends it.
  offline.state.sync = async () => {};
  await offline.identity.update();
  assert.equal(offline.state.marker, markerFor("user", ID));
});

test("turning sharing off empties the attribute, and turning it on restores the same ID", async () => {
  const { calls, identity, state } = setup();
  await identity.link("user");
  state.optedOut = true;
  await identity.update();
  state.optedOut = false;
  await identity.update();
  assert.deepEqual(calls, [`set:${ID}`, "sync", "set:", "sync", `set:${ID}`, "sync"]);
});

test("quick changes of the switch end at the last choice", async () => {
  const { calls, identity, state } = setup();
  await identity.link("user");
  state.optedOut = true;
  void identity.update();
  state.optedOut = false;
  void identity.update();
  state.optedOut = true;
  await identity.update();
  assert.equal(calls.filter((call) => call.startsWith("set:")).at(-1), "set:");
});

test("a user who has opted out never sends the analytics ID", async () => {
  const { calls, identity } = setup({ optedOut: true });
  await identity.link("user");
  await identity.beforePurchase();
  assert.deepEqual(calls, ["set:", "sync"]);
});

test("builds without PostHog leave RevenueCat alone", async () => {
  const { calls, identity } = setup({ disabled: true });
  await identity.link("user");
  await identity.beforePurchase();
  await identity.unlink();
  assert.deepEqual(calls, []);
});

test("deleting the account empties the attribute, and the next account gets the new ID", async () => {
  const { calls, identity, state } = setup();
  await identity.link("old-user");
  await identity.unlink();
  await identity.update();
  state.distinctId = "new-analytics-id";
  await identity.link("new-user");
  assert.deepEqual(calls, [`set:${ID}`, "sync", "set:", "set:new-analytics-id", "sync"]);
});

test("an update still waiting when the account is deleted writes nothing", async () => {
  const { calls, identity } = setup();
  const pending = identity.link("user");
  await identity.unlink();
  await pending;
  assert.deepEqual(calls, ["set:"]);
});

test("a reinstall replaces the ID and the marker never contains an identifier", async () => {
  const { calls, identity, state } = setup({ stored: markerFor("user", "id-before-reinstall") });
  await identity.link("user");
  assert.deepEqual(calls, [`set:${ID}`, "sync"]);
  assert.match(state.marker ?? "", /^linked:[0-9a-f]{1,8}$/);
});

test("the link is wired in: launch, purchase, deletion before logOut, and no identify()", () => {
  const revenuecat = readFileSync("lib/revenuecat.ts", "utf8");
  assert.match(revenuecat, /void analyticsIdentity\.link\(appUserID\)/);
  assert.match(
    revenuecat,
    /await analyticsIdentity\.beforePurchase\(\);\s+return Purchases\.purchasePackage/,
  );
  assert.match(
    revenuecat,
    /await analyticsIdentity\.unlink\(\);\s+await revenueCatIdentity\.clear/,
  );
  for (const file of ["lib/analytics-identity.ts", "lib/posthog.ts", "App.tsx"]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /posthog\.(identify|alias)\(/);
  }
});
