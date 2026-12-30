import { clearAgeGroup } from "./age-group";
import { clearAiConsentCache } from "./ai-consent";
import {
  clearOnboardingCompletion,
  clearOnboardingReplyProgress,
} from "./onboarding-progress";
import { PostHogPersistedProperty } from "posthog-react-native";
import { posthog } from "./posthog";
import { clearRevenueCatIdentity } from "./revenuecat";
import { clearSupabaseAuthSession } from "./supabase-auth";

/** Clears every local value currently tied to a Supabase Wingr account. */
export async function clearAccountLocalState() {
  await clearRevenueCatIdentity().catch(() => {
    // The next initialization still logs in with the replacement Supabase ID.
  });
  await clearSupabaseAuthSession();
  await clearOnboardingReplyProgress();
  await clearAiConsentCache();
  await clearOnboardingCompletion();
  await clearAgeGroup();
  // This intentionally runs after server-side account deletion has succeeded.
  // Every PostHog identifier is reset (the SDK keeps its device ID by default),
  // but the user's "Share Usage Data" choice is a device setting and stays.
  posthog.reset([PostHogPersistedProperty.OptedOut]);
}
