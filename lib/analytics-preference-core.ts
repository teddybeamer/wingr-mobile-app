// The "Share Usage Data" switch in More. It turns PostHog's data collection on
// and off through the SDK's own opt-out, which the SDK keeps in its storage file
// on the device, so the choice survives app restarts.
//
// Kept free of React Native imports so it can be unit tested with a fake client.

export type AnalyticsClient = {
  ready(): Promise<void>;
  readonly optedOut: boolean;
  optIn(): unknown;
  optOut(): unknown;
  // Clears events that are queued on the device but not yet sent.
  clearQueue(): void;
  // Called after every change, so RevenueCat's copy of the ID follows along.
  onChange?(): void;
};

export function createAnalyticsPreference(client: AnalyticsClient) {
  return {
    // The choice as currently stored (the default until the user changes it).
    isEnabledNow(): boolean {
      return !client.optedOut;
    },

    async isEnabled(): Promise<boolean> {
      await client.ready();
      return !client.optedOut;
    },

    async setEnabled(enabled: boolean): Promise<void> {
      await client.ready();
      if (enabled) {
        client.optIn();
        client.onChange?.();
        return;
      }
      // Stop at once: nothing new is captured, and events captured earlier but
      // still waiting on the device are dropped instead of sent later.
      client.optOut();
      client.clearQueue();
      client.onChange?.();
    },
  };
}
