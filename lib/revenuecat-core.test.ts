import assert from "node:assert/strict";
import test from "node:test";
import {
  createRevenueCatIdentityCoordinator,
  isRevenueCatPurchaseCancelled,
  missingPricesReason,
  monthlySavingsPercent,
  purchasePlanAndComplete,
  restoreAndComplete,
  selectRevenueCatApiKey,
} from "./revenuecat-core";

const weeklyPackage = {
  identifier: "$rc_weekly",
  product: { priceString: "$4.99" },
};
const monthlyPackage = {
  identifier: "$rc_monthly",
  product: { priceString: "$9.99" },
};
const offering = { monthly: monthlyPackage, weekly: weeklyPackage };
const customerInfo = (pro: boolean) => ({
  entitlements: { active: pro ? { pro: { isActive: true } } : {} },
});

test("explicit staging iOS development uses the app-specific RevenueCat key", () => {
  assert.equal(
    selectRevenueCatApiKey({
      appStoreApiKey: "staging-app-key",
      isDevelopment: true,
      isExplicitStagingIosBuild: true,
      testStoreApiKey: "test_store",
    }),
    "staging-app-key",
  );
});

test("ordinary development continues to use the RevenueCat Test Store", () => {
  assert.equal(
    selectRevenueCatApiKey({
      appStoreApiKey: "release-app-key",
      isDevelopment: true,
      isExplicitStagingIosBuild: false,
      testStoreApiKey: "test_store",
    }),
    "test_store",
  );
});

test("release builds continue to use their app-specific RevenueCat key", () => {
  assert.equal(
    selectRevenueCatApiKey({
      appStoreApiKey: "release-app-key",
      isDevelopment: false,
      isExplicitStagingIosBuild: false,
      testStoreApiKey: "test_store",
    }),
    "release-app-key",
  );
});

test("RevenueCat replaces a deleted account identity without reconfiguring the SDK", async () => {
  const identity = createRevenueCatIdentityCoordinator();
  const calls: string[] = [];
  const dependencies = {
    apiKey: "public-key",
    configure: ({ appUserID }: { apiKey: string; appUserID: string }) => {
      calls.push(`configure:${appUserID}`);
    },
    logIn: async (appUserID: string) => {
      calls.push(`login:${appUserID}`);
    },
  };
  await identity.identify({ ...dependencies, appUserID: "old-user" });
  await identity.clear(async () => {
    calls.push("logout");
  });
  await identity.identify({ ...dependencies, appUserID: "new-user" });
  assert.equal(identity.currentUserId(), "new-user");
  assert.deepEqual(calls, [
    "configure:old-user",
    "logout",
    "login:new-user",
  ]);
});

for (const [plan, expectedPackage] of [
  ["weekly", weeklyPackage],
  ["monthly", monthlyPackage],
] as const) {
  test(`${plan} purchase uses the offering's ${plan} package`, async () => {
    let purchasedPackage;
    let completed = 0;

    const unlocked = await purchasePlanAndComplete({
      offering,
      onComplete: () => {
        completed++;
      },
      plan,
      async purchasePackage(selectedPackage) {
        purchasedPackage = selectedPackage;
        return { customerInfo: customerInfo(true) };
      },
    });

    assert.equal(purchasedPackage, expectedPackage);
    assert.equal(unlocked, true);
    assert.equal(completed, 1);
  });
}

test("successful purchase with pro completes onboarding", async () => {
  let completed = 0;

  const unlocked = await purchasePlanAndComplete({
    offering,
    onComplete: () => {
      completed++;
    },
    plan: "monthly",
    purchasePackage: async () => ({ customerInfo: customerInfo(true) }),
  });

  assert.equal(unlocked, true);
  assert.equal(completed, 1);
});

test("successful purchase without pro does not complete onboarding", async () => {
  let completed = 0;

  const unlocked = await purchasePlanAndComplete({
    offering,
    onComplete: () => {
      completed++;
    },
    plan: "monthly",
    purchasePackage: async () => ({ customerInfo: customerInfo(false) }),
  });

  assert.equal(unlocked, false);
  assert.equal(completed, 0);
});

for (const [name, failure] of [
  ["cancelled", { code: "1", userCancelled: true }],
  ["failed", new Error("store unavailable")],
] as const) {
  test(`${name} purchase rejects and does not complete onboarding`, async () => {
    let completed = 0;

    await assert.rejects(
      purchasePlanAndComplete({
        offering,
        onComplete: () => {
          completed++;
        },
        plan: "weekly",
        purchasePackage: async () => {
          throw failure;
        },
      }),
      (error) => error === failure,
    );

    assert.equal(completed, 0);
    assert.equal(isRevenueCatPurchaseCancelled(failure), name === "cancelled");
  });
}

for (const pro of [true, false]) {
  test(`restore ${pro ? "with" : "without"} pro ${
    pro ? "completes" : "does not complete"
  } onboarding`, async () => {
    let completed = 0;

    const unlocked = await restoreAndComplete({
      onComplete: () => {
        completed++;
      },
      restorePurchases: async () => customerInfo(pro),
    });

    assert.equal(unlocked, pro);
    assert.equal(completed, pro ? 1 : 0);
  });
}

test("the monthly saving comes from the real prices and never overstates", () => {
  // 4.99/week is 21.62 a month; 9.99 a month saves 53.8 %, shown as 53 %.
  assert.equal(monthlySavingsPercent(4.99, 9.99), 53);
  // Exactly half of the weekly cost per month (12 a month) is 50 %, not 49 %.
  assert.equal(monthlySavingsPercent(6, 13), 50);
  // Another storefront, same rule: 49 kr/week, 99 kr/month.
  assert.equal(monthlySavingsPercent(49, 99), 53);
});

test("no saving badge without a real saving or without both prices", () => {
  assert.equal(monthlySavingsPercent(4.99, 21.62), null);
  assert.equal(monthlySavingsPercent(4.99, 30), null);
  assert.equal(monthlySavingsPercent(undefined, 9.99), null);
  assert.equal(monthlySavingsPercent(4.99, null), null);
  assert.equal(monthlySavingsPercent(0, 9.99), null);
});

test("the paywall knows which prices are missing", () => {
  assert.equal(missingPricesReason(offering), null);
  assert.equal(missingPricesReason(null), "no_plans");
  assert.equal(missingPricesReason({ monthly: null, weekly: null }), "no_plans");
  assert.equal(
    missingPricesReason({ monthly: monthlyPackage, weekly: null }),
    "weekly_missing",
  );
  assert.equal(
    missingPricesReason({ monthly: null, weekly: weeklyPackage }),
    "monthly_missing",
  );
});
