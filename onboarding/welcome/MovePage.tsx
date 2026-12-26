import { ArrowRight } from "@solar-icons/react-native/Linear";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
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
import { PhoneCard, TheirMessage, usePopIn, WelcomeTitle } from "./parts";

// WelcomeScreen3 (Figma 7189:1660): Emma's opener and three replies to pick from.

export const VIBES = [
  { emoji: "😊", text: "depends who you ask" },
  { emoji: "🔥", text: "only according to my mom and one airbnb host" },
  { emoji: "😎", text: "and yet here you are" },
] as const;

const OPTION_STAGGER_MS = 90;

export function MovePage({
  active,
  instant,
  onSend,
}: {
  active: boolean;
  instant: boolean;
  onSend: (message: string) => void;
}) {
  const [optionsShown, setOptionsShown] = useState(instant ? VIBES.length : 0);
  const [selected, setSelected] = useState<number | null>(null);
  const cta = useSharedValue(instant ? 1 : 0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const showOptions = () => {
    if (instant) return;
    VIBES.forEach((_, index) => {
      timers.current.push(
        setTimeout(() => setOptionsShown(index + 1), index * OPTION_STAGGER_MS),
      );
    });
    timers.current.push(
      setTimeout(() => {
        cta.value = withTiming(1, { duration: 240 });
      }, VIBES.length * OPTION_STAGGER_MS),
    );
  };

  const ctaStyle = useAnimatedStyle(() => ({
    opacity: cta.value,
    transform: [{ translateY: (1 - cta.value) * 16 }],
  }));

  const choose = (index: number) => {
    haptics.tick();
    setSelected(index);
  };

  const send = () => {
    if (selected === null) return;
    haptics.heavy();
    onSend(VIBES[selected].text);
  };

  return (
    <View style={styles.page}>
      <ScrollView
        bounces={false}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <WelcomeTitle
          instant={instant}
          lines={[{ text: "What’s your" }, { gradient: true, text: "move?" }]}
          onDone={showOptions}
          play={active}
        />
        <View style={styles.card}>
          <PhoneCard gap={16}>
            <TheirMessage text="u seem like trouble" />
          </PhoneCard>
        </View>
        <View style={styles.spacer} />
        <View style={styles.options}>
          <Text maxFontSizeMultiplier={1.2} style={styles.prompt}>
            pick your vibe:
          </Text>
          {VIBES.map((vibe, index) => (
            <Option
              emoji={vibe.emoji}
              instant={instant}
              key={vibe.text}
              onPress={() => choose(index)}
              selected={selected === index}
              shown={index < optionsShown}
              text={vibe.text}
            />
          ))}
        </View>
      </ScrollView>

      <Animated.View
        pointerEvents={optionsShown === VIBES.length ? "auto" : "none"}
        style={[styles.cta, ctaStyle]}
      >
        <ActionButton
          disabled={selected === null}
          label="Send message"
          onPress={send}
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

function Option({
  emoji,
  instant,
  onPress,
  selected,
  shown,
  text,
}: {
  emoji: string;
  instant: boolean;
  onPress: () => void;
  selected: boolean;
  shown: boolean;
  text: string;
}) {
  const popStyle = usePopIn(shown, instant);
  // Each option lands with a tap.
  useEffect(() => {
    if (shown && !instant) haptics.light();
  }, [instant, shown]);
  return (
    <Animated.View style={[styles.optionWrap, popStyle]}>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        onPress={onPress}
        onPressIn={() => haptics.light()}
        style={({ pressed }) => [
          styles.option,
          selected ? styles.optionSelected : styles.optionIdle,
          pressed && styles.optionPressed,
        ]}
      >
        <View style={styles.emojiChip}>
          <Text maxFontSizeMultiplier={1} style={styles.emoji}>
            {emoji}
          </Text>
        </View>
        <Text maxFontSizeMultiplier={1.2} style={styles.optionText}>
          {text}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: spacing.xxl },
  cta: { paddingTop: spacing.lg },
  emoji: { fontSize: 12 },
  emojiChip: {
    alignItems: "center",
    backgroundColor: "rgba(120, 53, 15, 0.5)",
    borderRadius: 13.333,
    height: 20,
    justifyContent: "center",
    width: 20,
  },
  option: {
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    borderTopLeftRadius: 14,
    borderWidth: 1,
    gap: 6,
    padding: 13,
  },
  optionIdle: {
    backgroundColor: colors.neutral800,
    borderColor: colors.neutral700,
  },
  optionPressed: { transform: [{ scale: 0.97 }] },
  optionSelected: {
    backgroundColor: surfaces.toneSelected,
    borderColor: colors.blue600,
  },
  optionText: {
    color: colors.neutral50,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 18,
  },
  optionWrap: { alignSelf: "flex-start", maxWidth: "100%" },
  options: {
    alignSelf: "center",
    gap: spacing.lg,
    maxWidth: 294,
    width: "100%",
  },
  page: {
    flex: 1,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
  },
  prompt: {
    color: colors.neutral400,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 18,
  },
  scrollContent: { flexGrow: 1 },
  spacer: { flexGrow: 1, minHeight: 24 },
});
