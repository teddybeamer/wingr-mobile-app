import { ArrowRight } from "@solar-icons/react-native/Linear";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { ActionButton } from "../../components/ActionButton";
import { colors, iconSizes, spacing } from "../../theme";
import type { Flow } from "./flows";
import { haptics } from "./haptics";
import {
  MyMessage,
  PhoneCard,
  StoryCard,
  TheirMessage,
  useRise,
  WingrBubble,
} from "./parts";

// The result (Figma c / b3-b4): the reply the user picked flies in, Emma
// answers after "•••", and WiNGR says why it worked. Then Continue.

const SENT_AFTER_MS = 350;
const ANSWER_AFTER_SENT_MS = 550;
const FEEDBACK_AFTER_ANSWER_MS = 250;
const CTA_AFTER_FEEDBACK_MS = 250;
const SLIDE_SPRING = { damping: 14, mass: 0.9, stiffness: 160 };

export function ResultPage({
  active,
  flow,
  instant,
  moveIndex,
  onContinue,
}: {
  active: boolean;
  flow: Flow;
  instant: boolean;
  moveIndex: number;
  onContinue: () => void;
}) {
  const move = flow.moves[moveIndex] ?? flow.moves[0];
  const [cardShown, setCardShown] = useState(instant);
  const [sentShown, setSentShown] = useState(instant);
  const [answerShown, setAnswerShown] = useState(instant);
  const [feedbackPlaying, setFeedbackPlaying] = useState(instant);
  const [ctaReady, setCtaReady] = useState(instant);
  const cta = useSharedValue(instant ? 1 : 0);
  const scrollRef = useRef<ScrollView>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const at = (ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms));
  };
  // On short screens the end of the chat is below the fold.
  const followChat = () =>
    at(60, () => scrollRef.current?.scrollToEnd({ animated: true }));

  useEffect(() => {
    if (!active || instant) return;
    setCardShown(true);
    at(SENT_AFTER_MS, () => {
      setSentShown(true);
      haptics.medium();
    });
    at(SENT_AFTER_MS + ANSWER_AFTER_SENT_MS, () => {
      setAnswerShown(true);
      followChat();
    });
  }, [active]);

  const handleAnswered = () => {
    if (instant) return;
    at(FEEDBACK_AFTER_ANSWER_MS, () => {
      setFeedbackPlaying(true);
      followChat();
    });
  };

  const handleFeedbackTyped = () => {
    if (instant) return;
    haptics.success();
    at(CTA_AFTER_FEEDBACK_MS, () => {
      cta.value = withTiming(1, { duration: 260 });
      setCtaReady(true);
      followChat();
    });
  };

  const handleContinue = () => {
    haptics.medium();
    onContinue();
  };

  const cardStyle = useRise(cardShown, instant);
  const sentStyle = useSlideIn(sentShown, instant);
  const answerStyle = useRise(answerShown, instant);
  const ctaStyle = useAnimatedStyle(() => ({
    opacity: cta.value,
    transform: [{ translateY: (1 - cta.value) * 16 }],
  }));
  const story = flow.kind === "story";

  return (
    <View style={styles.page}>
      <ScrollView
        bounces={false}
        contentContainerStyle={styles.scrollContent}
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={cardStyle}>
          <PhoneCard gap={story ? 12 : 20}>
            {story ? (
              <View>
                <StoryCard caption={flow.opener} />
                <Animated.View style={[styles.storyReply, sentStyle]}>
                  <MyMessage text={move.text} />
                </Animated.View>
              </View>
            ) : (
              <>
                <TheirMessage text={flow.opener} />
                <Animated.View style={sentStyle}>
                  <MyMessage text={move.text} />
                </Animated.View>
              </>
            )}
            <Animated.View style={answerStyle}>
              <TheirMessage
                arriving={{
                  instant,
                  onDone: handleAnswered,
                  play: answerShown,
                }}
                text={move.answer}
              />
            </Animated.View>
            <View style={styles.feedback}>
              <WingrBubble
                fontSize={16}
                instant={instant}
                onDone={handleFeedbackTyped}
                play={feedbackPlaying}
                text={move.feedback}
              />
            </View>
          </PhoneCard>
        </Animated.View>
      </ScrollView>

      <Animated.View
        pointerEvents={ctaReady ? "auto" : "none"}
        style={[styles.cta, ctaStyle]}
      >
        <ActionButton
          label="Continue"
          onPress={handleContinue}
          size="large"
          trailing={
            <ArrowRight color={colors.neutral100} size={iconSizes.lg} />
          }
          variant="primary"
        />
      </Animated.View>
    </View>
  );
}

// The sent message flies in from the right, overshooting a little.
function useSlideIn(shown: boolean, instant: boolean) {
  const progress = useSharedValue(shown || instant ? 1 : 0);
  useEffect(() => {
    if (!shown) return;
    progress.value = instant ? 1 : withSpring(1, SLIDE_SPRING);
  }, [instant, progress, shown]);
  return useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 1.5),
    transform: [{ translateX: (1 - progress.value) * 70 }],
  }));
}

const styles = StyleSheet.create({
  cta: { paddingTop: spacing.lg },
  feedback: { paddingHorizontal: 5.451 },
  page: {
    flex: 1,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
  },
  scrollContent: { flexGrow: 1, justifyContent: "center" },
  // Figma lets the reply overlap the bottom of the story.
  storyReply: { marginTop: -23 },
});
