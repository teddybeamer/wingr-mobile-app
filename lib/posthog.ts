import PostHog from "posthog-react-native";
import Constants from "expo-constants";
import { sanitizeAnalyticsEvent } from "./analytics-guard";

// Configuration loaded from app.config.js extras via expo-constants.
// Environment variables are read at build time in app.config.js.
const projectToken = Constants.expoConfig?.extra?.posthogProjectToken as
  | string
  | undefined;
const host = Constants.expoConfig?.extra?.posthogHost as string | undefined;
const isPostHogConfigured =
  Boolean(projectToken) && projectToken !== "phc_your_project_token_here";
// The local staging wrapper intentionally does not load the repository's
// production .env file. Keep staging development traffic out of production
// analytics while allowing the SDK to remain safely disabled.
const isStagingDevelopment = process.env.EXPO_PUBLIC_WINGR_STAGING === "1";

if (__DEV__ && !isStagingDevelopment && !isPostHogConfigured) {
  throw new Error(
    "POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, " +
      "this causes events to be silently missed. " +
      "This error stops appearing once POSTHOG_PROJECT_TOKEN is configured",
  );
}

if (__DEV__ && !isStagingDevelopment && !host) {
  throw new Error(
    "POSTHOG_HOST variable required by PostHog is missing or un-configured, " +
      "this causes events to be silently missed. " +
      "This error stops appearing once POSTHOG_HOST is configured",
  );
}

// Whether usage data is shared before the user touches the "Share Usage Data"
// switch in More. OWNER DECISION PENDING: `true` keeps the behaviour WiNGR has
// shipped so far (analytics on, the switch works as an opt-out). Under the
// strict reading of ePrivacy art. 5(3), only `false` (opt-in) counts as
// consent. See _investigations/release-1.1 for the assessment.
export const ANALYTICS_ENABLED_BY_DEFAULT = true;

export const posthog = new PostHog(projectToken || "placeholder_key", {
  host: host || undefined,
  disabled: !isPostHogConfigured,
  // The user's choice in More is stored by the SDK itself and wins over this.
  defaultOptIn: ANALYTICS_ENABLED_BY_DEFAULT,
  // WiNGR uses neither feature flags nor surveys. Without these, the SDK would
  // call /flags with its identifiers on every launch, even when opted out.
  disableRemoteFeatureFlags: true,
  preloadFeatureFlags: false,
  disableSurveys: true,
  // App opened/installed/updated: the basis for retention and active users.
  captureAppLifecycleEvents: true,
  // Every event passes the allowlist first, so no content can leave the device.
  before_send: sanitizeAnalyticsEvent,
  flushAt: 20,
  flushInterval: 10000,
  maxBatchSize: 100,
  maxQueueSize: 1000,
});
