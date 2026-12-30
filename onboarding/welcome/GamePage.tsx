import { ArrowRight, Camera } from "@solar-icons/react-native/Linear";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { ActionButton } from "../../components/ActionButton";
import { posthog } from "../../lib/posthog";
import {
  colors,
  fontFamilies,
  iconSizes,
  radii,
  spacing,
  surfaces,
} from "../../theme";
import {
  CELEBRATION_MS,
  FireCelebration,
  ScanSweep,
  TypingDot,
} from "./effects";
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
import { Typewriter } from "./Typewriter";

// How the picked reply goes (Figma c / b3-b4; copy in flows.ts). The chat in the
// phone above, WiNGR and the button below: his reply flies in -> she answers or
// leaves him on read -> "Screenshot it" scans the chat -> WiNGR's line -> "Send
// it" -> she opens up, fire, and WiNGR says why it worked.

const SENT_AFTER_MS = 350;
const HER_TYPING_MS = 1100;
const AFTER_MY_MESSAGE_MS = 550;
// Left on read: she types, stops, and nothing comes. The pause is the point.
const GHOST_TYPING_MS = 1500;
const GHOST_SILENCE_MS = 500;
const AFTER_SEEN_MS = 900;
const CTA_AFTER_VERDICT_MS = 200;
const PHONE_RADIUS = 25;
// The least space above and below WiNGR’s text on small screens, and the room
// kept for it (two lines of his reply) from the start.
const WINGR_GAP = spacing.lg;
const WINGR_MIN_HEIGHT = 136;
// ActionButton, large, is just above this. Never more than the button itself, or
// the space below WiNGR grows.
const CTA_HEIGHT = 48;
// Smaller than on "What’s your move?", so the whole chat fits with it.
const STORY_WIDTH = 150;
const SLIDE_SPRING = { damping: 14, mass: 0.9, stiffness: 160 };

// The fade is fully in once this much of the chat is hidden, and eases out so it
// leaves no visible line of its own.
const FADE_AFTER = 40;
const FADE_STOPS = [
  [0, 1],
  [0.25, 0.84],
  [0.5, 0.5],
  [0.75, 0.16],
  [1, 0],
] as const;

type ChatItem =
  | { from: "me"; text: string }
  | { celebrate?: boolean; from: "her"; text: string }
  | { from: "seen" }
  | { from: "typing" };

type Phase = "waiting" | "verdict" | "scan" | "reply" | "won";

export function GamePage({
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
  const rescue = flow.rescues[move.outcome];
  const story = flow.kind === "story";
  const [phase, setPhase] = useState<Phase>("waiting");
  // What comes after Emma's opener (her message or her story).
  const [chat, setChat] = useState<ChatItem[]>([]);
  // The button waits until WiNGR has finished typing.
  const [typed, setTyped] = useState(false);
  const [phone, setPhone] = useState({ height: 0, width: 0 });
  const [wingrHeight, setWingrHeight] = useState(0);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  // How much of the chat is hidden above and below the edges of its window.
  const hiddenAbove = useSharedValue(0);
  const hiddenBelow = useSharedValue(0);
  const handleScroll = useAnimatedScrollHandler(
    ({ contentOffset, contentSize, layoutMeasurement }) => {
      hiddenAbove.value = contentOffset.y;
      hiddenBelow.value =
        contentSize.height - layoutMeasurement.height - contentOffset.y;
    },
  );
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const at = (ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms));
  };
  const add = (item: ChatItem) => setChat((items) => [...items, item]);
  // Swaps her "•••" for what came of it (nothing, when she stops typing).
  const endTyping = (item?: ChatItem) =>
    setChat((items) => [
      ...items.filter(({ from }) => from !== "typing"),
      ...(item ? [item] : []),
    ]);
  const show = (next: Phase) => {
    setTyped(false);
    setPhase(next);
  };

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    },
    [],
  );

  useEffect(() => {
    if (!active) return;
    at(SENT_AFTER_MS, () => {
      add({ from: "me", text: move.text });
      haptics.medium();
    });
    let ms = SENT_AFTER_MS + AFTER_MY_MESSAGE_MS;
    if (move.answer) {
      const text = move.answer;
      at(ms, () => add({ from: "typing" }));
      ms += HER_TYPING_MS;
      at(ms, () => {
        endTyping({ from: "her", text });
        haptics.light();
      });
      ms += 800;
    }
    if (move.outcome === "seen") {
      at(ms, () => add({ from: "typing" }));
      ms += GHOST_TYPING_MS;
      at(ms, () => endTyping());
      ms += GHOST_SILENCE_MS;
      at(ms, () => {
        add({ from: "seen" });
        haptics.rigid();
      });
      ms += AFTER_SEEN_MS;
    }
    at(ms, () => show("verdict"));
  }, [active]);

  const scan = () => {
    // One tap is enough: the button goes at once.
    setTyped(false);
    haptics.medium();
    posthog.capture("onboarding_game_scanned");
    // Bring the whole phone into view, as in a screenshot.
    scrollRef.current?.scrollTo({ animated: true, y: 0 });
    if (instant) show("reply");
    else at(250, () => show("scan"));
  };

  const send = () => {
    haptics.heavy();
    posthog.capture("onboarding_game_sent");
    show("waiting");
    add({ from: "me", text: rescue.reply });
    at(AFTER_MY_MESSAGE_MS, () => add({ from: "typing" }));
    at(AFTER_MY_MESSAGE_MS + HER_TYPING_MS, () =>
      endTyping({ celebrate: true, from: "her", text: rescue.answer }),
    );
    at(
      AFTER_MY_MESSAGE_MS + HER_TYPING_MS + (instant ? 600 : CELEBRATION_MS),
      () => show("won"),
    );
  };

  const wingr = (text: string, fontSize = 20) => (
    <WingrBubble
      fontSize={fontSize}
      instant={instant}
      key={text}
      onDone={() => at(CTA_AFTER_VERDICT_MS, () => setTyped(true))}
      play
      text={text}
    />
  );
  const button = (label: string, onPress: () => void, icon: ReactNode) =>
    typed ? (
      <Enter instant={instant} key={label}>
        <ActionButton
          label={label}
          onPress={onPress}
          size="large"
          trailing={icon}
          variant="primary"
        />
      </Enter>
    ) : null;
  const arrow = <ArrowRight color={colors.neutral100} size={iconSizes.lg} />;

  return (
    <View style={styles.page}>
      <View style={styles.above} />
      <View style={styles.window}>
        <Animated.ScrollView
          onScroll={handleScroll}
          scrollEventThrottle={16}
          bounces={false}
          onContentSizeChange={() =>
            scrollRef.current?.scrollToEnd({ animated: !instant })
          }
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          style={styles.scroll}
        >
          <View
            onLayout={({ nativeEvent }) => setPhone(nativeEvent.layout)}
            style={styles.phone}
          >
            <PhoneCard gap={12}>
              {story ? (
                <View style={styles.story}>
                  <StoryCard caption={flow.opener} compact />
                </View>
              ) : (
                <TheirMessage text={flow.opener} />
              )}
              {chat.map((item, index) => (
                <Enter
                  instant={instant}
                  key={`${index}-${item.from}`}
                  slide={item.from === "me"}
                >
                  <ChatRow item={item} />
                </Enter>
              ))}
            </PhoneCard>
            {phase === "scan" ? (
              <View pointerEvents="none" style={styles.scan}>
                <ScanSweep
                  height={phone.height}
                  onDone={() => show("reply")}
                  play
                  width={phone.width}
                />
              </View>
            ) : null}
          </View>
        </Animated.ScrollView>
        <EdgeFade edge="top" hidden={hiddenAbove} />
        <EdgeFade edge="bottom" hidden={hiddenBelow} />
      </View>

      {/* WiNGR sits exactly halfway between the chat and the button. */}
      <View
        onLayout={() => {
          // On small screens this can take room from the chat.
          if (phase === "verdict" || phase === "won")
            scrollRef.current?.scrollToEnd({ animated: !instant });
        }}
        style={[
          styles.wingr,
          {
            minHeight: Math.max(WINGR_MIN_HEIGHT, wingrHeight + 2 * WINGR_GAP),
          },
        ]}
      >
        <View
          onLayout={({ nativeEvent }) =>
            setWingrHeight(nativeEvent.layout.height)
          }
        >
          {phase === "verdict" ? wingr(move.verdict) : null}
          {phase === "reply" ? (
            <Enter instant={instant}>
              <View style={styles.reply}>
                <Text maxFontSizeMultiplier={1.2} style={styles.replyLabel}>
                  WiNGR’s reply
                </Text>
                <Typewriter
                  instant={instant}
                  onDone={() => at(CTA_AFTER_VERDICT_MS, () => setTyped(true))}
                  play
                  style={styles.replyText}
                  text={rescue.reply}
                />
              </View>
            </Enter>
          ) : null}
          {phase === "won" ? wingr(rescue.feedback, 16) : null}
        </View>
      </View>

      <View style={styles.cta}>
        {phase === "verdict"
          ? button(
              "Screenshot it",
              scan,
              <Camera color={colors.neutral100} size={iconSizes.lg} />,
            )
          : null}
        {phase === "reply" ? button("Send it", send, arrow) : null}
        {phase === "won" ? button("Continue", onContinue, arrow) : null}
      </View>
    </View>
  );
}

function ChatRow({ item }: { item: ChatItem }) {
  if (item.from === "me") return <MyMessage text={item.text} />;
  if (item.from === "seen")
    return (
      <Text maxFontSizeMultiplier={1.2} style={styles.seen}>
        Seen just now
      </Text>
    );
  if (item.from === "typing")
    return (
      <View
        accessibilityLabel="Emma is typing"
        accessible
        style={styles.typing}
      >
        {[0, 1, 2].map((dot) => (
          <TypingDot
            color={colors.neutral400}
            delay={dot * 140}
            key={dot}
            play
          />
        ))}
      </View>
    );
  return (
    <View>
      <TheirMessage text={item.text} />
      {item.celebrate ? <FireCelebration play /> : null}
    </View>
  );
}

// A tall chat fades into the background where it runs out of its window, instead
// of being cut off. Only as much as is hidden there: a chat that fits keeps its
// sharp border.
function EdgeFade({
  edge,
  hidden,
}: {
  edge: "bottom" | "top";
  hidden: SharedValue<number>;
}) {
  const id = `chatFade-${edge}`;
  const top = edge === "top";
  const fadeStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, hidden.value / FADE_AFTER)),
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.fade, top ? styles.fadeTop : styles.fadeBottom, fadeStyle]}
    >
      <Svg height="100%" width="100%">
        <Defs>
          <LinearGradient
            id={id}
            x1="0"
            x2="0"
            y1={top ? "0" : "1"}
            y2={top ? "1" : "0"}
          >
            {FADE_STOPS.map(([offset, opacity]) => (
              <Stop
                key={offset}
                offset={offset}
                stopColor={colors.background}
                stopOpacity={opacity}
              />
            ))}
          </LinearGradient>
        </Defs>
        <Rect fill={`url(#${id})`} height="100%" width="100%" />
      </Svg>
    </Animated.View>
  );
}

// Rises into place when it mounts; a sent message flies in from the right
// instead, overshooting a little.
function Enter({
  children,
  instant,
  slide = false,
}: {
  children: ReactNode;
  instant: boolean;
  slide?: boolean;
}) {
  const [shown, setShown] = useState(instant);
  const progress = useSharedValue(instant ? 1 : 0);
  useEffect(() => {
    setShown(true);
    if (slide && !instant) progress.value = withSpring(1, SLIDE_SPRING);
  }, []);
  const riseStyle = useRise(shown, instant);
  const slideStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 1.5),
    transform: [{ translateX: (1 - progress.value) * 70 }],
  }));
  return (
    <Animated.View style={slide ? slideStyle : riseStyle}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // A third of the free space goes above the chat, the rest around WiNGR. The
  // basis is 0, so the chat stays put when WiNGR’s text comes and goes.
  above: { flexBasis: 0, flexGrow: 1 },
  // Held open before the button shows, so nothing moves when it does.
  cta: { justifyContent: "flex-end", minHeight: CTA_HEIGHT },
  fade: { left: 0, position: "absolute", right: 0 },
  fadeBottom: { bottom: 0, height: 56 },
  fadeTop: { height: 96, top: 0 },
  page: {
    flex: 1,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
  },
  phone: { alignSelf: "center", maxWidth: 307.46, width: "100%" },
  reply: {
    backgroundColor: surfaces.toneSelected,
    borderColor: colors.blue600,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.xl,
  },
  replyLabel: {
    color: colors.blue300,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 14,
  },
  replyText: {
    color: colors.white,
    fontFamily: fontFamilies.display,
    fontSize: 20,
    fontWeight: "600",
  },
  scan: {
    ...StyleSheet.absoluteFill,
    borderRadius: PHONE_RADIUS,
    overflow: "hidden",
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  seen: {
    color: colors.neutral400,
    fontFamily: fontFamilies.body,
    fontSize: 13,
    paddingHorizontal: 5.451,
    textAlign: "right",
  },
  story: { alignSelf: "center", width: STORY_WIDTH },
  typing: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: colors.neutral800,
    borderRadius: 13.629,
    flexDirection: "row",
    gap: 3.35,
    height: 34,
    marginLeft: 39.5,
    paddingHorizontal: spacing.lg,
  },
  // As tall as the chat; scrolls when there is no room for all of it.
  window: { flexShrink: 1 },
  wingr: { flexBasis: 0, flexGrow: 2, justifyContent: "center" },
});
