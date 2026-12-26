import { ArrowRight, Plain2 } from "@solar-icons/react-native/Linear";
import { BlurView } from "expo-blur";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import {
  Image,
  type LayoutChangeEvent,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { ActionButton } from "../../components/ActionButton";
import { GlowEllipse } from "../../components/GlowEllipse";
import { WingrLogoMark } from "../../components/WingrLogoMark";
import { colors, fontFamilies, iconSizes, spacing } from "../../theme";
import { haptics } from "./haptics";
import {
  CroppedImage,
  EMMA_AVATAR,
  GlowRect,
  OnlineAvatar,
  WelcomeTitle,
} from "./parts";

// WelcomeScreen1 (Figma 7188:1576): the title types in, then three cards fly
// in, alternating from the left and the right.

const PARTY = require("../../assets/images/redesign/welcome/party.jpg");
const HELMETS = require("../../assets/images/redesign/welcome/helmets.jpg");
const GUY_AVATAR = require("../../assets/images/redesign/welcome/guy-avatar.png");
const STORY_AVATAR = require("../../assets/images/redesign/welcome/story-avatar.jpg");
// White grain, one dot per device pixel on a 3x screen (Figma's noise effect).
const NOISE = require("../../assets/images/redesign/welcome/noise.png");

// The collage is drawn on the Figma frame's own coordinates (360 wide, from
// y = 110), and scaled down as a whole only when the screen is too short.
const CANVAS_WIDTH = 360;
// 8 pt more between the cards than in Figma (owner's call, 2026-12-26).
const EXTRA_GAP = 8;
const CANVAS_HEIGHT = 600 + 2 * EXTRA_GAP;
const CANVAS_TOP = 110;

const PLACED_SLACK = 40;
const CARD_STAGGER_MS = 170;
const CARD_LAND_MS = 230;
// "Is this an invite" flies in like its card, 0.3 s after it.
const BUBBLE_AT_MS = CARD_STAGGER_MS + 300;
const CTA_AT_MS = 2 * CARD_STAGGER_MS + 640;
const CARD_SPRING = { damping: 13, mass: 0.9, stiffness: 150 };
// Figma's backdrop blur of 10 px on the pills.
const TAG_BLUR_INTENSITY = 30;

export function UpgradePage({
  active,
  instant,
  onCook,
}: {
  active: boolean;
  instant: boolean;
  onCook: () => void;
}) {
  const cards = [useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  const bubble = useSharedValue(0);
  const cta = useSharedValue(0);
  const [ctaReady, setCtaReady] = useState(false);
  const [canvasScale, setCanvasScale] = useState(1);
  const [area, setArea] = useState({
    height: CANVAS_HEIGHT,
    width: CANVAS_WIDTH,
  });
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

  const showAll = () => {
    cards.forEach((card) => {
      card.value = 1;
    });
    bubble.value = 1;
    cta.value = 1;
    setCtaReady(true);
  };

  useEffect(() => {
    if (instant && active) showAll();
  }, [active, instant]);

  const startCards = () => {
    if (instant) {
      showAll();
      return;
    }
    cards.forEach((card, index) => {
      card.value = withDelay(
        index * CARD_STAGGER_MS,
        withSpring(1, CARD_SPRING),
      );
      at(index * CARD_STAGGER_MS + CARD_LAND_MS, haptics.medium);
    });
    bubble.value = withDelay(BUBBLE_AT_MS, withSpring(1, CARD_SPRING));
    at(BUBBLE_AT_MS + CARD_LAND_MS, haptics.medium);
    at(CTA_AT_MS, () => {
      cta.value = withTiming(1, { duration: 260 });
      haptics.light();
    });
    at(CTA_AT_MS + 200, () => setCtaReady(true));
  };

  const handleArea = ({ nativeEvent }: LayoutChangeEvent) => {
    const { height, width } = nativeEvent.layout;
    setArea({ height, width });
    setCanvasScale(Math.min(1, height / CANVAS_HEIGHT, width / CANVAS_WIDTH));
  };

  const ctaStyle = useAnimatedStyle(() => ({
    opacity: cta.value,
    transform: [{ translateY: (1 - cta.value) * 16 }],
  }));

  return (
    <View style={styles.page}>
      <WelcomeTitle
        instant={instant}
        lines={[
          { text: "Your dating life" },
          { gradient: true, text: "just got an upgrade" },
        ]}
        onDone={startCards}
        play={active}
      />

      <View onLayout={handleArea} style={styles.collageArea}>
        <View
          pointerEvents="none"
          style={[
            styles.canvas,
            {
              left: (area.width - CANVAS_WIDTH) / 2,
              top: (area.height - CANVAS_HEIGHT) / 2,
              transform: [{ scale: canvasScale }],
            },
          ]}
        >
          {/* The coloured light behind each card, under all of them. */}
          <Fly direction={-1} progress={cards[0]}>
            <GlowRect
              blur={20}
              fill="#153678"
              height={145.675}
              opacity={0.7}
              radius={20}
              rotation={-3}
              width={273.513}
              x={43.84}
              y={35.62}
            />
          </Fly>
          <Fly direction={1} progress={cards[1]}>
            <GlowRect
              blur={20}
              fill="#352A60"
              height={182.94}
              opacity={0.7}
              radius={20}
              rotation={3}
              width={272.652}
              x={44.02}
              y={212.35 + EXTRA_GAP}
            />
          </Fly>
          <Fly direction={-1} progress={cards[2]}>
            <GlowRect
              blur={20}
              fill="#6D3F11"
              height={159.585}
              opacity={0.7}
              radius={20}
              rotation={-3}
              width={267.223}
              x={47.21}
              y={430.93 + 2 * EXTRA_GAP}
            />
          </Fly>

          <Fly direction={-1} progress={cards[0]}>
            <Placed
              height={161.133}
              left={48.85}
              rotation={-3}
              top={26.06}
              width={262.207}
            >
              <ChatCard />
            </Placed>
            <Placed
              height={45.668}
              left={44.77}
              rotation={-3}
              top={5.26}
              width={263.316}
            >
              <Tag
                background="rgba(25, 112, 253, 0.4)"
                border={colors.primaryBlue}
                emoji="⚡"
                label="Always know what to say"
              />
            </Placed>
          </Fly>

          <Fly direction={1} progress={cards[1]}>
            <Placed
              height={197.985}
              left={47.82}
              rotation={3}
              top={204.44 + EXTRA_GAP}
              width={264.226}
            >
              <StoryCard />
            </Placed>
            <Placed
              height={43.208}
              left={78.83}
              rotation={3}
              top={185.62 + EXTRA_GAP}
              width={216.38}
            >
              <Tag
                background="rgba(79, 70, 229, 0.4)"
                border={colors.indigo400}
                emoji="🔥"
                label="Make the first move"
              />
            </Placed>
          </Fly>

          <Fly direction={-1} progress={cards[2]}>
            <Placed
              height={177.564}
              left={48.89}
              rotation={-3}
              top={419.42 + 2 * EXTRA_GAP}
              width={263.156}
            >
              <PhotoCard />
            </Placed>
            <Placed
              height={45.302}
              left={47.35}
              rotation={-3}
              top={399.46 + 2 * EXTRA_GAP}
              width={256.325}
            >
              <Tag
                background="rgba(217, 119, 6, 0.4)"
                border={colors.amber500}
                emoji="😍"
                label="Turn matches into dates"
              />
            </Placed>
          </Fly>

          <Fly direction={1} progress={bubble}>
            <GlowRect
              blur={6}
              fill="#000000"
              height={54.408}
              radius={16}
              rotation={3}
              width={230.265}
              x={65.27}
              y={325.99 + EXTRA_GAP}
            />
            <Placed
              height={54.496}
              left={67.71}
              rotation={3}
              top={326.59 + EXTRA_GAP}
              width={221.127}
            >
              <AskBubble />
            </Placed>
          </Fly>
        </View>
      </View>

      <Animated.View
        pointerEvents={ctaReady ? "auto" : "none"}
        style={[styles.cta, ctaStyle]}
      >
        <ActionButton
          label="Let’s cook"
          onPress={onCook}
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

// Slides a layer in from one side, overshooting a little as the spring lands.
function Fly({
  children,
  direction,
  progress,
}: {
  children: ReactNode;
  direction: -1 | 1;
  progress: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 1.6),
    transform: [
      { translateX: (1 - progress.value) * direction * 420 },
      { rotate: `${(1 - progress.value) * direction * 8}deg` },
    ],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      {children}
    </Animated.View>
  );
}

// A rotated element inside the box Figma gives for it (the box of the rotated
// shape), centred like Figma centres it.
function Placed({
  children,
  height,
  left,
  rotation,
  top,
  width,
}: {
  children: ReactNode;
  height: number;
  left: number;
  rotation: number;
  top: number;
  width: number;
}) {
  return (
    <View
      style={[
        styles.placed,
        {
          // Extra room on every side (same centre), so a label that renders a
          // little wider than in Figma never wraps.
          height: height + 2 * PLACED_SLACK,
          left: left - PLACED_SLACK,
          top: top - PLACED_SLACK,
          width: width + 2 * PLACED_SLACK,
        },
      ]}
    >
      <View style={{ transform: [{ rotate: `${rotation}deg` }] }}>
        {children}
      </View>
    </View>
  );
}

function Tag({
  background,
  border,
  emoji,
  label,
}: {
  background: string;
  border: string;
  emoji: string;
  label: string;
}) {
  return (
    <View style={[styles.tag, { borderColor: border }]}>
      {/* Frosted glass: blur what is behind the pill, then tint it. */}
      <BlurView
        blurMethod={Platform.OS === "android" ? "dimezisBlurView" : undefined}
        intensity={TAG_BLUR_INTENSITY}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        tint="dark"
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: background }]}
      />
      <Text maxFontSizeMultiplier={1} style={styles.tagEmoji}>
        {emoji}
      </Text>
      <Text maxFontSizeMultiplier={1} style={styles.tagLabel}>
        {label}
      </Text>
    </View>
  );
}

// "Always know what to say": a short chat.
function ChatCard() {
  return (
    <View style={[styles.chatShadow, { borderRadius: 20 }]}>
      <View style={styles.chatCard}>
        <GlowEllipse
          blur={18.8528}
          fill={colors.neutral600}
          rx={34.5635}
          ry={34.3121}
          style={{ left: -31 - 2 * 18.8528, top: -23 - 2 * 18.8528 }}
        />
        <GlowEllipse
          blur={25.1371}
          fill={colors.neutral700}
          rx={39.7166}
          ry={32.1755}
          style={{ bottom: -22.74 - 2 * 25.1371, right: -29.66 - 2 * 25.1371 }}
        />
        <View style={styles.chatColumn}>
          <View style={styles.chatRow}>
            <OnlineAvatar
              dot={{ offset: 20, size: 7 }}
              size={27.26}
              source={EMMA_AVATAR}
            />
            <View style={styles.lightBubble}>
              <Text maxFontSizeMultiplier={1} style={styles.lightBubbleText}>
                you left your hoodie here
              </Text>
            </View>
          </View>
          <View style={[styles.chatRow, styles.chatRowEnd]}>
            <View style={styles.flex}>
              <View style={styles.blueBubble}>
                <GlowEllipse
                  blur={17.0357}
                  fill={colors.indigo700}
                  rx={53.8327}
                  ry={19.7614}
                  style={{
                    left: 83.22 - 2 * 17.0357,
                    top: 25.21 - 2 * 17.0357,
                  }}
                />
                <Text maxFontSizeMultiplier={1} style={styles.blueBubbleText}>
                  on purpose. he’s scouting a spot for my toothbrush
                </Text>
              </View>
            </View>
            <CroppedImage
              crop={{ height: 100, left: 0, top: 0, width: 100 }}
              height={27.257}
              radius={27.257 / 2}
              source={GUY_AVATAR}
              width={27.257}
            />
          </View>
          <View style={styles.chatRow}>
            <OnlineAvatar
              dot={{ offset: 20, size: 7 }}
              size={27.26}
              source={EMMA_AVATAR}
            />
            <TypingBubble />
          </View>
        </View>
        <Grain />
      </View>
    </View>
  );
}

// Figma's monotone noise over a whole card, photos included. iOS does not
// tile an image with resizeMode "repeat", so the tile is laid out as a grid.
const NOISE_TILE = 256 / 3;
const GRAIN_TILES = Array.from({ length: 12 }, (_, index) => index); // 4 × 3

function Grain() {
  return (
    <View pointerEvents="none" style={styles.grain}>
      {GRAIN_TILES.map((index) => (
        <Image key={index} source={NOISE} style={styles.grainTile} />
      ))}
    </View>
  );
}

// The white ". . ." bubble.
function TypingBubble() {
  return (
    <View style={styles.typingBubble}>
      <View
        style={[styles.typingDot, { backgroundColor: colors.neutral500 }]}
      />
      <View
        style={[styles.typingDot, { backgroundColor: colors.neutral600 }]}
      />
      <View
        style={[styles.typingDot, { backgroundColor: colors.neutral700 }]}
      />
    </View>
  );
}

// Bottom-to-dark fade over a photo.
function PhotoFade({
  height,
  top,
  width,
}: {
  height: number;
  top: number;
  width: number;
}) {
  const id = `photoFade${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View style={[styles.photoFade, { height, top, width }]}>
      <Svg height={height} width={width}>
        <Defs>
          <LinearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor={colors.neutral950} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.neutral950} stopOpacity={0.8} />
          </LinearGradient>
        </Defs>
        <Rect fill={`url(#${id})`} height={height} rx={15.499} width={width} />
      </Svg>
    </View>
  );
}

function PhotoFrame({
  border,
  children,
}: {
  border: string;
  children: ReactNode;
}) {
  return (
    <View style={[styles.cardShadow, { borderRadius: 23.248 }]}>
      <View style={[styles.photoCard, { borderColor: border }]}>
        <GlowEllipse
          blur={14.6099}
          fill={colors.neutral600}
          rx={54}
          ry={28}
          style={{ left: 114.22 - 2 * 14.6099, top: -14.78 - 2 * 14.6099 }}
        />
        {children}
        <Grain />
      </View>
    </View>
  );
}

// "Make the first move": a story with the user's name and progress bars.
function StoryCard() {
  return (
    <PhotoFrame border={colors.indigo600}>
      <GlowEllipse
        blur={19.4798}
        fill={colors.neutral700}
        rx={30.7781}
        ry={24.9342}
        style={{ bottom: -16.74 - 2 * 19.4798, right: 129.57 - 2 * 19.4798 }}
      />
      <View>
        <CroppedImage
          crop={{ height: 188.71, left: 0.19, top: -20.69, width: 99.91 }}
          height={168}
          radius={15.499}
          source={PARTY}
          width={238}
        />
        <PhotoFade height={104} top={64} width={238} />
        <View style={styles.storyBars}>
          <View
            style={[
              styles.storyBar,
              { backgroundColor: colors.neutral500, width: 199.223 },
            ]}
          />
          <View style={[styles.storyBar, styles.storyProgress]} />
        </View>
        <View style={styles.storyUser}>
          <CroppedImage
            crop={{ height: 140.83, left: -0.05, top: -3.76, width: 99.93 }}
            height={13.539}
            radius={13.539 / 2}
            source={STORY_AVATAR}
            width={13.539}
          />
          <Text maxFontSizeMultiplier={1} style={styles.storyName}>
            Naomiiii98
          </Text>
        </View>
      </View>
    </PhotoFrame>
  );
}

// "Turn matches into dates": a date photo.
function PhotoCard() {
  return (
    <PhotoFrame border={colors.amber400}>
      <GlowEllipse
        blur={19.4798}
        fill={colors.neutral700}
        rx={30.7781}
        ry={24.9342}
        style={{ bottom: -16.2 - 2 * 19.4798, right: 129.57 - 2 * 19.4798 }}
      />
      <View>
        <CroppedImage
          crop={{ height: 188.71, left: 0.07, top: -37.58, width: 99.91 }}
          height={147.551}
          radius={15.499}
          source={HELMETS}
          width={238}
        />
        <PhotoFade height={91.341} top={56.21} width={238} />
      </View>
    </PhotoFrame>
  );
}

// "Is this an invite or am i reading too much into it?" over the story.
function AskBubble() {
  return (
    <View style={styles.askBubble}>
      <WingrLogoMark size={29.463} />
      <Text maxFontSizeMultiplier={1} style={styles.askText}>
        Is this an invite or am i reading too much into it?
      </Text>
      <GlowEllipse
        blur={14.1881}
        fill={colors.blue600}
        rx={44.8343}
        ry={16.4582}
        style={{ left: 156.08 - 2 * 14.1881, top: 43.69 - 2 * 14.1881 }}
      />
      <View style={styles.sendWrap}>
        <View style={styles.sendButton}>
          <Plain2 color={colors.blue200} size={15.343} />
        </View>
      </View>
    </View>
  );
}

const BUBBLE_RADIUS = 13.629;

const styles = StyleSheet.create({
  askBubble: {
    alignItems: "center",
    backgroundColor: colors.blue800,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    borderTopLeftRadius: 16,
    flexDirection: "row",
    gap: 6,
    overflow: "hidden",
    padding: 6.81,
  },
  askText: {
    color: colors.blue100,
    fontFamily: fontFamilies.display,
    fontSize: 11,
    fontWeight: "600",
    // Figma's text box is 136.84; a little extra keeps "it?" on line two.
    width: 141,
  },
  blueBubble: {
    backgroundColor: colors.blue800,
    borderBottomLeftRadius: BUBBLE_RADIUS,
    borderBottomRightRadius: BUBBLE_RADIUS,
    borderTopLeftRadius: BUBBLE_RADIUS,
    overflow: "hidden",
    padding: 8.177,
  },
  blueBubbleText: {
    color: colors.white,
    fontFamily: fontFamilies.grotesk,
    fontSize: 12,
    fontWeight: "600",
  },
  canvas: {
    height: CANVAS_HEIGHT,
    position: "absolute",
    width: CANVAS_WIDTH,
  },
  cardShadow: { boxShadow: "0px 5.84px 9.74px rgba(0, 0, 0, 0.8)" },
  chatShadow: {
    boxShadow:
      "0px 7.54px 12.57px rgba(0, 0, 0, 0.8), 0px 1px 1px rgba(0, 0, 0, 0.25)",
  },
  chatCard: {
    backgroundColor: "rgba(23, 23, 23, 0.5)",
    borderColor: colors.primaryBlue,
    borderRadius: 20,
    borderWidth: 1,
    height: 148,
    overflow: "hidden",
    paddingBottom: 10.903,
    paddingHorizontal: 10.903,
    paddingTop: 20,
    width: 254.81,
  },
  chatColumn: { alignItems: "flex-end", gap: 8 },
  chatRow: {
    alignItems: "flex-start",
    alignSelf: "stretch",
    flexDirection: "row",
    gap: 6.814,
    paddingHorizontal: 5.451,
  },
  chatRowEnd: { justifyContent: "flex-end" },
  collageArea: { flex: 1, marginVertical: spacing.lg },
  cta: { paddingTop: spacing.lg },
  flex: { flex: 1 },
  grain: {
    flexDirection: "row",
    flexWrap: "wrap",
    left: 0,
    position: "absolute",
    top: 0,
    width: 4 * NOISE_TILE,
  },
  grainTile: { height: NOISE_TILE, width: NOISE_TILE },
  lightBubble: {
    backgroundColor: colors.neutral100,
    borderBottomLeftRadius: BUBBLE_RADIUS,
    borderBottomRightRadius: BUBBLE_RADIUS,
    borderTopRightRadius: BUBBLE_RADIUS,
    height: 28.62,
    justifyContent: "center",
    padding: 8.177,
  },
  lightBubbleText: {
    color: "#000000",
    fontFamily: fontFamilies.body,
    fontSize: 12,
  },
  page: {
    flex: 1,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
  },
  photoCard: {
    backgroundColor: "rgba(23, 23, 23, 0.5)",
    borderRadius: 23.25,
    borderWidth: 0.775,
    overflow: "hidden",
    padding: 8.449,
  },
  photoFade: { left: 0, position: "absolute" },
  placed: {
    alignItems: "center",
    justifyContent: "center",
    position: "absolute",
  },
  sendButton: {
    alignItems: "center",
    backgroundColor: colors.primaryBlue,
    borderRadius: 27.145 / 2,
    height: 27.145,
    justifyContent: "center",
    width: 27.145,
  },
  sendWrap: {
    alignItems: "center",
    height: 28.528,
    justifyContent: "center",
    transform: [{ rotate: "-3deg" }],
    width: 28.528,
  },
  storyBar: {
    borderRadius: 7.737,
    height: 1.934,
    left: 0,
    position: "absolute",
    top: 0,
  },
  storyBars: { left: 19.69, position: "absolute", top: 20.62 },
  storyName: {
    color: colors.neutral200,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 10,
  },
  storyProgress: { backgroundColor: colors.neutral300, width: 105.414 },
  storyUser: {
    alignItems: "center",
    flexDirection: "row",
    gap: 5.803,
    left: 19.55,
    position: "absolute",
    top: 27,
  },
  tag: {
    alignItems: "center",
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tagEmoji: {
    color: colors.white,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 16,
  },
  tagLabel: {
    color: colors.white,
    fontFamily: fontFamilies.display,
    fontSize: 18,
    fontWeight: "600",
  },
  typingBubble: {
    alignItems: "center",
    backgroundColor: colors.neutral100,
    borderBottomLeftRadius: BUBBLE_RADIUS,
    borderBottomRightRadius: BUBBLE_RADIUS,
    borderTopRightRadius: BUBBLE_RADIUS,
    flexDirection: "row",
    gap: 2.7,
    height: 28.62,
    justifyContent: "center",
    width: 34.071,
  },
  typingDot: { borderRadius: 2.044, height: 4.088, width: 4.088 },
});
