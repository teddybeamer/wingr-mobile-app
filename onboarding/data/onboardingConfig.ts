import type { OnboardingStepId } from "../types/onboarding";

// The welcome pager (onboarding/screens/WelcomeScreen.tsx) holds the questions
// and the reply simulator or story flow, then hands over to testimonials and
// the paywall. AI consent is asked in the app before the first upload.
export const onboardingStepOrder: OnboardingStepId[] = [
  "welcome",
  "testimonials",
  "paywall",
];
