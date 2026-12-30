import assert from "node:assert/strict";
import test from "node:test";
import {
  clearOnboardingCompletion,
  hasCompletedOnboarding,
  markOnboardingCompleted,
  ONBOARDING_COMPLETED_KEY,
  ONBOARDING_REPLY_DISPLAYED_KEY,
  type OnboardingProgressStorage,
  clearOnboardingReplyProgress,
} from "./onboarding-progress";

function storageWith(value: string | null = null) {
  const values = new Map<string, string>();
  if (value) values.set(ONBOARDING_REPLY_DISPLAYED_KEY, value);
  const storage: OnboardingProgressStorage = {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, nextValue) => {
      values.set(key, nextValue);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
  return { storage, values };
}

test("account cleanup removes the reply marker left by earlier versions", async () => {
  const { storage, values } = storageWith("true");
  await clearOnboardingReplyProgress(storage);
  assert.equal(values.has(ONBOARDING_REPLY_DISPLAYED_KEY), false);
});

test("onboarding completion is persisted per account and cleared with local account state", async () => {
  const { storage, values } = storageWith();
  await markOnboardingCompleted("user-a", storage);
  assert.equal(await hasCompletedOnboarding("user-a", storage), true);
  assert.equal(await hasCompletedOnboarding("user-b", storage), false);
  await clearOnboardingCompletion(storage);
  assert.equal(values.has(ONBOARDING_COMPLETED_KEY), false);
});
