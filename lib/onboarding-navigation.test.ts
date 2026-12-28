import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceOnboardingNavigation,
  createOnboardingNavigation,
  goBackInOnboarding,
  goToOnboardingStep,
} from "../onboarding/navigation-history";

test("onboarding starts at the welcome step", () => {
  assert.equal(createOnboardingNavigation().currentStepId, "welcome");
});

test("Welcome advances to Testimonials, then the Paywall, and back", () => {
  let navigation = createOnboardingNavigation();
  navigation = advanceOnboardingNavigation(navigation);
  assert.equal(navigation.currentStepId, "testimonials");
  navigation = advanceOnboardingNavigation(navigation);
  assert.equal(navigation.currentStepId, "paywall");

  navigation = goBackInOnboarding(navigation);
  assert.equal(navigation.currentStepId, "testimonials");
  navigation = goBackInOnboarding(navigation);
  assert.equal(navigation.currentStepId, "welcome");
  assert.deepEqual(goBackInOnboarding(navigation), navigation);
});

test("advancing past the Paywall stays on the Paywall", () => {
  const paywall = createOnboardingNavigation("paywall");
  assert.deepEqual(advanceOnboardingNavigation(paywall), paywall);
});

test("going to a step keeps the current one in history", () => {
  const navigation = goToOnboardingStep(
    createOnboardingNavigation(),
    "paywall",
  );
  assert.equal(navigation.currentStepId, "paywall");
  assert.deepEqual(navigation.history, ["welcome"]);
  assert.equal(goBackInOnboarding(navigation).currentStepId, "welcome");
});

test("replaceCurrent drops the current step from history", () => {
  let navigation = advanceOnboardingNavigation(createOnboardingNavigation());
  navigation = goToOnboardingStep(navigation, "paywall", {
    replaceCurrent: true,
  });
  assert.equal(navigation.currentStepId, "paywall");
  assert.deepEqual(navigation.history, ["welcome"]);
});

test("going to the current step changes nothing", () => {
  const navigation = advanceOnboardingNavigation(createOnboardingNavigation());
  assert.equal(goToOnboardingStep(navigation, "testimonials"), navigation);
});

test("recovery at Testimonials cannot navigate back", () => {
  const restoredClaim = createOnboardingNavigation("testimonials");
  assert.deepEqual(goBackInOnboarding(restoredClaim), restoredClaim);

  let defensiveRecovery = advanceOnboardingNavigation(
    createOnboardingNavigation(),
  );
  defensiveRecovery = goToOnboardingStep(defensiveRecovery, "testimonials", {
    resetHistory: true,
  });
  assert.equal(defensiveRecovery.currentStepId, "testimonials");
  assert.deepEqual(defensiveRecovery.history, []);
  assert.deepEqual(goBackInOnboarding(defensiveRecovery), defensiveRecovery);
});
