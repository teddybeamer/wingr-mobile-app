import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { posthog } from "../../lib/posthog";
import {
  getRevenueCatPackage,
  isRevenueCatPurchaseCancelled,
  purchasePlanAndComplete,
  type RevenueCatPlan,
} from "../../lib/revenuecat-core";
import {
  getRevenueCatOfferings,
  purchaseRevenueCatPackage,
} from "../../lib/revenuecat";
import { MoreButton } from "../../components/MoreButton";
import type { PurchasesOffering } from "react-native-purchases";
import { OnboardingScreenScaffold } from "./OnboardingScreenScaffold";
import type { OnboardingScreenProps } from "../types/onboarding";

export function PaywallScreen(props: OnboardingScreenProps) {
  const [selectedPlan, setSelectedPlan] = useState<RevenueCatPlan>("monthly");
  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  const [offeringsLoading, setOfferingsLoading] = useState(true);
  const [action, setAction] = useState<"idle" | "purchasing">("idle");
  const actionInFlight = useRef(false);

  useEffect(() => {
    let mounted = true;

    void getRevenueCatOfferings()
      .then((offerings) => {
        if (mounted) {
          setOffering(offerings.current);
        }
      })
      .catch(() => {
        if (mounted) {
          setOffering(null);
        }
      })
      .finally(() => {
        if (mounted) {
          setOfferingsLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  const weeklyPackage = offering?.weekly ?? null;
  const monthlyPackage = offering?.monthly ?? null;
  const selectedPackage = offering
    ? getRevenueCatPackage(offering, selectedPlan)
    : null;
  const busy = action !== "idle";

  const handlePurchase = async () => {
    if (!offering || !selectedPackage || actionInFlight.current) {
      return;
    }

    actionInFlight.current = true;
    setAction("purchasing");
    posthog.capture("paywall_purchase_started", { plan: selectedPlan });

    try {
      const unlocked = await purchasePlanAndComplete({
        offering,
        onComplete: props.onComplete,
        plan: selectedPlan,
        purchasePackage: purchaseRevenueCatPackage,
      });

      if (!unlocked) {
        posthog.capture("paywall_purchase_missing_entitlement", {
          plan: selectedPlan,
        });
        Alert.alert(
          "Subscription not active",
          "Your purchase did not activate WiNGR Pro. Please try Restore Purchases or contact support.",
        );
      }
    } catch (failure) {
      if (isRevenueCatPurchaseCancelled(failure)) {
        posthog.capture("paywall_purchase_cancelled", { plan: selectedPlan });
      } else {
        posthog.capture("paywall_purchase_failed", { plan: selectedPlan });
        Alert.alert(
          "Purchase failed",
          "WiNGR could not complete your purchase. Please try again.",
        );
      }
    } finally {
      actionInFlight.current = false;
      setAction("idle");
    }
  };

  return (
    <OnboardingScreenScaffold
      {...props}
      bodyStyle={styles.bodyCopy}
      copyStyle={styles.copy}
      ctaDisabled={offeringsLoading || !selectedPackage || busy}
      ctaLoading={action === "purchasing"}
      aboveCtaContent={
        <View style={styles.commitmentContent}>
          <View style={styles.footerRow}>
            <Text style={styles.footerText}>No commitment</Text>
            <View style={styles.footerDot} />
            <Text style={styles.footerText}>Cancel anytime</Text>
          </View>
          <Text style={styles.fairUseText}>
            Fair use applies: up to 200 AI generations per 24 hours across all
            features.
          </Text>
        </View>
      }
      headerRight={
        props.onMore ? (
          <MoreButton
            expanded={Boolean(props.moreVisible)}
            onPress={props.onMore}
            style={styles.moreButton}
          />
        ) : undefined
      }
      onPrimaryAction={handlePurchase}
      titleStyle={styles.title}
    >
      <View style={styles.plans}>
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ selected: selectedPlan === "weekly" }}
          disabled={!weeklyPackage || busy}
          onPress={() => {
            setSelectedPlan("weekly");
            posthog.capture("paywall_plan_selected", { plan: "weekly" });
          }}
          style={[
            styles.planCard,
            selectedPlan === "weekly" && styles.selectedPlan,
          ]}
        >
          <View style={styles.planCopy}>
            <Text style={styles.planName}>Weekly Plan</Text>
            <Text style={styles.planAllowance}>
              Unlimited replies, openers + vibe checks
            </Text>
          </View>
          <View style={styles.priceCopy}>
            <Text style={styles.price}>
              {weeklyPackage
                ? `${weeklyPackage.product.priceString}/week`
                : offeringsLoading
                  ? "Loading…"
                  : "Unavailable"}
            </Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ selected: selectedPlan === "monthly" }}
          disabled={!monthlyPackage || busy}
          onPress={() => {
            setSelectedPlan("monthly");
            posthog.capture("paywall_plan_selected", { plan: "monthly" });
          }}
          style={[
            styles.planCard,
            selectedPlan === "monthly" && styles.selectedPlan,
          ]}
        >
          <View style={styles.planCopy}>
            <Text style={styles.planName}>Monthly Plan</Text>
            <Text style={styles.planAllowance}>
              Unlimited replies, openers + vibe checks
            </Text>
          </View>
          <View style={styles.priceCopy}>
            <Text style={styles.price}>
              {monthlyPackage
                ? `${monthlyPackage.product.priceString}/month`
                : offeringsLoading
                  ? "Loading…"
                  : "Unavailable"}
            </Text>
            <Text style={styles.saveBadge}>Save 54%</Text>
          </View>
        </Pressable>
      </View>

    </OnboardingScreenScaffold>
  );
}

const styles = StyleSheet.create({
  bodyCopy: {
    color: "#FFFFFF",
    fontSize: 14,
    lineHeight: 17,
  },
  copy: {
    gap: 8,
  },
  commitmentContent: {
    alignItems: "center",
    gap: 8,
  },
  fairUseText: {
    color: "#A3A3A3",
    fontFamily: "ClashGroteskRegular",
    fontSize: 12,
    lineHeight: 15,
    textAlign: "center",
  },
  footerDot: {
    backgroundColor: "#D4D4D4",
    borderRadius: 2,
    height: 4,
    width: 4,
  },
  footerRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
  },
  footerText: {
    color: "#D4D4D4",
    fontFamily: "ClashGrotesk",
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 17,
  },
  planCard: {
    alignItems: "center",
    backgroundColor: "#262626",
    borderColor: "transparent",
    borderWidth: 1,
    borderRadius: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 30,
    paddingVertical: 16,
  },
  planAllowance: {
    color: "#D4D4D4",
    fontFamily: "ClashGrotesk",
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 17,
  },
  planCopy: {
    flex: 1,
    gap: 4,
    paddingRight: 8,
  },
  planName: {
    color: "#FFFFFF",
    fontFamily: "ClashDisplay",
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 20,
  },
  plans: {
    gap: 10,
  },
  moreButton: {
    right: -10,
    top: 0,
  },
  price: {
    color: "#FFFFFF",
    fontFamily: "ClashGrotesk",
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 20,
    textAlign: "right",
  },
  priceCopy: {
    alignItems: "flex-end",
    gap: 4,
  },
  saveBadge: {
    alignSelf: "flex-end",
    backgroundColor: "#1970FD",
    borderRadius: 8,
    color: "#FFFFFF",
    fontFamily: "ClashGroteskRegular",
    fontSize: 12,
    lineHeight: 14,
    overflow: "hidden",
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  selectedPlan: {
    borderColor: "#1970FD",
  },
  title: {
    fontSize: 24,
    lineHeight: 29,
  },
});
