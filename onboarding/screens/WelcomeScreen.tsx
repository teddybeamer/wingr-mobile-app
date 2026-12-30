import { type ReactNode, useEffect, useRef, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { saveAgeRange } from "../../lib/age-group";
import { posthog } from "../../lib/posthog";
import { colors } from "../../theme";
import type { OnboardingScreenProps } from "../types/onboarding";
import { flowFor, wrapUpMessages } from "../welcome/flows";
import { GamePage } from "../welcome/GamePage";
import { haptics } from "../welcome/haptics";
import { MessagesPage } from "../welcome/MessagesPage";
import { MovePage } from "../welcome/MovePage";
import { QuestionPage } from "../welcome/QuestionPage";
import {
  AGE_QUESTION,
  CHANGE_QUESTION,
  LOSE_QUESTION,
} from "../welcome/questions";
import { SituationPage } from "../welcome/SituationPage";
import { UpgradePage } from "../welcome/UpgradePage";

// The welcome: full-height pages stacked vertically. The user moves down
// through them: "Let’s cook" scrolls to WiNGR's messages, "Sounds Good" to
// three questions (age, where he loses them, what would change; Figma
// WelcomeScreen3-5). Where he loses them picks the flow (see flows.ts): WiNGR recalls the situation (a), "What’s your move?" on Emma's chat
// or story (b), how it goes and WiNGR's rescue (c), and WiNGR's personal wrap-up
// (d), which then hands over to the next onboarding step
// (testimonials). Each page plays its animation once it has landed.

const PAGE = {
  upgrade: 0,
  situation: 1,
  age: 2,
  struggle: 3,
  change: 4,
  recall: 5,
  move: 6,
  result: 7,
  wrapUp: 8,
} as const;
// What onboarding_page_viewed calls each page, in PAGE order.
const PAGE_IDS = [
  "upgrade",
  "situation",
  "age",
  "struggle",
  "change",
  "recall",
  "move",
  "result",
  "wrap-up",
];
const PAGE_COUNT = PAGE_IDS.length;
// How long the scroll to each page takes.
const SCROLL_MS = [0, 650, 520, 420, 420, 520, 520, 520, 520];
// Time to read WiNGR's last message before the page moves on.
const RECALL_LINGER_MS = 900;
const WRAP_UP_LINGER_MS = 1500;
const SCROLL_EASING = Easing.bezier(0.65, 0, 0.35, 1);

// Dev-only flow shortcuts from the UI menu (see dev/dev-onboarding.ts); not
// part of production bundles.
const devOnboarding: typeof import("../../dev/dev-onboarding") | null = __DEV__
  ? require("../../dev/dev-onboarding")
  : null;

export function WelcomeScreen({ onNext }: OnboardingScreenProps) {
  const instant = useReducedMotion();
  // Dev only: the UI menu's flow shortcuts start at "remember the situation".
  const [shortcut] = useState(
    () => devOnboarding?.peekWelcomeShortcut() ?? null,
  );
  useEffect(() => devOnboarding?.clearWelcomeShortcut(), []);
  const startPage = shortcut ? PAGE.recall : 0;
  const [height, setHeight] = useState(0);
  const [page, setPage] = useState<number>(startPage);
  // The page that has finished scrolling into view; it plays its animation.
  const [landed, setLanded] = useState<number>(startPage);
  // The answers. They shape the flow and are sent to PostHog once, as answer
  // ids, when the last question is answered (onboarding_answers_submitted).
  const [ageRange, setAgeRange] = useState<string | null>(null);
  const [struggle, setStruggle] = useState<string | null>(
    shortcut?.struggle ?? null,
  );
  const [change, setChange] = useState<string | null>(shortcut?.change ?? null);
  const [moveIndex, setMoveIndex] = useState(0);
  const flow = flowFor(struggle);
  const offset = useSharedValue(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  // How far users get: the whole welcome is one onboarding step.
  useEffect(() => {
    posthog.capture("onboarding_page_viewed", { page_id: PAGE_IDS[page] });
  }, [page]);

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

  const handleSend = (index: number) => {
    setMoveIndex(index);
    posthog.capture("onboarding_game_move", {
      move_id: flow.moves[index].id,
      onboarding_flow: flow.kind,
      outcome: flow.moves[index].outcome,
    });
    scrollTo(PAGE.result);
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
              onContinue={(choice) => {
                setAgeRange(choice);
                // Without it the user simply counts as under 18.
                saveAgeRange(choice).catch(() => {});
                scrollTo(PAGE.struggle);
              }}
              question={AGE_QUESTION}
            />,
          )}
          {renderPage(
            PAGE.struggle,
            <QuestionPage
              active={landed === PAGE.struggle}
              instant={instant}
              onContinue={(choice) => {
                setStruggle(choice);
                scrollTo(PAGE.change);
              }}
              question={LOSE_QUESTION}
            />,
          )}
          {renderPage(
            PAGE.change,
            <QuestionPage
              active={landed === PAGE.change}
              instant={instant}
              onContinue={(choice) => {
                setChange(choice);
                posthog.capture("onboarding_answers_submitted", {
                  age_range: ageRange,
                  hoped_change: choice,
                  onboarding_flow: flow.kind,
                  struggle,
                });
                scrollTo(PAGE.recall);
              }}
              question={CHANGE_QUESTION}
            />,
          )}
          {renderPage(
            PAGE.recall,
            <MessagesPage
              active={landed === PAGE.recall}
              instant={instant}
              key={`recall-${flow.kind}`}
              lingerMs={RECALL_LINGER_MS}
              messages={flow.recall}
              onDone={() => scrollTo(PAGE.move)}
            />,
          )}
          {renderPage(
            PAGE.move,
            <MovePage
              active={landed === PAGE.move}
              flow={flow}
              instant={instant}
              key={`move-${flow.kind}`}
              onSend={handleSend}
            />,
          )}
          {renderPage(
            PAGE.result,
            <GamePage
              active={landed === PAGE.result}
              flow={flow}
              instant={instant}
              key={`result-${flow.kind}-${moveIndex}`}
              moveIndex={moveIndex}
              onContinue={() => scrollTo(PAGE.wrapUp)}
            />,
          )}
          {renderPage(
            PAGE.wrapUp,
            <MessagesPage
              active={landed === PAGE.wrapUp}
              instant={instant}
              key={`wrap-up-${struggle}-${change}`}
              lingerMs={WRAP_UP_LINGER_MS}
              messages={wrapUpMessages(struggle, change)}
              onDone={onNext}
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
