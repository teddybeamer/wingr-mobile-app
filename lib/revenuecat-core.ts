export const REVENUECAT_PRO_ENTITLEMENT_ID = "pro";

export type RevenueCatPlan = "weekly" | "monthly";

export function selectRevenueCatApiKey({
  appStoreApiKey,
  isDevelopment,
  isExplicitStagingIosBuild,
  testStoreApiKey,
}: {
  appStoreApiKey: string | undefined;
  isDevelopment: boolean;
  isExplicitStagingIosBuild: boolean;
  testStoreApiKey: string;
}) {
  if (isExplicitStagingIosBuild || !isDevelopment) return appStoreApiKey;
  return testStoreApiKey;
}

type CustomerInfoLike = {
  entitlements: {
    active: Record<string, unknown>;
  };
};

type OfferingLike<TPackage> = {
  monthly: TPackage | null;
  weekly: TPackage | null;
};

export function createRevenueCatIdentityCoordinator() {
  let configured = false;
  let userId: string | null = null;

  return {
    currentUserId() {
      return userId;
    },
    async identify({
      apiKey,
      appUserID,
      configure,
      logIn,
    }: {
      apiKey: string;
      appUserID: string;
      configure: (configuration: { apiKey: string; appUserID: string }) => void;
      logIn: (appUserID: string) => Promise<unknown>;
    }) {
      if (!configured) {
        configure({ apiKey, appUserID });
        configured = true;
      } else if (userId !== appUserID) {
        await logIn(appUserID);
      }
      userId = appUserID;
    },
    async clear(logOut: () => Promise<unknown>) {
      userId = null;
      if (configured) await logOut();
    },
  };
}

export class RevenueCatPackageUnavailableError extends Error {
  constructor(plan: RevenueCatPlan) {
    super(`The RevenueCat ${plan} package is unavailable.`);
    this.name = "RevenueCatPackageUnavailableError";
  }
}

export function hasProEntitlement(customerInfo: CustomerInfoLike) {
  return (
    customerInfo.entitlements.active[REVENUECAT_PRO_ENTITLEMENT_ID] !==
    undefined
  );
}

// How much cheaper the monthly plan is than paying weekly for the same time
// (52 weeks over 12 months), from the store prices the user actually sees.
// Rounded down so it never overstates; null when there is no real saving, so
// the paywall shows no badge rather than a wrong one.
export function monthlySavingsPercent(
  weeklyPrice: number | null | undefined,
  monthlyPrice: number | null | undefined,
) {
  if (!weeklyPrice || !monthlyPrice || weeklyPrice <= 0 || monthlyPrice <= 0) {
    return null;
  }
  const weeklyCostPerMonth = (weeklyPrice * 52) / 12;
  // The small margin keeps exact values (for example 50 %) from rounding down
  // because of floating point.
  const percent = Math.floor(
    (1 - monthlyPrice / weeklyCostPerMonth) * 100 + 1e-9,
  );
  return percent >= 1 ? percent : null;
}

export function getRevenueCatPackage<TPackage>(
  offering: OfferingLike<TPackage>,
  plan: RevenueCatPlan,
) {
  return offering[plan];
}

// Why the paywall cannot sell every plan, or null when both prices are there.
export function missingPricesReason<TPackage>(
  offering: Partial<Record<RevenueCatPlan, TPackage | null>> | null | undefined,
) {
  if (!offering || (!offering.weekly && !offering.monthly)) return "no_plans";
  if (!offering.weekly) return "weekly_missing";
  if (!offering.monthly) return "monthly_missing";
  return null;
}

export async function purchasePlanAndComplete<TPackage>({
  offering,
  onComplete,
  plan,
  purchasePackage,
}: {
  offering: OfferingLike<TPackage>;
  onComplete: () => void | Promise<void>;
  plan: RevenueCatPlan;
  purchasePackage: (
    selectedPackage: TPackage,
  ) => Promise<{ customerInfo: CustomerInfoLike }>;
}) {
  const selectedPackage = getRevenueCatPackage(offering, plan);

  if (!selectedPackage) {
    throw new RevenueCatPackageUnavailableError(plan);
  }

  const { customerInfo } = await purchasePackage(selectedPackage);
  const unlocked = hasProEntitlement(customerInfo);

  if (unlocked) {
    await onComplete();
  }

  return unlocked;
}

export async function restoreAndComplete({
  onComplete,
  restorePurchases,
}: {
  onComplete: () => void | Promise<void>;
  restorePurchases: () => Promise<CustomerInfoLike>;
}) {
  const customerInfo = await restorePurchases();
  const unlocked = hasProEntitlement(customerInfo);

  if (unlocked) {
    await onComplete();
  }

  return unlocked;
}

export function isRevenueCatPurchaseCancelled(failure: unknown) {
  if (typeof failure !== "object" || failure === null) {
    return false;
  }

  const purchasesError = failure as {
    code?: unknown;
    userCancelled?: unknown;
  };

  return purchasesError.userCancelled === true || purchasesError.code === "1";
}
