import { PostHogPersistedProperty } from "posthog-react-native";
import { analyticsIdentity } from "./analytics-identity";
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
  // Not awaited: the switch must not wait for the network.
  onChange: () => void analyticsIdentity.update(),
});
