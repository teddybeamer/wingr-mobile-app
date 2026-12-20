// Gives RevenueCat the app's PostHog ID (`$posthogUserId`), so the subscription
// events RevenueCat sends from its servers land on the same PostHog profile as
// the app's own events. That includes a cancellation made in Apple's settings
// by someone who never opens the app again.
//
// The PostHog ID itself is never changed: no identify(), no merged profiles and
// no account ID. While "Share Usage Data" is off the attribute is empty, and the
// PostHog transformation (posthog/revenuecat-events.hog) drops the events.
//
// Analytics is optional: nothing here throws, and a purchase waits at most
// `purchaseWaitMs` for it.
//
// Kept free of React Native imports so it can be unit tested with fakes.

export const POSTHOG_USER_ID_ATTRIBUTE = "$posthogUserId";
export const PURCHASE_WAIT_MS = 2_000;

export type AnalyticsIdentityDependencies = {
  analytics: {
    // True when this build sends nothing to PostHog (staging, no token).
    readonly isDisabled: boolean;
    readonly optedOut: boolean;
    ready(): Promise<void>;
    // Empty until ready() has resolved.
    getDistinctId(): string;
  };
  revenueCat: {
    // Stores the value on the device. RevenueCat's SDK ignores an unchanged
    // value, and keeps retrying one that has not reached its servers.
    setAttributes(attributes: Record<string, string>): Promise<void>;
    // Sends stored attributes now instead of at the next background/foreground.
    syncAttributes(): Promise<unknown>;
  };
  // Remembers what was last sent, so a launch without changes sends nothing.
  marker: {
    get(): Promise<string | null>;
    set(value: string): Promise<void>;
  };
  purchaseWaitMs?: number;
};

// The marker may outlive the app (Keychain), so it holds a short checksum and
// never the analytics ID or the account ID.
export function markerFor(userId: string, value: string) {
  let hash = 0x811c9dc5;
  for (const character of `${userId}|${value}`) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0;
  }
  return `${value ? "linked" : "unlinked"}:${hash.toString(16)}`;
}

export function createAnalyticsIdentity({
  analytics,
  revenueCat,
  marker,
  purchaseWaitMs = PURCHASE_WAIT_MS,
}: AnalyticsIdentityDependencies) {
  // The RevenueCat customer the attribute belongs to; null before RevenueCat is
  // configured and after the account is deleted.
  let userId: string | null = null;
  let sent: string | null = null;
  let queue: Promise<void> = Promise.resolve();

  const run = async () => {
    const customer = userId;
    if (!customer || analytics.isDisabled) return;
    await analytics.ready();
    // Read here, not when the update was requested: after quick changes of the
    // switch the last choice is the one that is sent.
    const value = analytics.optedOut ? "" : analytics.getDistinctId();
    if (!value && !analytics.optedOut) return;
    const next = markerFor(customer, value);
    if (sent === next) return;
    const previous = sent ?? (await marker.get().catch(() => null));
    // Deleted or replaced while waiting: never write to another customer.
    if (userId !== customer) return;
    await revenueCat.setAttributes({ [POSTHOG_USER_ID_ATTRIBUTE]: value });
    if (previous !== next) {
      await revenueCat.syncAttributes();
      await marker.set(next).catch(() => {});
    }
    if (userId === customer) sent = next;
  };

  // One update at a time, in order. A failed one is retried by the next call
  // (launch, purchase or switch) and by RevenueCat's own SDK.
  const update = () => {
    queue = queue.then(run).catch(() => {});
    return queue;
  };

  return {
    // RevenueCat is configured for this customer. Does not need to be awaited.
    link(customer: string) {
      if (userId !== customer) sent = null;
      userId = customer;
      return update();
    },

    // The "Share Usage Data" switch changed.
    update,

    // Resolves when the ID has been sent, or after `purchaseWaitMs`. Costs no
    // network when it was sent earlier, and never rejects.
    async beforePurchase() {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, purchaseWaitMs);
      });
      await Promise.race([update(), timeout]);
      clearTimeout(timer);
    },

    // The account is deleted: later events of a subscription that keeps running
    // at Apple must not reach the old profile. Call it right before RevenueCat's
    // logOut, which sends stored attributes before it switches customer.
    async unlink() {
      const customer = userId;
      userId = null;
      sent = null;
      if (!customer || analytics.isDisabled) return;
      await revenueCat
        .setAttributes({ [POSTHOG_USER_ID_ATTRIBUTE]: "" })
        .catch(() => {});
    },
  };
}
