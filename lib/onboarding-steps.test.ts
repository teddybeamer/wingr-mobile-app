import assert from "node:assert/strict";
import test from "node:test";
import { onboardingStepOrder } from "../onboarding/data/onboardingConfig";

test("the welcome pager hands over to Testimonials, then the Paywall", () => {
  // The questions and the reply simulator live inside the welcome step.
  assert.deepEqual(onboardingStepOrder, ["welcome", "testimonials", "paywall"]);
});

test("a returning user who finished onboarding can open straight at the Paywall", () => {
  // App.tsx starts onboarding at "paywall" for the launch route "paywall".
  assert.equal(onboardingStepOrder.at(-1), "paywall");
});
