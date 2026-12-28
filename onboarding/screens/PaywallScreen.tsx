import { ArrowRight } from "@solar-icons/react-native/Linear";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import type { PurchasesOffering } from "react-native-purchases";

import { ActionButton } from "../../components/ActionButton";
import { posthog } from "../../lib/posthog";
import {
  getRevenueCatPackage,
  isRevenueCatPurchaseCancelled,
  monthlySavingsPercent,
  purchasePlanAndComplete,
  type RevenueCatPlan,
} from "../../lib/revenuecat-core";
import {
  getRevenueCatOfferings,
  purchaseRevenueCatPackage,
} from "../../lib/revenuecat";
import { MoreButton } from "../../components/MoreButton";
import { colors, fontFamilies, iconSizes, spacing } from "../../theme";
import {
  type CardGlow,
  GlassCard,
  ROUND_GLOW,
  SMALL_GLOW,
} from "../welcome/GlassCard";
import { haptics } from "../welcome/haptics";
import { useRise, WelcomeTitle } from "../welcome/parts";
import type { OnboardingScreenProps } from "../types/onboarding";

// Paywall (Figma "onboarding dec 28", f and b7): "Go after what you actually
// want" over the sunset photo, the two plans and "Unlock WiNGR Unlimited".
// Prices are the live store prices; restore and the terms sit behind the More
// button.

const DATE_PHOTO = require("../../assets/images/redesign/welcome/date-sunset.jpg");
const PHOTO_CARD_WIDTH = 312;
const PHOTO_HEIGHT = 291;
// Small iPhones (SE, mini) get a shorter photo so the plans and the button fit.
const SMALL_SCREEN_HEIGHT = 700;
const SMALL_PHOTO_HEIGHT = 150;
const PHOTO_GLOWS: CardGlow[] = [
  { ...SMALL_GLOW, at: { left: 239.38, top: 176.22 } },
  { ...SMALL_GLOW, at: { left: 229.38, top: -8.78 } },
  { ...ROUND_GLOW, at: { bottom: -8.64, right: -14.33 } },
];

// The fair use limit (300 AI generations per 24 hours, enforced by
// reserve_ai_generation) is spelled out in section 5 of the terms; the paywall
// says that it applies, next to the purchase.
const TERMS_URL = "https://trywingr.com/terms";

const PLANS_AFTER_MS = 260;
const CTA_AFTER_MS = 300;

export function PaywallScreen(props: OnboardingScreenProps) {
  const instant = useReducedMotion();
  const { height } = useWindowDimensions();
  const smallScreen = height < SMALL_SCREEN_HEIGHT;
  const [step, setStep] = useState(instant ? 3 : 0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );
  // Once the title has typed in: the photo, the plans, then the button.
  const showRest = () => {
    if (instant) return;
    setStep(1);
    haptics.light();
    timers.current.push(
      setTimeout(() => setStep(2), PLANS_AFTER_MS),
      setTimeout(() => setStep(3), PLANS_AFTER_MS + CTA_AFTER_MS),
    );
  };
  const photoStyle = useRise(step >= 1, instant);
  const plansStyle = useRise(step >= 2, instant);
  const ctaStyle = useRise(step >= 3, instant);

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
  const savingsPercent = monthlySavingsPercent(
    weeklyPackage?.product.price,
    monthlyPackage?.product.price,
  );

  const handlePurchase = async () => {
    if (!offering || !selectedPackage || actionInFlight.current) {
      return;
    }

    actionInFlight.current = true;
    haptics.medium();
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
          "Your purchase did not activate WiNGR Unlimited. Please try Restore Purchases or contact support.",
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

  const selectPlan = (plan: RevenueCatPlan) => {
    haptics.tick();
    setSelectedPlan(plan);
    posthog.capture("paywall_plan_selected", { plan });
  };
  const ctaDisabled = offeringsLoading || !selectedPackage || busy;

  return (
    <View style={styles.page}>
      {props.onMore ? (
        <View style={styles.header}>
          <MoreButton
            expanded={Boolean(props.moreVisible)}
            onPress={props.onMore}
            style={styles.moreButton}
          />
        </View>
      ) : null}
      <WelcomeTitle
        fontSize={28}
        instant={instant}
        lines={[
          { text: "Go after what you" },
          { gradient: true, text: "actually want" },
        ]}
        onDone={showRest}
        play
      />

      <View style={[styles.middle, { gap: smallScreen ? 24 : 40 }]}>
        <Animated.View style={[styles.photoRise, photoStyle]}>
          <GlassCard glows={PHOTO_GLOWS} maxWidth={PHOTO_CARD_WIDTH}>
            <View
              style={[
                styles.photoFrame,
                { height: smallScreen ? SMALL_PHOTO_HEIGHT : PHOTO_HEIGHT },
              ]}
            >
              <Image
                accessibilityIgnoresInvertColors
                resizeMode="cover"
                source={DATE_PHOTO}
                style={styles.photo}
              />
            </View>
          </GlassCard>
        </Animated.View>

        <Animated.View
          accessibilityRole="radiogroup"
          style={[styles.plans, plansStyle]}
        >
          <PlanCard
            disabled={!weeklyPackage || busy}
            name="Weekly Plan"
            onPress={() => selectPlan("weekly")}
            price={
              weeklyPackage
                ? `${weeklyPackage.product.priceString}/week`
                : offeringsLoading
                  ? "Loading…"
                  : "Unavailable"
            }
            selected={selectedPlan === "weekly"}
          />
          <PlanCard
            badge={
              savingsPercent !== null ? `Save ${savingsPercent}%` : undefined
            }
            disabled={!monthlyPackage || busy}
            name="Monthly Plan"
            onPress={() => selectPlan("monthly")}
            price={
              monthlyPackage
                ? `${monthlyPackage.product.priceString}/month`
                : offeringsLoading
                  ? "Loading…"
                  : "Unavailable"
            }
            selected={selectedPlan === "monthly"}
          />
        </Animated.View>
      </View>

      <Animated.View
        pointerEvents={step >= 3 ? "auto" : "none"}
        style={[styles.footer, ctaStyle]}
      >
        <ActionButton
          disabled={ctaDisabled}
          label="Unlock WiNGR Unlimited"
          onPress={() => void handlePurchase()}
          size="large"
          trailing={
            action === "purchasing" ? (
              <ActivityIndicator color={colors.neutral100} />
            ) : (
              <ArrowRight color={colors.neutral100} size={iconSizes.lg} />
            )
          }
          variant="primary"
        />
        <Text maxFontSizeMultiplier={1.2} style={styles.fairUse}>
          Fair use applies.{" "}
          <Text
            accessibilityRole="link"
            onPress={() => void Linking.openURL(TERMS_URL)}
            style={styles.fairUseLink}
          >
            See terms.
          </Text>
        </Text>
      </Animated.View>
    </View>
  );
}

function PlanCard({
  badge,
  disabled,
  name,
  onPress,
  price,
  selected,
}: {
  badge?: string;
  disabled: boolean;
  name: string;
  onPress: () => void;
  price: string;
  selected: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={[name, price, badge].filter(Boolean).join(", ")}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.plan,
        selected && styles.planSelected,
        // No scale when pressed: iOS draws scaled text soft.
        pressed && styles.planPressed,
      ]}
    >
      <Text maxFontSizeMultiplier={1.2} style={styles.planName}>
        {name}
      </Text>
      <View style={styles.priceColumn}>
        <Text maxFontSizeMultiplier={1.2} style={styles.price}>
          {price}
        </Text>
        {badge ? (
          <View style={styles.badge}>
            <Text maxFontSizeMultiplier={1.2} style={styles.badgeText}>
              {badge}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    backgroundColor: colors.primaryBlue,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    color: colors.white,
    fontFamily: "ClashGroteskRegular",
    fontSize: 12,
  },
  fairUse: {
    color: colors.neutral400,
    fontFamily: "ClashGroteskRegular",
    fontSize: 12,
    textAlign: "center",
  },
  fairUseLink: { textDecorationLine: "underline" },
  footer: { gap: spacing.sm },
  header: { alignItems: "flex-end", height: 44 },
  middle: { flex: 1, justifyContent: "center" },
  moreButton: { right: -10, top: 0 },
  page: {
    flex: 1,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
  },
  photo: { height: "100%", width: "100%" },
  photoFrame: {
    borderRadius: 16.85,
    overflow: "hidden",
    width: "100%",
  },
  photoRise: { width: "100%" },
  plan: {
    alignItems: "center",
    backgroundColor: colors.neutral800,
    borderColor: colors.neutral800,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
    minHeight: 52,
    paddingHorizontal: 30,
    paddingVertical: 16,
  },
  planName: {
    color: colors.white,
    flexShrink: 1,
    fontFamily: fontFamilies.display,
    fontSize: 16,
    fontWeight: "600",
  },
  planPressed: { opacity: 0.85 },
  planSelected: { borderColor: colors.primaryBlue },
  plans: { gap: spacing.lg },
  price: {
    color: colors.white,
    fontFamily: fontFamilies.grotesk,
    fontSize: 16,
    fontWeight: "600",
    textAlign: "right",
  },
  priceColumn: { alignItems: "flex-end", gap: spacing.xxs },
});
