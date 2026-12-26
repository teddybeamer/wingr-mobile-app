import { useEffect, useRef, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { posthog } from "../../lib/posthog";
import { colors } from "../../theme";
import type { OnboardingScreenProps } from "../types/onboarding";
import { CookingPage } from "../welcome/CookingPage";
import { haptics } from "../welcome/haptics";
import { MovePage, VIBES } from "../welcome/MovePage";
import { SituationPage } from "../welcome/SituationPage";
import { UpgradePage } from "../welcome/UpgradePage";

// The welcome: four full-height pages stacked vertically (Figma
// WelcomeScreen1-4). The user moves down through them: "Let’s cook" scrolls to
// WiNGR's messages, which scroll on by themselves to "What’s your move?", and
// "Send message" scrolls to the result. Each page plays its animation once it
// has landed. Continue on the last page goes to the next onboarding step.

const PAGE_COUNT = 4;
const SCROLL_MS = [0, 650, 420, 520];
const SCROLL_EASING = Easing.bezier(0.65, 0, 0.35, 1);

export function WelcomeScreen({ onNext }: OnboardingScreenProps) {
  const instant = useReducedMotion();
  const [height, setHeight] = useState(0);
  const [page, setPage] = useState(0);
  // The page that has finished scrolling into view; it plays its animation.
  const [landed, setLanded] = useState(0);
  const [message, setMessage] = useState<string>(VIBES[0].text);
  const offset = useSharedValue(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const handleLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const next = nativeEvent.layout.height;
    if (Math.abs(next - height) < 0.5) return;
    setHeight(next);
    offset.value = -page * next;
  };

  const scrollTo = (next: number) => {
    setPage(next);
    if (instant) {
      offset.value = -next * height;
      setLanded(next);
      return;
    }
    haptics.soft();
    offset.value = withTiming(-next * height, {
      duration: SCROLL_MS[next],
      easing: SCROLL_EASING,
    });
    timers.current.push(
      setTimeout(() => {
        setLanded(next);
        haptics.light();
      }, SCROLL_MS[next]),
    );
  };

  const pagesStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
  }));

  const handleCook = () => {
    haptics.medium();
    posthog.capture("onboarding_started");
    scrollTo(1);
  };

  const handleSend = (text: string) => {
    setMessage(text);
    scrollTo(3);
  };

  return (
    <View onLayout={handleLayout} style={styles.viewport}>
      {height > 0 ? (
        <Animated.View style={[{ height: height * PAGE_COUNT }, pagesStyle]}>
          <View
            importantForAccessibility={
              page === 0 ? "auto" : "no-hide-descendants"
            }
            accessibilityElementsHidden={page !== 0}
            style={{ height }}
          >
            <UpgradePage
              active={landed === 0}
              instant={instant}
              onCook={handleCook}
            />
          </View>
          <View
            importantForAccessibility={
              page === 1 ? "auto" : "no-hide-descendants"
            }
            accessibilityElementsHidden={page !== 1}
            style={{ height }}
          >
            <SituationPage
              active={landed === 1}
              instant={instant}
              onDone={() => scrollTo(2)}
            />
          </View>
          <View
            importantForAccessibility={
              page === 2 ? "auto" : "no-hide-descendants"
            }
            accessibilityElementsHidden={page !== 2}
            style={{ height }}
          >
            <MovePage
              active={landed === 2}
              instant={instant}
              onSend={handleSend}
            />
          </View>
          <View
            importantForAccessibility={
              page === 3 ? "auto" : "no-hide-descendants"
            }
            accessibilityElementsHidden={page !== 3}
            style={{ height }}
          >
            <CookingPage
              active={landed === 3}
              instant={instant}
              message={message}
              onContinue={onNext}
            />
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    backgroundColor: colors.background,
    flex: 1,
    overflow: "hidden",
  },
});
