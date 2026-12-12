import assert from "node:assert/strict";
import test from "node:test";
import { AI_CONSENT_TITLE } from "./ai-consent";
import {
  onboardingFlow,
  onboardingStepOrder,
} from "../onboarding/data/onboardingConfig";
import { onboardingContent } from "../onboarding/data/onboardingContent";

test("consent is asked on the Privacy step, right before a screenshot is chosen", () => {
  assert.equal(onboardingContent.privacy.title, AI_CONSENT_TITLE);
  assert.equal(
    onboardingStepOrder[onboardingStepOrder.indexOf("uploadScreenshot") - 1],
    "privacy",
  );
  assert.equal(
    onboardingStepOrder[onboardingStepOrder.indexOf("uploadScreenshot") + 1],
    "vibecheck",
  );
});

test("every onboarding step has content and appears once", () => {
  assert.equal(new Set(onboardingStepOrder).size, onboardingStepOrder.length);
  assert.equal(onboardingFlow.length, onboardingStepOrder.length);
  for (const step of onboardingFlow) assert.equal(step.content.id, step.id);
});
