import assert from "node:assert/strict";
import test from "node:test";
import type { OnboardingProgressStorage } from "./onboarding-progress";
import { createReviewPrompt } from "./review-prompt";

function setup() {
  const values = new Map<string, string>();
  const storage: OnboardingProgressStorage = {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
  const state = { available: true, requests: 0 };
  const requestReview = async () => {
    state.requests += 1;
    return state.available;
  };
  // A new launch: same storage, nothing in memory.
  const launch = () => createReviewPrompt({ requestReview, storage });
  return { launch, state, storage };
}

test("the review prompt comes at the third copied generation, once", async () => {
  const { launch, state } = setup();
  const copied = launch();
  await copied({ id: "1-0" });
  await copied({ id: "opener-1-0" });
  assert.equal(state.requests, 0);
  await copied({ id: "2-0" });
  assert.equal(state.requests, 1);
  await copied({ id: "3-0" });
  await launch()({ id: "1-0" });
  assert.equal(state.requests, 1);
});

test("copying the same card again does not count", async () => {
  const { launch, state } = setup();
  const copied = launch();
  const reply = { id: "1-0" };
  for (let i = 0; i < 5; i += 1) await copied(reply);
  assert.equal(state.requests, 0);
});

test("copies are remembered across launches, where ids start over", async () => {
  const { launch, state } = setup();
  for (let i = 0; i < 3; i += 1) await launch()({ id: "1-0" });
  assert.equal(state.requests, 1);
});

test("quick copies are all counted and ask only once", async () => {
  const { launch, state } = setup();
  const copied = launch();
  await Promise.all([1, 2, 3, 4].map((id) => copied({ id })));
  assert.equal(state.requests, 1);
});

test("a prompt that could not be shown is tried again at the next copy", async () => {
  const { launch, state } = setup();
  const copied = launch();
  state.available = false;
  for (let id = 0; id < 3; id += 1) await copied({ id });
  assert.equal(state.requests, 1);
  state.available = true;
  await copied({ id: 3 });
  await copied({ id: 4 });
  assert.equal(state.requests, 2);
});

test("a storage failure never reaches the copy button", async () => {
  const { launch, state, storage } = setup();
  storage.setItem = async () => {
    throw new Error("storage unavailable");
  };
  const copied = launch();
  for (let id = 0; id < 4; id += 1) await copied({ id });
  assert.equal(state.requests, 0);
});
