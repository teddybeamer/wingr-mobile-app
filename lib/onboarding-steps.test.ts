import assert from "node:assert/strict";
import test from "node:test";
import {
  onboardingFlow,
  onboardingStepOrder,
} from "../onboarding/data/onboardingConfig";

test("the welcome pager hands over to Testimonials, then the Paywall", () => {
  // The questions and the reply simulator live inside the welcome step.
  assert.deepEqual(onboardingStepOrder, ["welcome", "testimonials", "paywall"]);
});

test("the step a used onboarding reply resumes at is in the flow", () => {
  // lib/onboarding-progress.ts always resumes at Testimonials.
  assert.ok(onboardingStepOrder.includes("testimonials"));
});

test("every onboarding step has content and appears once", () => {
  assert.equal(new Set(onboardingStepOrder).size, onboardingStepOrder.length);
  assert.equal(onboardingFlow.length, onboardingStepOrder.length);
  for (const step of onboardingFlow) assert.equal(step.content.id, step.id);
});
