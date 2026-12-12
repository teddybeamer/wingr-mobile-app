import { PostHogPersistedProperty } from "posthog-react-native";
import { createAnalyticsPreference } from "./analytics-preference-core";
import { posthog } from "./posthog";

export const analyticsPreference = createAnalyticsPreference({
  ready: () => posthog.ready(),
  get optedOut() {
    return posthog.optedOut;
  },
  optIn: () => posthog.optIn(),
  optOut: () => posthog.optOut(),
  clearQueue: () =>
    posthog.setPersistedProperty(PostHogPersistedProperty.Queue, null),
});
