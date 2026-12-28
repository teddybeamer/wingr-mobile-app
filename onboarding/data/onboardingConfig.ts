import { onboardingContent } from "./onboardingContent";
import type { OnboardingFlowStep, OnboardingStepId } from "../types/onboarding";

// The welcome pager (onboarding/screens/WelcomeScreen.tsx) now holds the
// questions and the reply simulator, then hands over to testimonials and the
// paywall. The older steps (problem, change, wouldYouSend, privacy,
// uploadScreenshot, vibecheck) keep their screens but are not in the flow.
// AI consent is asked in the app before the first upload.
export const onboardingStepOrder: OnboardingStepId[] = [
  "welcome",
  "testimonials",
  "paywall",
];

export const onboardingFlow: OnboardingFlowStep[] = onboardingStepOrder.map(
  (id) => ({
    content: onboardingContent[id],
    id,
  }),
);
