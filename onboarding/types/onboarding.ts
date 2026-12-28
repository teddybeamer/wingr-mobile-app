// The onboarding steps, in order (see onboarding/data/onboardingConfig.ts).
export type OnboardingStepId = "welcome" | "testimonials" | "paywall";

export type OnboardingScreenProps = {
  moreVisible?: boolean;
  // Ends onboarding after a purchase (the paywall).
  onComplete: () => void | Promise<void>;
  onMore?: () => void;
  // Moves on to the next step.
  onNext: () => void;
};
