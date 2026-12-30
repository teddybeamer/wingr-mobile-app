import { ArrowRight } from "@solar-icons/react-native/Linear";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { ActionButton } from "../../components/ActionButton";
import { colors, iconSizes, spacing } from "../../theme";
import { haptics } from "./haptics";
import { WingrBubble } from "./parts";

// WelcomeScreen2 (Figma "onboarding dec 28", 7294:906): WiNGR sends three
// messages, each rising in and typing itself. "Sounds Good" then comes up
// and moves on.

const MESSAGES = [
  "look who finally showed up...",
  "we’ve got a little situation...",
  "but first - let’s get the basics out of the way",
];

const NEXT_BUBBLE_MS = 140;
// Time to read the last message before the button comes up.
const CTA_AFTER_MS = 300;

export function SituationPage({
  active,
  instant,
  onNext,
}: {
  active: boolean;
  instant: boolean;
  onNext: () => void;
}) {
  // How many bubbles are showing (the last one may still be typing).
  const [shown, setShown] = useState(0);
  const [ctaReady, setCtaReady] = useState(false);
  const cta = useSharedValue(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    if (!active || shown > 0) return;
    if (instant) {
      setShown(MESSAGES.length);
      cta.value = 1;
      setCtaReady(true);
      return;
    }
    setShown(1);
  }, [active]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const at = (ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms));
  };

  const handleTyped = (index: number) => {
    if (instant) return;
    if (index < MESSAGES.length - 1) {
      at(NEXT_BUBBLE_MS, () => setShown(index + 2));
      return;
    }
    at(CTA_AFTER_MS, () => {
      cta.value = withTiming(1, { duration: 260 });
      haptics.light();
    });
    at(CTA_AFTER_MS + 200, () => setCtaReady(true));
  };

  const handlePress = () => {
    haptics.medium();
    onNext();
  };

  const ctaStyle = useAnimatedStyle(() => ({
    opacity: cta.value,
    transform: [{ translateY: (1 - cta.value) * 16 }],
  }));

  return (
    <View style={styles.page}>
      <View style={styles.messages}>
        {MESSAGES.map((message, index) => (
          <WingrBubble
            fontSize={32}
            instant={instant}
            key={message}
            onDone={() => handleTyped(index)}
            play={index < shown}
            text={message}
          />
        ))}
      </View>

      <Animated.View
        pointerEvents={ctaReady ? "auto" : "none"}
        style={[styles.cta, ctaStyle]}
      >
        <ActionButton
          label="Sounds Good"
          onPress={handlePress}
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
  cta: { paddingTop: spacing.lg },
  messages: { flex: 1, gap: spacing.xxl, justifyContent: "center" },
  page: {
    flex: 1,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
  },
});
