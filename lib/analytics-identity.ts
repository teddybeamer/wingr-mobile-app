import Purchases from "react-native-purchases";
import { createAnalyticsIdentity } from "./analytics-identity-core";
import { getDefaultStorage } from "./onboarding-progress";
import { posthog } from "./posthog";

const MARKER_KEY = "wingr.analytics.revenuecat-link.v1";

export const analyticsIdentity = createAnalyticsIdentity({
  analytics: {
    get isDisabled() {
      return posthog.isDisabled;
    },
    get optedOut() {
      return posthog.optedOut;
    },
    ready: () => posthog.ready(),
    getDistinctId: () => posthog.getDistinctId(),
  },
  revenueCat: {
    setAttributes: (attributes) => Purchases.setAttributes(attributes),
    syncAttributes: () => Purchases.syncAttributesAndOfferingsIfNeeded(),
  },
  marker: {
    get: async () => (await getDefaultStorage()).getItem(MARKER_KEY),
    set: async (value) => (await getDefaultStorage()).setItem(MARKER_KEY, value),
  },
});
