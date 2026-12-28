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
import type { Flow } from "./flows";
import { haptics } from "./haptics";
import {
  PhoneCard,
  StoryCard,
  TheirMessage,
  useRise,
  WelcomeTitle,
} from "./parts";

// "What’s your move?" (Figma b / b2): Emma's chat message or her story, and
// three replies to pick from. "Send message" lights up once one is picked.

const CARD_AFTER_TITLE_MS = 80;
const OPTIONS_AFTER_CARD_MS = 260;
const OPTION_STAGGER_MS = 90;

export function MovePage({
  active,
  flow,
  instant,
  onSend,
}: {
  active: boolean;
  flow: Flow;
  instant: boolean;
  onSend: (moveIndex: number) => void;
}) {
  const [cardShown, setCardShown] = useState(instant);
  const [optionsShown, setOptionsShown] = useState(
    instant ? flow.moves.length : 0,
  );
  const [selected, setSelected] = useState<number | null>(null);
  const cta = useSharedValue(instant ? 1 : 0);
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

  // Once the title has typed in: the card, then the replies, then the button.
  const showRest = () => {
    if (instant) return;
    at(CARD_AFTER_TITLE_MS, () => {
      setCardShown(true);
      haptics.medium();
    });
    const optionsAt = CARD_AFTER_TITLE_MS + OPTIONS_AFTER_CARD_MS;
    flow.moves.forEach((_, index) => {
      at(optionsAt + index * OPTION_STAGGER_MS, () =>
        setOptionsShown(index + 1),
      );
    });
    at(optionsAt + flow.moves.length * OPTION_STAGGER_MS, () => {
      cta.value = withTiming(1, { duration: 240 });
    });
  };

  const choose = (index: number) => {
    haptics.tick();
    setSelected(index);
  };

  const send = () => {
    if (selected === null) return;
    haptics.heavy();
    onSend(selected);
  };

  const cardStyle = useRise(cardShown, instant);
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
        showsVerticalScrollIndicator={false}
      >
        <WelcomeTitle
          instant={instant}
          lines={[{ text: "What’s your" }, { gradient: true, text: "move?" }]}
          onDone={showRest}
          play={active}
        />
        <Animated.View
          style={[story ? styles.storyCard : styles.phoneCard, cardStyle]}
        >
          {story ? (
            <StoryCard caption={flow.opener} />
          ) : (
            <PhoneCard gap={16}>
              <TheirMessage text={flow.opener} />
            </PhoneCard>
          )}
        </Animated.View>
        <View style={styles.spacer} />
        <View
          accessibilityRole="radiogroup"
          style={[styles.options, story && styles.optionsTight]}
        >
          <Text maxFontSizeMultiplier={1.2} style={styles.prompt}>
            pick your move:
          </Text>
          {flow.moves.map((move, index) => (
            <Option
              instant={instant}
              key={move.text}
              onPress={() => choose(index)}
              selected={selected === index}
              shown={index < optionsShown}
              text={move.text}
            />
          ))}
        </View>
      </ScrollView>

      <Animated.View
        pointerEvents={optionsShown === flow.moves.length ? "auto" : "none"}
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
          variant={selected === null ? "inactive" : "primary"}
        />
      </Animated.View>
    </View>
  );
}

function Option({
  instant,
  onPress,
  selected,
  shown,
  text,
}: {
  instant: boolean;
  onPress: () => void;
  selected: boolean;
  shown: boolean;
  text: string;
}) {
  const riseStyle = useRise(shown, instant);
  // Each reply lands with a tap.
  useEffect(() => {
    if (shown && !instant) haptics.light();
  }, [instant, shown]);
  return (
    <Animated.View style={riseStyle}>
      <Pressable
        accessibilityLabel={text}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        onPress={onPress}
        style={({ pressed }) => [
          styles.option,
          selected ? styles.optionSelected : styles.optionIdle,
          // No scale when pressed: iOS draws scaled text soft.
          pressed && styles.optionPressed,
        ]}
      >
        <Text maxFontSizeMultiplier={1.2} style={styles.optionText}>
          {text}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cta: { paddingTop: spacing.lg },
  option: {
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    borderTopLeftRadius: 14,
    borderWidth: 1,
    padding: 13,
  },
  optionIdle: {
    backgroundColor: colors.neutral800,
    borderColor: colors.neutral700,
  },
  optionPressed: { opacity: 0.85 },
  optionSelected: {
    backgroundColor: surfaces.toneSelected,
    borderColor: colors.blue600,
  },
  optionText: {
    color: colors.neutral50,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 18,
  },
  options: {
    alignSelf: "center",
    gap: spacing.lg,
    maxWidth: 294,
    width: "100%",
  },
  optionsTight: { gap: spacing.sm },
  page: {
    flex: 1,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
  },
  phoneCard: { marginTop: spacing.xxl },
  prompt: {
    color: colors.neutral400,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 18,
  },
  scrollContent: { flexGrow: 1 },
  spacer: { flexGrow: 1, minHeight: 24 },
  storyCard: {
    alignSelf: "center",
    marginTop: spacing.xl,
    maxWidth: 298,
    width: "100%",
  },
});
