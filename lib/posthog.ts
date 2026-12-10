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

export const posthog = new PostHog(projectToken || "placeholder_key", {
  host: host || undefined,
  disabled: !isPostHogConfigured,
  // App opened/installed/updated: the basis for retention and active users.
  captureAppLifecycleEvents: true,
  // Every event passes the allowlist first, so no content can leave the device.
  before_send: sanitizeAnalyticsEvent,
  flushAt: 20,
  flushInterval: 10000,
  maxBatchSize: 100,
  maxQueueSize: 1000,
});
