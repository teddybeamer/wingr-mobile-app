import { ArrowRight } from "@solar-icons/react-native/Linear";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { ActionButton } from "../../components/ActionButton";
import { useBreakpoints } from "../../hooks/useResponsive";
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
// "pick your move:" rises after the card, just before the replies.
const PROMPT_AFTER_CARD_MS = 420;
const OPTIONS_AFTER_PROMPT_MS = 220;
const OPTION_STAGGER_MS = 90;
// The story is 296 × 307. When the three replies do not fit below it, it gets
// narrower (and so shorter) until they do, down to this width; below that, the
// page scrolls.
const STORY_ASPECT = 296 / 307;
const STORY_WIDTH = 298;
const MIN_STORY_WIDTH = 150;
const COMPACT_BELOW = 220;
const FIT_MARGIN = 8;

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
  const [promptShown, setPromptShown] = useState(instant);
  const [optionsShown, setOptionsShown] = useState(
    instant ? flow.moves.length : 0,
  );
  const [selected, setSelected] = useState<number | null>(null);
  const cta = useSharedValue(instant ? 1 : 0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [slotWidth, setSlotWidth] = useState(0);
  const [storyWidth, setStoryWidth] = useState<number | null>(null);
  // Short screens (iPhone SE / 8): less space between things, never smaller
  // type or buttons, so the three replies clear the button.
  const { compactHeight } = useBreakpoints();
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

  // Once the title has typed in: the card, "pick your move:", the replies,
  // then the button.
  const showRest = () => {
    if (instant) return;
    at(CARD_AFTER_TITLE_MS, () => {
      setCardShown(true);
      haptics.medium();
    });
    const promptAt = CARD_AFTER_TITLE_MS + PROMPT_AFTER_CARD_MS;
    at(promptAt, () => setPromptShown(true));
    const optionsAt = promptAt + OPTIONS_AFTER_PROMPT_MS;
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
  const promptStyle = useRise(promptShown, instant);
  const ctaStyle = useAnimatedStyle(() => ({
    opacity: cta.value,
    transform: [{ translateY: (1 - cta.value) * 16 }],
  }));
  const story = flow.kind === "story";

  // Measured once at full width: everything is laid out from the start
  // (invisible until it plays), so the height does not change afterwards.
  useEffect(() => {
    if (!story || storyWidth !== null) return;
    if (!viewportHeight || !contentHeight || !slotWidth) return;
    const full = Math.min(STORY_WIDTH, slotWidth);
    const overflow = contentHeight - viewportHeight;
    setStoryWidth(
      overflow > 0.5
        ? Math.max(
            MIN_STORY_WIDTH,
            full - (overflow + FIT_MARGIN) * STORY_ASPECT,
          )
        : full,
    );
  }, [contentHeight, slotWidth, story, storyWidth, viewportHeight]);

  return (
    <View style={[styles.page, compactHeight && styles.pageCompact]}>
      <View style={styles.scrollArea}>
        <ScrollView
          bounces={false}
          contentContainerStyle={styles.scrollContent}
          onContentSizeChange={(width, height) => {
            setSlotWidth(width);
            setContentHeight(height);
          }}
          onLayout={({ nativeEvent }) =>
            setViewportHeight(nativeEvent.layout.height)
          }
          showsVerticalScrollIndicator={false}
        >
          <WelcomeTitle
            instant={instant}
            lines={[{ text: "What’s your" }, { gradient: true, text: "move?" }]}
            onDone={showRest}
            play={active}
          />
          <Animated.View
            style={[
              story ? styles.storyCard : styles.phoneCard,
              !story && compactHeight && styles.phoneCardCompact,
              story && storyWidth !== null && { width: storyWidth },
              cardStyle,
            ]}
          >
            {story ? (
              <StoryCard
                caption={flow.opener}
                compact={storyWidth !== null && storyWidth < COMPACT_BELOW}
              />
            ) : (
              <PhoneCard gap={compactHeight ? 10 : 16}>
                <TheirMessage text={flow.opener} />
              </PhoneCard>
            )}
          </Animated.View>
          <View style={styles.spacer} />
          <View
            accessibilityRole="radiogroup"
            style={[
              styles.options,
              (story || compactHeight) && styles.optionsTight,
            ]}
          >
            <Animated.View style={promptStyle}>
              <Text maxFontSizeMultiplier={1.2} style={styles.prompt}>
                pick your move:
              </Text>
            </Animated.View>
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
          {/* The same space above and below the replies. */}
          <View style={styles.spacer} />
        </ScrollView>
        {/* Only when the replies do not fit: they fade out above the button, so
          the page reads as one that scrolls, not as cut off. */}
        {contentHeight > viewportHeight + 0.5 ? (
          <Svg pointerEvents="none" style={styles.fade}>
            <Defs>
              <LinearGradient id="move-fade" x1="0" x2="0" y1="0" y2="1">
                <Stop
                  offset="0"
                  stopColor={colors.background}
                  stopOpacity={0}
                />
                <Stop
                  offset="1"
                  stopColor={colors.background}
                  stopOpacity={1}
                />
              </LinearGradient>
            </Defs>
            <Rect fill="url(#move-fade)" height="100%" width="100%" />
          </Svg>
        ) : null}
      </View>

      <Animated.View
        pointerEvents={optionsShown === flow.moves.length ? "auto" : "none"}
        style={ctaStyle}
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
  fade: { bottom: 0, height: 28, left: 0, position: "absolute", right: 0 },
  pageCompact: { paddingTop: spacing.sm },
  phoneCard: { marginTop: spacing.xxl },
  phoneCardCompact: { marginTop: spacing.sm },
  prompt: {
    color: colors.neutral400,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 18,
  },
  scrollArea: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  spacer: { flexGrow: 1, minHeight: 24 },
  storyCard: {
    alignSelf: "center",
    marginTop: spacing.xl,
    maxWidth: STORY_WIDTH,
    width: "100%",
  },
});
