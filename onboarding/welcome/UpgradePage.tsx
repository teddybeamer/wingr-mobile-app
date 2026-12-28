import { ArrowRight } from "@solar-icons/react-native/Linear";
import { BlurView } from "expo-blur";
import { useEffect, useId, useRef, useState } from "react";
import {
  Image,
  type LayoutChangeEvent,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { ActionButton } from "../../components/ActionButton";
import { GlowEllipse } from "../../components/GlowEllipse";
import { WingrLogoMark } from "../../components/WingrLogoMark";
import { colors, fontFamilies, iconSizes, radii, spacing } from "../../theme";
import {
  ArrivingText,
  EmojiBurst,
  Nudge,
  ScanSweep,
  Shine,
  TypedText,
  TypingDot,
} from "./effects";
import { haptics } from "./haptics";
import {
  CroppedImage,
  GlowRect,
  OnlineAvatar,
  useRise,
  WelcomeTitle,
} from "./parts";

// WelcomeScreen1 (Figma "onboarding dec 28"): two steps on one screen.
// Step 1 (7291:510) is one big story card, "Turn any photo into an opener".
// The collage then scrolls down to step 2 (7293:763): the chat card "Always
// know what to say" and the date card "Turn matches into dates". "Let's cook"
// only appears once the date card has played out.

const STORY_PHOTO = require("../../assets/images/redesign/welcome/story-photo.jpg");
const DATE_PHOTO = require("../../assets/images/redesign/welcome/date-sunset.jpg");
const GUY_AVATAR = require("../../assets/images/redesign/welcome/guy-avatar.png");
const AMY_AVATAR = require("../../assets/images/redesign/welcome/amy-avatar.jpg");
const AMY_CROP = { height: 140.83, left: -0.43, top: -17.86, width: 99.93 };
// White grain, one dot per device pixel on a 3x screen (Figma's noise effect).
const NOISE = require("../../assets/images/redesign/welcome/noise.png");

// Both steps are drawn on the Figma frame's own coordinates (360 wide, from
// y = 112). The collage is scaled down as a whole only on short screens.
const CANVAS_WIDTH = 360;
const CANVAS_HEIGHT = 620;
const CANVAS_TOP = 112;
// Step 2 sits one canvas below step 1; scrolling moves the column up by this.
const STEP_OFFSET = CANVAS_HEIGHT;
// The clip reaches past the canvas sides so glows and shadows are not cut.
const CLIP_SIDE = 60;

const SCROLL_MS = 1000;
const SCROLL_EASING = Easing.bezier(0.65, 0, 0.35, 1);
const CARD_SPRING = { damping: 14, mass: 0.9, stiffness: 160 };
// Figma's backdrop blur of 10 px on the pills.
const TAG_BLUR_INTENSITY = 30;

// Beat timing. Step 1 counts from the end of the title, step 2 from the
// moment the scroll lands. Messages set their own pace: the next beat waits
// for a message to finish typing (`onDone`), so long texts always get time.
const STORY_TAG_MS = 180;
const STORY_BAR_MS = 250;
// The story's progress bar fills until about when the collage scrolls.
const STORY_BAR_FILL_MS = 3200;
const STORY_SCAN_MS = 350;
// From the scan ending to the ask sliding in.
const ASK_AFTER_SCAN_MS = 100;
// Time to read the ask before the scroll.
const SCROLL_AFTER_ASK_MS = 1200;
const CHAT_HOODIE_MS = 200;
const CHAT_REPLY_AFTER_MS = 150;
const CHAT_TYPING_AFTER_MS = 250;
// Her "•••" bobs this long before the date card comes up.
const DATE_CARD_AFTER_TYPING_MS = 1000;
const DATE_TAG_MS = 120;
const DATE_THEM_MS = 250;
const DATE_ME_AFTER_MS = 150;
const CTA_AFTER_ME_MS = 300;

// Beats, in order. Each element shows once `beat` reaches its number.
const BEAT = {
  storyCard: 1,
  storyTag: 2,
  storyScan: 3,
  storyAsk: 4,
  chatTag: 5,
  chatHoodie: 6,
  chatReply: 7,
  chatTyping: 8,
  dateCard: 9,
  dateTag: 10,
  dateThem: 11,
  dateMe: 12,
  done: 13,
} as const;

// What each message calls once it has played out.
type Flow = {
  askDone: () => void;
  hoodieDone: () => void;
  meDone: () => void;
  replyDone: () => void;
  scanDone: () => void;
  themDone: () => void;
};

export function UpgradePage({
  active,
  instant,
  onCook,
}: {
  active: boolean;
  instant: boolean;
  onCook: () => void;
}) {
  const [beat, setBeat] = useState(0);
  const [ctaReady, setCtaReady] = useState(false);
  const [canvasScale, setCanvasScale] = useState(1);
  const [area, setArea] = useState({
    height: CANVAS_HEIGHT,
    width: CANVAS_WIDTH,
  });
  const storyCard = useSharedValue(0);
  const storyBar = useSharedValue(0);
  const scroll = useSharedValue(0);
  const dateCard = useSharedValue(0);
  const cta = useSharedValue(0);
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
    storyCard.value = 1;
    storyBar.value = 1;
    scroll.value = 1;
    dateCard.value = 1;
    cta.value = 1;
    setBeat(BEAT.done);
    setCtaReady(true);
  };

  useEffect(() => {
    if (instant && active) showAll();
  }, [active, instant]);

  // Step 2, from the moment the scroll lands. The messages carry it on
  // through `flow` below.
  const playStepTwo = () => {
    setBeat(BEAT.chatTag);
    haptics.rigid();
    at(CHAT_HOODIE_MS, () => {
      setBeat(BEAT.chatHoodie);
      haptics.light();
    });
  };

  const showDateCard = () => {
    setBeat(BEAT.dateCard);
    dateCard.value = withSpring(1, CARD_SPRING);
    haptics.medium();
    at(DATE_TAG_MS, () => {
      setBeat(BEAT.dateTag);
      haptics.rigid();
    });
    at(DATE_THEM_MS, () => {
      setBeat(BEAT.dateThem);
      haptics.light();
    });
  };

  const scrollDown = () => {
    haptics.soft();
    scroll.value = withTiming(1, {
      duration: SCROLL_MS,
      easing: SCROLL_EASING,
    });
    at(SCROLL_MS, () => {
      haptics.light();
      playStepTwo();
    });
  };

  const flow: Flow = {
    scanDone: () =>
      at(ASK_AFTER_SCAN_MS, () => {
        setBeat(BEAT.storyAsk);
        haptics.light();
      }),
    askDone: () => at(SCROLL_AFTER_ASK_MS, scrollDown),
    hoodieDone: () =>
      at(CHAT_REPLY_AFTER_MS, () => {
        setBeat(BEAT.chatReply);
        haptics.light();
      }),
    replyDone: () =>
      at(CHAT_TYPING_AFTER_MS, () => {
        setBeat(BEAT.chatTyping);
        haptics.tick();
        at(DATE_CARD_AFTER_TYPING_MS, showDateCard);
      }),
    themDone: () =>
      at(DATE_ME_AFTER_MS, () => {
        setBeat(BEAT.dateMe);
        haptics.light();
      }),
    meDone: () => {
      haptics.success();
      at(CTA_AFTER_ME_MS, () => {
        setBeat(BEAT.done);
        cta.value = withTiming(1, { duration: 260 });
        haptics.light();
      });
      at(CTA_AFTER_ME_MS + 200, () => setCtaReady(true));
    },
  };

  // Step 1 starts when the title has typed in.
  const start = () => {
    if (instant) {
      showAll();
      return;
    }
    setBeat(BEAT.storyCard);
    storyCard.value = withSpring(1, CARD_SPRING);
    haptics.medium();
    at(STORY_TAG_MS, () => {
      setBeat(BEAT.storyTag);
      haptics.rigid();
    });
    at(STORY_BAR_MS, () => {
      storyBar.value = withTiming(1, {
        duration: STORY_BAR_FILL_MS,
        easing: Easing.linear,
      });
    });
    at(STORY_SCAN_MS, () => setBeat(BEAT.storyScan));
  };

  const handleArea = ({ nativeEvent }: LayoutChangeEvent) => {
    const { height, width } = nativeEvent.layout;
    setArea({ height, width });
    setCanvasScale(Math.min(1, height / CANVAS_HEIGHT, width / CANVAS_WIDTH));
  };

  const columnStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -scroll.value * STEP_OFFSET }],
  }));
  // Step 1 dims as it scrolls away. It moves with the column, so it is fully
  // out of view when step 2 lands. No scaling anywhere on this screen: iOS
  // draws scaled photos and text soft until the animation ends.
  const leavingStyle = useAnimatedStyle(() => ({
    opacity: 1 - scroll.value,
  }));
  // Soft edges only while the column moves.
  const edgeStyle = useAnimatedStyle(() => ({
    opacity: Math.sin(Math.PI * scroll.value),
  }));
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
        onDone={start}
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
          <View style={styles.clip}>
            <Animated.View style={[styles.column, columnStyle]}>
              <Animated.View style={[styles.step, leavingStyle]}>
                <StoryStep
                  bar={storyBar}
                  beat={beat}
                  card={storyCard}
                  flow={flow}
                  instant={instant}
                />
              </Animated.View>
              <View style={[styles.step, { top: STEP_OFFSET }]}>
                <CardsStep
                  beat={beat}
                  dateCard={dateCard}
                  flow={flow}
                  instant={instant}
                />
              </View>
            </Animated.View>
            <EdgeFade edge="top" style={edgeStyle} />
            <EdgeFade edge="bottom" style={edgeStyle} />
          </View>
        </View>
      </View>

      <Animated.View
        pointerEvents={ctaReady ? "auto" : "none"}
        style={[styles.cta, ctaStyle]}
      >
        <View>
          <ActionButton
            label="Let’s cook"
            onPress={onCook}
            size="large"
            trailing={
              <Nudge play={ctaReady && !instant}>
                <ArrowRight color={colors.neutral100} size={iconSizes.lg} />
              </Nudge>
            }
            variant="primary"
          />
          <Shine play={ctaReady && !instant} radius={radii.sm} />
        </View>
      </Animated.View>
    </View>
  );
}

// Step 1 (Figma 7291:510): the story card, "Turn any photo into an opener".
function StoryStep({
  bar,
  beat,
  card,
  flow,
  instant,
}: {
  bar: SharedValue<number>;
  beat: number;
  card: SharedValue<number>;
  flow: Flow;
  instant: boolean;
}) {
  const tagStyle = useRise(beat >= BEAT.storyTag, instant);
  const askStyle = useSlideIn(beat >= BEAT.storyAsk, instant);
  const logoStyle = useRise(beat >= BEAT.storyAsk, instant);
  const cardStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, card.value * 1.5),
    transform: [{ translateY: (1 - card.value) * 80 }],
  }));
  const barStyle = useAnimatedStyle(() => ({
    width: 133.34 * bar.value,
  }));

  return (
    <>
      <Animated.View style={[styles.storyCardBox, cardStyle]}>
        <View style={styles.photoShadow}>
          <View style={styles.photoCard}>
            <PhotoCardGlows card="story" />
            <View style={styles.storyPhoto}>
              <Image
                resizeMode="cover"
                source={STORY_PHOTO}
                style={styles.storyPhotoImage}
              />
              <ScanSweep
                height={444}
                onDone={flow.scanDone}
                play={beat >= BEAT.storyScan && !instant}
                width={296}
              />
            </View>
            <View style={styles.myRow}>
              <Animated.View style={askStyle}>
                <View style={[styles.myBubble, styles.storyAsk]}>
                  <GlowEllipse
                    blur={14.1881}
                    fill={colors.blue600}
                    rx={90}
                    ry={14}
                    style={{
                      left: 85.27 - 2 * 14.1881,
                      top: 49 - 2 * 14.1881,
                    }}
                  />
                  <TypedText
                    instant={instant}
                    onDone={flow.askDone}
                    play={beat >= BEAT.storyAsk}
                    style={styles.myText}
                    text="Is this an invite or am i reading too much into it?"
                    wrapStyle={styles.flex}
                  />
                </View>
              </Animated.View>
              <Animated.View style={logoStyle}>
                <WingrLogoMark size={29.463} />
              </Animated.View>
            </View>
            <View style={styles.storyUser}>
              <CroppedImage
                crop={AMY_CROP}
                height={14}
                radius={7}
                source={AMY_AVATAR}
                width={14}
              />
              <Text maxFontSizeMultiplier={1} style={styles.storyName}>
                amyyybeingamy
              </Text>
            </View>
            <View style={styles.storyBars}>
              <View style={[styles.storyBar, styles.storyTrack]} />
              <Animated.View
                style={[styles.storyBar, styles.storyProgress, barStyle]}
              />
            </View>
            <Grain />
            <GradientBorder
              color={colors.indigo400}
              radius={23.25}
              width={0.775}
            />
          </View>
        </View>
      </Animated.View>

      <Animated.View
        style={[styles.tagRow, { top: 136 - CANVAS_TOP }, tagStyle]}
      >
        <Tag
          background="rgba(79, 70, 229, 0.4)"
          border={colors.indigo400}
          burst={{
            emojis: ["🔥"],
            mode: "sparks",
            play: beat >= BEAT.storyTag && !instant,
          }}
          emoji="🔥"
          emojiSize={22}
          label="Turn any photo into an opener"
          labelSize={20}
          labelWidth={163}
          paddingHorizontal={10}
        />
      </Animated.View>
    </>
  );
}

// Step 2 (Figma 7293:763): "Always know what to say" and "Turn matches into
// dates". The chat card arrives with the scroll; the date card rises after it.
function CardsStep({
  beat,
  dateCard,
  flow,
  instant,
}: {
  beat: number;
  dateCard: SharedValue<number>;
  flow: Flow;
  instant: boolean;
}) {
  const chatTagStyle = useRise(beat >= BEAT.chatTag, instant);
  const hoodieStyle = useRise(beat >= BEAT.chatHoodie, instant);
  const replyStyle = useRise(beat >= BEAT.chatReply, instant);
  const typingStyle = useRise(beat >= BEAT.chatTyping, instant);
  const dateTagStyle = useRise(beat >= BEAT.dateTag, instant);
  const themStyle = useRise(beat >= BEAT.dateThem, instant);
  const meStyle = useSlideIn(beat >= BEAT.dateMe, instant);
  const dateCardStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, dateCard.value * 1.5),
    transform: [{ translateY: (1 - dateCard.value) * 100 }],
  }));

  return (
    <>
      {/* The blue light behind the chat card. */}
      <GlowRect
        blur={21.8}
        fill="#153678"
        height={158.9}
        opacity={0.7}
        radius={21.8}
        rotation={-3}
        width={298.35}
        x={35.34}
        y={219.77 - CANVAS_TOP}
      />

      <View style={[styles.chatCardBox, styles.chatShadow]}>
        <View style={styles.chatCard}>
          <GlowEllipse
            blur={23.3758}
            fill={colors.neutral600}
            rx={85.711 / 2}
            ry={85.088 / 2}
            style={{ left: -38.44 - 2 * 23.3758, top: -28.52 - 2 * 23.3758 }}
          />
          <GlowEllipse
            blur={31.1678}
            fill={colors.neutral700}
            rx={86 / 2}
            ry={70 / 2}
            style={{
              bottom: -36.07 - 2 * 31.1678,
              right: 239.7 - 2 * 31.1678,
            }}
          />
          <View style={styles.chatColumn}>
            <Animated.View style={[styles.chatRow, hoodieStyle]}>
              <OnlineAvatar
                crop={AMY_CROP}
                dot={{ offset: 24.4, size: 8.679 }}
                size={33.8}
                source={AMY_AVATAR}
              />
              <View style={[styles.theirBubble, styles.chatTheirBubble]}>
                <ArrivingText
                  instant={instant}
                  onDone={flow.hoodieDone}
                  play={beat >= BEAT.chatHoodie}
                >
                  {/* One line, as in Figma: shrink a touch rather than wrap
                      out of the fixed-height bubble. */}
                  <Text
                    adjustsFontSizeToFit
                    maxFontSizeMultiplier={1}
                    minimumFontScale={0.85}
                    numberOfLines={1}
                    style={styles.theirText}
                  >
                    you left your hoodie here
                  </Text>
                </ArrivingText>
              </View>
            </Animated.View>
            <Animated.View
              style={[styles.chatRow, styles.chatRowEnd, replyStyle]}
            >
              <View style={styles.flex}>
                <View style={styles.chatReply}>
                  <GlowEllipse
                    blur={21.1227}
                    fill={colors.indigo700}
                    rx={133.496 / 2}
                    ry={49.005 / 2}
                    style={{
                      left: 103.19 - 2 * 21.1227,
                      top: 31.26 - 2 * 21.1227,
                    }}
                  />
                  <TypedText
                    instant={instant}
                    onDone={flow.replyDone}
                    play={beat >= BEAT.chatReply}
                    style={styles.myText}
                    text="on purpose. he’s scouting a spot for my toothbrush"
                    wrapStyle={styles.flex}
                  />
                </View>
              </View>
              <Image source={GUY_AVATAR} style={styles.guyAvatar} />
            </Animated.View>
            <Animated.View style={[styles.chatRow, typingStyle]}>
              <OnlineAvatar
                crop={AMY_CROP}
                dot={{ offset: 24.4, size: 8.679 }}
                size={33.8}
                source={AMY_AVATAR}
              />
              <TypingBubble play={beat >= BEAT.chatTyping && !instant} />
            </Animated.View>
          </View>
          <Grain />
          <GradientBorder
            color={colors.primaryBlue}
            radius={24.798}
            width={1.24}
          />
        </View>
      </View>

      <Animated.View
        style={[styles.tagRow, { top: 130 - CANVAS_TOP }, chatTagStyle]}
      >
        <Tag
          background="rgba(25, 112, 253, 0.4)"
          border={colors.primaryBlue}
          borderWidth={1.091}
          burst={{
            emojis: ["⚡"],
            mode: "sparks",
            play: beat >= BEAT.chatTag && !instant,
          }}
          emoji="⚡"
          emojiSize={17.453}
          gap={4.363}
          label="Always know what to say"
          labelSize={21.816}
          paddingHorizontal={10.908}
          paddingVertical={4.363}
          radius={21.816}
          shadow={10.908}
        />
      </Animated.View>

      <Animated.View style={[styles.dateCardBox, dateCardStyle]}>
        <View style={styles.photoShadow}>
          <View style={styles.photoCard}>
            <PhotoCardGlows card="date" />
            <CroppedImage
              crop={{ height: 261.37, left: 0, top: -70.37, width: 100 }}
              height={151}
              radius={16.85}
              source={DATE_PHOTO}
              width={296}
            />
            <Animated.View style={[styles.dateThemRow, themStyle]}>
              <OnlineAvatar
                crop={AMY_CROP}
                dot={{ offset: 19.7, size: 7 }}
                size={27.26}
                source={AMY_AVATAR}
              />
              <View style={[styles.theirBubble, styles.dateTheirBubble]}>
                <ArrivingText
                  instant={instant}
                  onDone={flow.themDone}
                  play={beat >= BEAT.dateThem}
                >
                  <Text maxFontSizeMultiplier={1} style={styles.theirText}>
                    So when are we doing this again?
                  </Text>
                </ArrivingText>
              </View>
            </Animated.View>
            <View style={styles.myRow}>
              <Animated.View style={meStyle}>
                <View style={[styles.myBubble, styles.dateMe]}>
                  <TypedText
                    instant={instant}
                    onDone={flow.meDone}
                    play={beat >= BEAT.dateMe}
                    style={[styles.myText, styles.dateMeText]}
                    text="Friday. I’ve already found our next spot"
                  />
                  <GlowEllipse
                    blur={14.1881}
                    fill={colors.blue600}
                    rx={89.669 / 2}
                    ry={32.916 / 2}
                    style={{
                      left: 156.08 - 2 * 14.1881,
                      top: 43.69 - 2 * 14.1881,
                    }}
                  />
                </View>
              </Animated.View>
              <Animated.View style={meStyle}>
                <WingrLogoMark size={29.463} />
              </Animated.View>
            </View>
            <Grain />
            <GradientBorder
              color={colors.amber400}
              radius={23.25}
              width={0.775}
            />
          </View>
        </View>
      </Animated.View>

      <Animated.View
        style={[styles.tagRow, { top: 409 - CANVAS_TOP }, dateTagStyle]}
      >
        <Tag
          background="rgba(217, 119, 6, 0.4)"
          border={colors.amber500}
          borderEnd={colors.amber400}
          burst={{
            emojis: ["❤️", "😍"],
            mode: "float",
            play: beat >= BEAT.dateTag && !instant,
          }}
          emoji="😍"
          emojiSize={16}
          label="Turn matches into dates"
          labelSize={22}
        />
      </Animated.View>
    </>
  );
}

// The soft lights inside the story and date cards. They share two; the third
// sits mid-right in the story card and on the left edge in the date card.
function PhotoCardGlows({ card }: { card: "date" | "story" }) {
  return (
    <>
      {card === "story" ? (
        <GlowEllipse
          blur={15}
          fill={colors.neutral700}
          rx={27.5}
          ry={16}
          style={{ left: 239.38 - 30, top: 176.22 - 30 }}
        />
      ) : (
        <GlowEllipse
          blur={20}
          fill={colors.neutral700}
          rx={32}
          ry={17.5}
          style={{ left: -24 - 40, top: 164.22 - 40 }}
        />
      )}
      <GlowEllipse
        blur={15}
        fill={colors.neutral700}
        rx={27.5}
        ry={16}
        style={{ left: 229.38 - 30, top: -8.78 - 30 }}
      />
      <GlowEllipse
        blur={19.4798}
        fill={colors.neutral700}
        rx={61.556 / 2}
        ry={49.868 / 2}
        style={{
          bottom: -8.65 - 2 * 19.4798,
          right: -14.33 - 2 * 19.4798,
        }}
      />
    </>
  );
}

// Figma's gradient strokes, drawn inside the edge: on the cards full colour at
// the top fading out to the bottom, on the pills fading from left to right to
// 30 %. Drawn over the content so photos do not cover it.
function GradientBorder({
  color,
  direction = "down",
  radius,
  to = { color, opacity: 0 },
  width,
}: {
  color: string;
  // "down": top to bottom (the cards); "right": left to right (the pills).
  direction?: "down" | "right";
  radius: number;
  // The colour at the bottom or right end.
  to?: { color: string; opacity: number };
  width: number;
}) {
  const id = `cardStroke${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [size, setSize] = useState<{ height: number; width: number } | null>(
    null,
  );
  return (
    <View
      onLayout={({ nativeEvent }) =>
        setSize({
          height: nativeEvent.layout.height,
          width: nativeEvent.layout.width,
        })
      }
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    >
      {size ? (
        <Svg height={size.height} width={size.width}>
          <Defs>
            <LinearGradient
              id={id}
              x1="0"
              x2={direction === "right" ? "1" : "0"}
              y1="0"
              y2={direction === "right" ? "0" : "1"}
            >
              <Stop offset="0" stopColor={color} stopOpacity={1} />
              <Stop offset="1" stopColor={to.color} stopOpacity={to.opacity} />
            </LinearGradient>
          </Defs>
          <Rect
            fill="none"
            height={size.height - width}
            rx={radius - width / 2}
            stroke={`url(#${id})`}
            strokeWidth={width}
            width={size.width - width}
            x={width / 2}
            y={width / 2}
          />
        </Svg>
      ) : null}
    </View>
  );
}

// A message of mine slides in from the right, overshooting a little.
function useSlideIn(shown: boolean, instant: boolean) {
  const progress = useSharedValue(shown || instant ? 1 : 0);
  useEffect(() => {
    if (!shown) {
      progress.value = 0;
      return;
    }
    progress.value = instant ? 1 : withSpring(1, CARD_SPRING);
  }, [instant, progress, shown]);
  return useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 1.5),
    transform: [{ translateX: (1 - progress.value) * 70 }],
  }));
}

const EDGE_HEIGHT = 28;

// Black fade at the top or bottom of the collage while it scrolls.
function EdgeFade({
  edge,
  style,
}: {
  edge: "bottom" | "top";
  style: ReturnType<typeof useAnimatedStyle>;
}) {
  const id = `welcomeEdge${edge}`;
  const top = edge === "top";
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.edge, top ? { top: 0 } : { bottom: 0 }, style]}
    >
      <Svg height={EDGE_HEIGHT} width="100%">
        <Defs>
          <LinearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <Stop
              offset="0"
              stopColor={colors.background}
              stopOpacity={top ? 1 : 0}
            />
            <Stop
              offset="1"
              stopColor={colors.background}
              stopOpacity={top ? 0 : 1}
            />
          </LinearGradient>
        </Defs>
        <Rect fill={`url(#${id})`} height={EDGE_HEIGHT} width="100%" />
      </Svg>
    </Animated.View>
  );
}

function Tag({
  background,
  border,
  borderEnd = border,
  borderWidth = 1,
  burst,
  emoji,
  emojiSize,
  gap = 4,
  label,
  labelSize,
  labelWidth,
  paddingHorizontal = 8,
  paddingVertical = 4,
  radius = 20,
  shadow = 10,
}: {
  background: string;
  // The stroke's colour on the left; it fades to 30 % on the right.
  border: string;
  // The colour on the right, if it differs.
  borderEnd?: string;
  borderWidth?: number;
  // Copies of the emoji that burst out of the pill as it lands.
  burst?: { emojis: string[]; mode: "float" | "sparks"; play: boolean };
  emoji: string;
  emojiSize: number;
  gap?: number;
  label: string;
  labelSize: number;
  // Set to wrap the label, centred, onto more lines.
  labelWidth?: number;
  paddingHorizontal?: number;
  paddingVertical?: number;
  radius?: number;
  shadow?: number;
}) {
  return (
    // The shadow sits on a wrapper: the pill itself clips its blur.
    <View
      style={{
        borderRadius: radius,
        boxShadow: `0px ${shadow}px ${shadow}px rgba(0, 0, 0, 0.5)`,
      }}
    >
      {/* Behind the pill, so the particles fly out from under it. */}
      {burst ? (
        <EmojiBurst emojis={burst.emojis} mode={burst.mode} play={burst.play} />
      ) : null}
      <View
        style={[
          styles.tag,
          {
            borderRadius: radius,
            gap,
            // The stroke is drawn over the pill, inside its edge.
            paddingHorizontal: paddingHorizontal + borderWidth,
            paddingVertical: paddingVertical + borderWidth,
          },
        ]}
      >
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
        <Text
          maxFontSizeMultiplier={1}
          style={[styles.tagEmoji, { fontSize: emojiSize }]}
        >
          {emoji}
        </Text>
        <Text
          maxFontSizeMultiplier={1}
          style={[
            styles.tagLabel,
            { fontSize: labelSize },
            labelWidth === undefined
              ? null
              : { textAlign: "center", width: labelWidth },
          ]}
        >
          {label}
        </Text>
        <GradientBorder
          color={border}
          direction="right"
          radius={radius}
          to={{ color: borderEnd, opacity: 0.3 }}
          width={borderWidth}
        />
      </View>
    </View>
  );
}

// Figma's monotone noise over a whole card, photos included. iOS does not
// tile an image with resizeMode "repeat", so the tile is laid out as a grid.
const NOISE_TILE = 256 / 3;
const GRAIN_TILES = Array.from({ length: 28 }, (_, index) => index); // 4 × 7

function Grain() {
  return (
    <View pointerEvents="none" style={styles.grain}>
      {GRAIN_TILES.map((index) => (
        <Image key={index} source={NOISE} style={styles.grainTile} />
      ))}
    </View>
  );
}

// The white ". . ." bubble. Its dots bob twice, then rest, so it does not
// pull the eye from the date card coming up.
function TypingBubble({ play }: { play: boolean }) {
  return (
    <View style={styles.typingBubble}>
      {[colors.neutral500, colors.neutral600, colors.neutral700].map(
        (color, index) => (
          <TypingDot
            bobs={2}
            color={color}
            delay={index * 140}
            key={color}
            play={play}
          />
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    height: CANVAS_HEIGHT,
    position: "absolute",
    width: CANVAS_WIDTH,
  },
  chatCard: {
    backgroundColor: "rgba(23, 23, 23, 0.5)",
    borderRadius: 24.798,
    overflow: "hidden",
    paddingBottom: 13.519,
    paddingHorizontal: 13.519,
    paddingTop: 36,
  },
  chatCardBox: {
    left: 24,
    position: "absolute",
    top: 145.4 - CANVAS_TOP,
    width: 315.94,
  },
  chatColumn: { alignItems: "flex-end", gap: 20 },
  chatReply: {
    backgroundColor: colors.blue800,
    borderBottomLeftRadius: 16.898,
    borderBottomRightRadius: 16.898,
    borderTopLeftRadius: 16.898,
    flexDirection: "row",
    overflow: "hidden",
    padding: 10.139,
  },
  chatRow: {
    alignItems: "flex-start",
    alignSelf: "stretch",
    flexDirection: "row",
    gap: 8.449,
    paddingHorizontal: 6.759,
  },
  chatRowEnd: { justifyContent: "flex-end" },
  chatShadow: {
    borderRadius: 24.798,
    boxShadow:
      "0px 9.35px 15.58px rgba(0, 0, 0, 0.8), 0px 1.25px 1.25px rgba(0, 0, 0, 0.25)",
  },
  chatTheirBubble: {
    borderBottomLeftRadius: 16.898,
    borderBottomRightRadius: 16.898,
    borderTopRightRadius: 16.898,
    flexShrink: 1,
    minHeight: 35.486,
    paddingHorizontal: 10.139,
    paddingVertical: 6,
  },
  clip: {
    bottom: 0,
    left: -CLIP_SIDE,
    overflow: "hidden",
    position: "absolute",
    right: -CLIP_SIDE,
    top: 0,
  },
  collageArea: { flex: 1, marginVertical: spacing.lg },
  column: {
    height: CANVAS_HEIGHT,
    left: CLIP_SIDE,
    position: "absolute",
    top: 0,
    width: CANVAS_WIDTH,
  },
  cta: { paddingTop: spacing.lg },
  dateCardBox: {
    left: 24,
    position: "absolute",
    top: 429 - CANVAS_TOP,
    width: 312,
  },
  dateMe: { padding: 6.81 },
  dateMeText: { flex: 0, width: 214 },
  dateTheirBubble: {
    borderBottomLeftRadius: 13.629,
    borderBottomRightRadius: 13.629,
    borderTopRightRadius: 13.629,
    flex: 1,
    padding: 8.177,
  },
  dateThemRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 6.814,
    width: 233.004,
  },
  edge: {
    height: EDGE_HEIGHT,
    left: 0,
    position: "absolute",
    right: 0,
  },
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
  guyAvatar: { borderRadius: 33.796 / 2, height: 33.796, width: 33.796 },
  myBubble: {
    alignItems: "center",
    backgroundColor: colors.blue800,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    borderTopLeftRadius: 16,
    flexDirection: "row",
    overflow: "hidden",
  },
  myRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 6.81,
    justifyContent: "flex-end",
    width: 296,
  },
  myText: {
    color: colors.blue100,
    flex: 1,
    fontFamily: fontFamilies.display,
    fontSize: 18,
    fontWeight: "600",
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
    gap: 6,
    overflow: "hidden",
    padding: 8,
  },
  photoShadow: {
    borderRadius: 23.248,
    boxShadow: "0px 5.84px 9.74px rgba(0, 0, 0, 0.8)",
  },
  step: {
    height: CANVAS_HEIGHT,
    left: 0,
    position: "absolute",
    top: 0,
    width: CANVAS_WIDTH,
  },
  storyAsk: { padding: 8, width: 227.62 },
  storyBar: {
    borderRadius: 8,
    height: 2,
    left: 0,
    position: "absolute",
    top: 0,
  },
  storyBars: { left: 30, position: "absolute", top: 58.19 },
  storyCardBox: {
    left: 25,
    position: "absolute",
    top: 170.81 - CANVAS_TOP,
    width: 312,
  },
  storyName: {
    color: colors.neutral300,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 14,
  },
  storyPhoto: {
    borderRadius: 20,
    height: 444,
    overflow: "hidden",
    width: 296,
  },
  storyPhotoImage: { height: 444, width: 296 },
  storyProgress: { backgroundColor: colors.neutral300 },
  storyTrack: { backgroundColor: colors.neutral500, width: 252 },
  storyUser: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    left: 29.23,
    position: "absolute",
    top: 34.41,
  },
  tag: {
    alignItems: "center",
    flexDirection: "row",
    overflow: "hidden",
  },
  tagEmoji: {
    color: colors.white,
    fontFamily: fontFamilies.displayMedium,
  },
  tagLabel: {
    color: colors.white,
    fontFamily: fontFamilies.display,
    fontWeight: "600",
  },
  tagRow: {
    alignItems: "center",
    left: 0,
    position: "absolute",
    right: 0,
  },
  theirBubble: {
    backgroundColor: colors.neutral100,
    justifyContent: "center",
  },
  theirText: {
    color: "#000000",
    fontFamily: fontFamilies.body,
    fontSize: 18,
  },
  typingBubble: {
    alignItems: "center",
    backgroundColor: colors.neutral100,
    borderBottomLeftRadius: 16.898,
    borderBottomRightRadius: 16.898,
    borderTopRightRadius: 16.898,
    flexDirection: "row",
    gap: 3.35,
    height: 35.486,
    justifyContent: "center",
    width: 42.245,
  },
});
