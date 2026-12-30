import assert from "node:assert/strict";
import test from "node:test";
import { sanitizeAnalyticsEvent } from "./analytics-guard";
import type { OnboardingProgressStorage } from "./onboarding-progress";
import { CANCEL_REASONS, claimCancelReasonQuestion } from "./paywall-cancel";

function memoryStorage(): OnboardingProgressStorage {
  const values = new Map<string, string>();
  return {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
}

test("the cancel question is asked once per device", async () => {
  const storage = memoryStorage();
  assert.equal(await claimCancelReasonQuestion(storage), true);
  assert.equal(await claimCancelReasonQuestion(storage), false);
});

test("nobody is asked when it cannot be remembered", async () => {
  const storage = memoryStorage();
  storage.setItem = async () => {
    throw new Error("storage unavailable");
  };
  assert.equal(await claimCancelReasonQuestion(storage), false);
});

test("every cancel reason passes the analytics guard as an id, never as its label", () => {
  for (const { id, label } of CANCEL_REASONS) {
    const send = (reason: string) =>
      sanitizeAnalyticsEvent({
        event: "paywall_cancel_reason_selected",
        properties: { plan: "monthly", reason },
      })?.properties;
    assert.deepEqual(send(id), { plan: "monthly", reason: id });
    assert.deepEqual(send(label), { plan: "monthly" });
  }
});
