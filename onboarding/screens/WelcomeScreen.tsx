import { type ReactNode, useEffect, useRef, useState } from "react";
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
import {
  AGE_QUESTION,
  CHANGE_QUESTION,
  QuestionPage,
  STRUGGLE_QUESTION,
} from "../welcome/QuestionPage";
import { SituationPage } from "../welcome/SituationPage";
import { UpgradePage } from "../welcome/UpgradePage";

// The welcome: full-height pages stacked vertically. The user moves down
// through them: "Let’s cook" scrolls to WiNGR's messages, "Sounds Good" to
// three questions (age, struggle, what would change; Figma WelcomeScreen3-5),
// each with its own Continue, then "What’s your move?", whose "Send message"
// scrolls to the result. Each page plays its animation once it has landed.
// Continue on the last page goes to the next onboarding step.

const PAGE = {
  upgrade: 0,
  situation: 1,
  age: 2,
  struggle: 3,
  change: 4,
  move: 5,
  cooking: 6,
} as const;
const PAGE_COUNT = 7;
// How long the scroll to each page takes.
const SCROLL_MS = [0, 650, 520, 420, 420, 520, 520];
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
    scrollTo(PAGE.situation);
  };

  const handleSend = (text: string) => {
    setMessage(text);
    scrollTo(PAGE.cooking);
  };

  // One full-height page; only the one in view is read out by screen readers.
  const renderPage = (index: number, content: ReactNode) => (
    <View
      accessibilityElementsHidden={page !== index}
      importantForAccessibility={
        page === index ? "auto" : "no-hide-descendants"
      }
      key={index}
      style={{ height }}
    >
      {content}
    </View>
  );

  return (
    <View onLayout={handleLayout} style={styles.viewport}>
      {height > 0 ? (
        <Animated.View style={[{ height: height * PAGE_COUNT }, pagesStyle]}>
          {renderPage(
            PAGE.upgrade,
            <UpgradePage
              active={landed === PAGE.upgrade}
              instant={instant}
              onCook={handleCook}
            />,
          )}
          {renderPage(
            PAGE.situation,
            <SituationPage
              active={landed === PAGE.situation}
              instant={instant}
              onNext={() => scrollTo(PAGE.age)}
            />,
          )}
          {renderPage(
            PAGE.age,
            <QuestionPage
              active={landed === PAGE.age}
              instant={instant}
              onContinue={() => scrollTo(PAGE.struggle)}
              question={AGE_QUESTION}
            />,
          )}
          {renderPage(
            PAGE.struggle,
            <QuestionPage
              active={landed === PAGE.struggle}
              instant={instant}
              onContinue={() => scrollTo(PAGE.change)}
              question={STRUGGLE_QUESTION}
            />,
          )}
          {renderPage(
            PAGE.change,
            <QuestionPage
              active={landed === PAGE.change}
              instant={instant}
              onContinue={() => scrollTo(PAGE.move)}
              question={CHANGE_QUESTION}
            />,
          )}
          {renderPage(
            PAGE.move,
            <MovePage
              active={landed === PAGE.move}
              instant={instant}
              onSend={handleSend}
            />,
          )}
          {renderPage(
            PAGE.cooking,
            <CookingPage
              active={landed === PAGE.cooking}
              instant={instant}
              message={message}
              onContinue={onNext}
            />,
          )}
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
