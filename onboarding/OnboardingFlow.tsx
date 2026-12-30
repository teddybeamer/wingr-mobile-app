import type { ReactElement } from "react";
import { useCallback, useEffect } from "react";
import { posthog } from "../lib/posthog";
import { PaywallScreen } from "./screens/PaywallScreen";
import { TestimonialsScreen } from "./screens/TestimonialsScreen";
import { WelcomeScreen } from "./screens/WelcomeScreen";
import { useOnboardingFlow } from "./hooks/useOnboardingFlow";
import type {
  OnboardingScreenProps,
  OnboardingStepId,
} from "./types/onboarding";

type OnboardingFlowProps = {
  initialStepId?: OnboardingStepId;
  moreVisible?: boolean;
  onComplete: () => void | Promise<void>;
  onMore?: () => void;
};

const screenMap: Record<
  OnboardingStepId,
  (props: OnboardingScreenProps) => ReactElement
> = {
  paywall: PaywallScreen,
  testimonials: TestimonialsScreen,
  welcome: WelcomeScreen,
};

export function OnboardingFlow({
  initialStepId,
  moreVisible,
  onComplete,
  onMore,
}: OnboardingFlowProps) {
  const { currentIndex, currentStepId, goNext, totalSteps } =
    useOnboardingFlow(initialStepId);
  const completeOnboarding = useCallback(async () => {
    posthog.capture("onboarding_completed", { method: "purchase" });
    await onComplete();
  }, [onComplete]);

  // Once each time a step comes into view, so the funnel shows how far users
  // get, also on the first step of a resumed onboarding.
  useEffect(() => {
    posthog.capture("onboarding_step_viewed", {
      step_id: currentStepId,
      step_index: currentIndex,
      total_steps: totalSteps,
    });
  }, [currentStepId]);

  const handleNext = () => {
    posthog.capture("onboarding_step_advanced", {
      step_id: currentStepId,
      step_index: currentIndex,
      total_steps: totalSteps,
    });
    goNext();
  };

  const ScreenComponent = screenMap[currentStepId];
  return (
    <ScreenComponent
      moreVisible={moreVisible}
      onComplete={completeOnboarding}
      onMore={onMore}
      onNext={handleNext}
    />
  );
}
