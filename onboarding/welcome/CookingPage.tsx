import { ArrowRight } from "@solar-icons/react-native/Linear";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { ActionButton } from "../../components/ActionButton";
import { colors, iconSizes, spacing } from "../../theme";
import { haptics } from "./haptics";
import {
  MyMessage,
  PhoneCard,
  TheirMessage,
  usePopIn,
  WelcomeTitle,
  WingrBubble,
} from "./parts";

// WelcomeScreen4 (Figma 7189:1875): the reply the user picked lands, Emma
// answers, and WiNGR points out that it wrote the replies.

const WINGR_MESSAGES = [
  { fontSize: 18, text: "pretty effortless, right?" },
  { fontSize: 20, text: "we wrote all three replies btw." },
  { fontSize: 20, text: "Flirting just got easier" },
];

const TITLE_AFTER_MS = 250;
const REPLY_AFTER_TITLE_MS = 450;
const WINGR_AFTER_REPLY_MS = 500;
const NEXT_BUBBLE_MS = 140;

export function CookingPage({
  active,
  instant,
  message,
  onContinue,
}: {
  active: boolean;
  instant: boolean;
  message: string;
  onContinue: () => void;
}) {
  const [sentShown, setSentShown] = useState(instant);
  const [titlePlaying, setTitlePlaying] = useState(false);
  const [replyShown, setReplyShown] = useState(instant);
  const [wingrShown, setWingrShown] = useState(
    instant ? WINGR_MESSAGES.length : 0,
  );
  const [ctaReady, setCtaReady] = useState(instant);
  const cta = useSharedValue(instant ? 1 : 0);
  const scrollRef = useRef<ScrollView>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const at = (ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms));
  };

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  useEffect(() => {
    if (!active) return;
    if (instant) {
      setTitlePlaying(true);
      return;
    }
    setSentShown(true);
    haptics.medium();
    at(TITLE_AFTER_MS, () => setTitlePlaying(true));
  }, [active]);

  const handleTitleDone = () => {
    if (instant) return;
    at(REPLY_AFTER_TITLE_MS, () => {
      setReplyShown(true);
      haptics.success();
    });
    at(REPLY_AFTER_TITLE_MS + WINGR_AFTER_REPLY_MS, () => {
      setWingrShown(1);
      // On short screens WiNGR's messages are below the fold.
      scrollRef.current?.scrollToEnd({ animated: true });
    });
  };

  const handleWingrTyped = (index: number) => {
    if (instant) return;
    if (index < WINGR_MESSAGES.length - 1) {
      at(NEXT_BUBBLE_MS, () => setWingrShown(index + 2));
      return;
    }
    at(200, () => {
      cta.value = withTiming(1, { duration: 260 });
      haptics.light();
      setCtaReady(true);
      scrollRef.current?.scrollToEnd({ animated: true });
    });
  };

  const sentStyle = usePopIn(sentShown, instant);
  const replyStyle = usePopIn(replyShown, instant);
  const ctaStyle = useAnimatedStyle(() => ({
    opacity: cta.value,
    transform: [{ translateY: (1 - cta.value) * 16 }],
  }));

  const handleContinue = () => {
    haptics.medium();
    onContinue();
  };

  return (
    <View style={styles.page}>
      <ScrollView
        bounces={false}
        contentContainerStyle={styles.scrollContent}
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
      >
        <WelcomeTitle
          instant={instant}
          lines={[
            { text: "And just like that…" },
            { gradient: true, text: "we’re cooking." },
          ]}
          onDone={handleTitleDone}
          play={titlePlaying}
        />
        <View style={styles.card}>
          <PhoneCard gap={20}>
            <TheirMessage text="u seem like trouble" />
            <Animated.View style={[styles.sentOrigin, sentStyle]}>
              <MyMessage text={message} />
            </Animated.View>
            <Animated.View style={[styles.replyOrigin, replyStyle]}>
              <TheirMessage text="hahah ur cute" />
            </Animated.View>
          </PhoneCard>
        </View>
        <View style={styles.spacer} />
        <View style={styles.wingr}>
          {WINGR_MESSAGES.map((entry, index) => (
            <WingrBubble
              fontSize={entry.fontSize}
              instant={instant}
              key={entry.text}
              onDone={() => handleWingrTyped(index)}
              play={index < wingrShown}
              text={entry.text}
            />
          ))}
        </View>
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

const styles = StyleSheet.create({
  card: { marginTop: spacing.xxl },
  cta: { paddingTop: spacing.lg },
  page: {
    flex: 1,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
  },
  replyOrigin: { transformOrigin: "left center" },
  scrollContent: { flexGrow: 1 },
  sentOrigin: { transformOrigin: "right center" },
  spacer: { flexGrow: 1, minHeight: 24 },
  wingr: { gap: spacing.lg },
});
