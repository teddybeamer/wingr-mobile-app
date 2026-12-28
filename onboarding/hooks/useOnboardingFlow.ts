import { useState } from "react";
import { onboardingStepOrder } from "../data/onboardingConfig";
import type { OnboardingStepId } from "../types/onboarding";

// The current onboarding step. Steps only move forward; the paywall is last.
export function useOnboardingFlow(initialStepId?: OnboardingStepId) {
  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.max(0, onboardingStepOrder.indexOf(initialStepId ?? "welcome")),
  );
  return {
    currentIndex,
    currentStepId: onboardingStepOrder[currentIndex],
    goNext: () =>
      setCurrentIndex((index) =>
        Math.min(index + 1, onboardingStepOrder.length - 1),
      ),
    totalSteps: onboardingStepOrder.length,
  };
}
