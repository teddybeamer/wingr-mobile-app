import { ArrowRight } from "@solar-icons/react-native/Linear";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { ActionButton } from "../../components/ActionButton";
import {
  colors,
  fontFamilies,
  iconSizes,
  spacing,
  surfaces,
} from "../../theme";
import { haptics } from "./haptics";
import { TITLE_GRADIENT, useRise } from "./parts";
import { Typewriter } from "./Typewriter";
import type { Question } from "./questions";

// WelcomeScreen3-5 (Figma "onboarding dec 28": 7294:960, 7294:937,
// 7294:981): a question with five answers, one to pick. The title types
// itself, the answers rise in one by one, and Continue lights up once one is
// picked (neutral/600 until then).

const SUBTITLE_AFTER_MS = 80;
const CHOICE_STAGGER_MS = 70;
const CTA_AFTER_MS = 120;

export function QuestionPage({
  active,
  instant,
  onContinue,
  question,
}: {
  active: boolean;
  instant: boolean;
  onContinue: (choiceId: string) => void;
  question: Question;
}) {
  const [line, setLine] = useState(0);
  const [subtitleShown, setSubtitleShown] = useState(instant);
  const [choicesShown, setChoicesShown] = useState(
    instant ? question.choices.length : 0,
  );
  const [ctaShown, setCtaShown] = useState(instant);
  const [selected, setSelected] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const cta = useSharedValue(instant ? 1 : 0);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const at = (ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms));
  };

  // Once the title has typed in: the subtitle, then the answers one by one,
  // then Continue.
  const showRest = () => {
    if (instant) return;
    let ms = 0;
    if (question.subtitle) {
      ms = SUBTITLE_AFTER_MS;
      at(ms, () => setSubtitleShown(true));
      ms += 180;
    }
    question.choices.forEach((_, index) => {
      at(ms + index * CHOICE_STAGGER_MS, () => setChoicesShown(index + 1));
    });
    at(ms + question.choices.length * CHOICE_STAGGER_MS + CTA_AFTER_MS, () => {
      cta.value = withTiming(1, { duration: 240 });
      setCtaShown(true);
    });
  };

  const choose = (id: string) => {
    haptics.tick();
    setSelected(id);
  };

  const handleContinue = () => {
    if (selected === null) return;
    haptics.medium();
    onContinue(selected);
  };

  const subtitleStyle = useRise(subtitleShown, instant);
  const ctaStyle = useAnimatedStyle(() => ({
    opacity: cta.value,
    transform: [{ translateY: (1 - cta.value) * 16 }],
  }));
  const ready = selected !== null;

  return (
    <View style={styles.page}>
      <View accessibilityRole="header">
        {question.title.map((titleLine, index) => (
          <Typewriter
            gradient={
              titleLine.gradientFrom === undefined ? undefined : TITLE_GRADIENT
            }
            gradientFrom={titleLine.gradientFrom}
            instant={instant}
            key={titleLine.text}
            onDone={() => {
              if (index === question.title.length - 1) showRest();
              else setLine(index + 1);
            }}
            play={active && line >= index}
            style={styles.title}
            text={titleLine.text}
          />
        ))}
      </View>
      {question.subtitle ? (
        <Animated.View style={subtitleStyle}>
          <Text maxFontSizeMultiplier={1.2} style={styles.subtitle}>
            {question.subtitle}
          </Text>
        </Animated.View>
      ) : null}

      <View accessibilityRole="radiogroup" style={styles.choices}>
        {question.choices.map((choice, index) => (
          <Choice
            instant={instant}
            key={choice.id}
            label={choice.label}
            onPress={() => choose(choice.id)}
            selected={selected === choice.id}
            shown={index < choicesShown}
          />
        ))}
      </View>

      <Animated.View
        pointerEvents={ctaShown ? "auto" : "none"}
        style={[styles.cta, ctaStyle]}
      >
        <ActionButton
          disabled={!ready}
          label="Continue"
          onPress={handleContinue}
          size="large"
          trailing={
            <ArrowRight color={colors.neutral100} size={iconSizes.lg} />
          }
          variant={ready ? "primary" : "inactive"}
        />
      </Animated.View>
    </View>
  );
}

function Choice({
  instant,
  label,
  onPress,
  selected,
  shown,
}: {
  instant: boolean;
  label: string;
  onPress: () => void;
  selected: boolean;
  shown: boolean;
}) {
  const riseStyle = useRise(shown, instant);
  // Each answer lands with a tap.
  useEffect(() => {
    if (shown && !instant) haptics.light();
  }, [instant, shown]);
  return (
    <Animated.View style={riseStyle}>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        onPress={onPress}
        style={({ pressed }) => [
          styles.choice,
          selected ? styles.choiceSelected : styles.choiceIdle,
          // No scale when pressed: iOS draws scaled text soft.
          pressed && styles.choicePressed,
        ]}
      >
        <Text maxFontSizeMultiplier={1.2} style={styles.choiceText}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  choice: {
    alignItems: "center",
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 60,
    padding: spacing.lg,
  },
  choiceIdle: {
    backgroundColor: colors.neutral800,
    borderColor: colors.neutral800,
  },
  choicePressed: { opacity: 0.85 },
  choiceSelected: {
    backgroundColor: surfaces.toneSelected,
    borderColor: colors.blue600,
  },
  choiceText: {
    color: colors.white,
    fontFamily: fontFamilies.grotesk,
    fontSize: 16,
    fontWeight: "500",
    textAlign: "center",
  },
  choices: { flex: 1, gap: spacing.xl, justifyContent: "center" },
  cta: { paddingTop: spacing.lg },
  page: {
    flex: 1,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
  },
  subtitle: {
    color: colors.neutral300,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 17,
    marginTop: spacing.lg,
  },
  title: {
    color: colors.white,
    fontFamily: fontFamilies.display,
    fontSize: 26,
    fontWeight: "700",
  },
});
