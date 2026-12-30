import { type ReactNode, useEffect, useId, useState } from "react";
import {
  Image,
  type ImageSourcePropType,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, {
  Defs,
  FeGaussianBlur,
  Filter,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";

import { GlowEllipse } from "../../components/GlowEllipse";
import { WingrLogoMark } from "../../components/WingrLogoMark";
import { colors, fontFamilies } from "../../theme";
import { ArrivingText } from "./effects";
import { haptics } from "./haptics";
import { type TextGradient, Typewriter } from "./Typewriter";

// Shared parts of the welcome screens (Figma "Onboarding 17dec").

// Figma ends on blue/500; blue/400 is softer on short words such as "move?".
export const TITLE_GRADIENT: TextGradient = {
  from: colors.blue100,
  to: colors.blue400,
};

const RISE_SPRING = { damping: 12, mass: 0.7, stiffness: 240 };

// Rises a little into place and fades in, with a springy landing. Nothing on
// the welcome screens scales: iOS draws scaled photos and text soft until the
// animation ends.
export function useRise(shown: boolean, instant: boolean) {
  const progress = useSharedValue(shown || instant ? 1 : 0);
  useEffect(() => {
    if (!shown) {
      progress.value = 0;
      return;
    }
    progress.value = instant ? 1 : withSpring(1, RISE_SPRING);
  }, [instant, progress, shown]);
  return useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 1.5),
    transform: [{ translateY: (1 - progress.value) * 16 }],
  }));
}

// Two-line page title, typed line by line. A line marked `gradient` uses the
// blue/100 to blue/400 fill.
export function WelcomeTitle({
  fontSize = 32,
  instant,
  lines,
  onDone,
  play,
}: {
  fontSize?: number;
  instant: boolean;
  lines: { gradient?: boolean; text: string }[];
  onDone?: () => void;
  play: boolean;
}) {
  const [current, setCurrent] = useState(0);
  return (
    <View accessibilityRole="header" style={styles.title}>
      {lines.map((line, index) => (
        <Typewriter
          align="center"
          gradient={line.gradient ? TITLE_GRADIENT : undefined}
          instant={instant}
          key={line.text}
          onDone={() => {
            if (index === lines.length - 1) onDone?.();
            else setCurrent(index + 1);
          }}
          play={play && current >= index}
          style={[styles.titleText, { fontSize }]}
          text={line.text}
        />
      ))}
    </View>
  );
}

// WiNGR talking: its logo and a grey bubble that pops in and types its text.
export function WingrBubble({
  fontSize,
  instant,
  onDone,
  play,
  text,
}: {
  fontSize: number;
  instant: boolean;
  onDone?: () => void;
  play: boolean;
  text: string;
}) {
  const popStyle = useRise(play, instant);
  useEffect(() => {
    if (play && !instant) haptics.light();
  }, [instant, play]);

  return (
    <Animated.View style={[styles.wingrRow, popStyle]}>
      <WingrLogoMark size={39} />
      <View style={styles.wingrBubble}>
        <Typewriter
          charMs={18}
          instant={instant}
          onDone={onDone}
          play={play}
          style={[styles.wingrText, { fontSize }]}
          text={text}
        />
      </View>
    </Animated.View>
  );
}

// A photo inside a fixed box, placed the way the Figma image fill is: the
// image's size and offset as percentages of the box.
export function CroppedImage({
  crop,
  height,
  radius = 0,
  source,
  width,
}: {
  crop: { height: number; left: number; top: number; width: number };
  height: number;
  radius?: number;
  source: ImageSourcePropType;
  width: number;
}) {
  return (
    <View style={{ borderRadius: radius, height, overflow: "hidden", width }}>
      <Image
        accessibilityIgnoresInvertColors
        resizeMode="stretch"
        source={source}
        style={{
          height: `${crop.height}%`,
          left: `${crop.left}%`,
          position: "absolute",
          top: `${crop.top}%`,
          width: `${crop.width}%`,
        }}
      />
    </View>
  );
}

// Round avatar with the green "online" dot at its lower right.
export function OnlineAvatar({
  crop = EMMA_AVATAR_CROP,
  dot,
  size,
  source,
}: {
  crop?: { height: number; left: number; top: number; width: number };
  dot: { offset: number; size: number };
  size: number;
  source: ImageSourcePropType;
}) {
  return (
    <View style={{ height: size, width: size }}>
      <CroppedImage
        crop={crop}
        height={size}
        radius={size / 2}
        source={source}
        width={size}
      />
      <View
        style={[
          styles.onlineDot,
          {
            borderRadius: dot.size / 2,
            height: dot.size,
            left: dot.offset,
            top: dot.offset,
            width: dot.size,
          },
        ]}
      />
    </View>
  );
}

export const EMMA_AVATAR = require("../../assets/images/redesign/welcome/emma-avatar.jpg");
export const EMMA_AVATAR_CROP = {
  height: 140.83,
  left: -0.05,
  top: -25.19,
  width: 99.93,
};

// A blurred rounded rectangle (Figma layer blur), for the coloured light behind
// the cards and the soft shadow under a bubble. `x`/`y` place the rectangle
// itself (as in Figma); the canvas around it leaves room for the blur.
export function GlowRect({
  blur,
  fill,
  height,
  opacity = 1,
  radius,
  rotation = 0,
  width,
  x,
  y,
}: {
  blur: number;
  fill: string;
  height: number;
  opacity?: number;
  radius: number;
  rotation?: number;
  width: number;
  x: number;
  y: number;
}) {
  const id = `glowrect${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const margin = blur * 3;
  const canvasWidth = width + margin * 2;
  const canvasHeight = height + margin * 2;
  return (
    <View
      pointerEvents="none"
      style={{
        height: canvasHeight,
        left: x - margin,
        position: "absolute",
        top: y - margin,
        transform: [{ rotate: `${rotation}deg` }],
        width: canvasWidth,
      }}
    >
      <Svg height={canvasHeight} width={canvasWidth}>
        <Defs>
          <Filter
            filterUnits="userSpaceOnUse"
            height={canvasHeight}
            id={id}
            primitiveUnits="userSpaceOnUse"
            width={canvasWidth}
            x={0}
            y={0}
          >
            <FeGaussianBlur stdDeviation={blur} />
          </Filter>
        </Defs>
        <Rect
          fill={fill}
          fillOpacity={opacity}
          filter={`url(#${id})`}
          height={height}
          rx={radius}
          width={width}
          x={margin}
          y={margin}
        />
      </Svg>
    </View>
  );
}

// Signal, Wi-Fi and battery, drawn from
// assets/images/redesign/welcome/status-icons.svg.
function StatusIcons() {
  const fill = colors.stone300;
  return (
    <Svg height={12} viewBox="0 0 70 12" width={70}>
      <Path
        d="M2.11719 7.5C2.70196 7.5 3.17676 8.00368 3.17676 8.625V10.875C3.17676 11.4963 2.70196 12 2.11719 12H1.05859C0.473928 11.9999 1.45508e-06 11.4962 0 10.875V8.625C0 8.00376 0.473927 7.50013 1.05859 7.5H2.11719ZM7.05859 5.25C7.64337 5.25 8.11719 5.75368 8.11719 6.375V10.875C8.11719 11.4963 7.64337 12 7.05859 12H6C5.41524 12 4.94141 11.4963 4.94141 10.875V6.375C4.94141 5.75369 5.41524 5.25001 6 5.25H7.05859ZM12 2.625C12.5848 2.62501 13.0586 3.12869 13.0586 3.75V10.875C13.0586 11.4963 12.5848 12 12 12H10.9414C10.3566 12 9.88281 11.4963 9.88281 10.875V3.75C9.88281 3.12868 10.3566 2.625 10.9414 2.625H12ZM16.9414 0C17.5261 0.000132092 18 0.503761 18 1.125V10.875C18 11.4962 17.5261 11.9999 16.9414 12H15.8828C15.298 12 14.8232 11.4963 14.8232 10.875V1.125C14.8232 0.50368 15.298 0 15.8828 0H16.9414Z"
        fill={fill}
      />
      <Path
        d="M29.6855 9.19238C31.0218 8.01196 32.9792 8.01192 34.3154 9.19238C34.3826 9.25585 34.4219 9.34583 34.4238 9.44043C34.4257 9.5351 34.3899 9.62704 34.3252 9.69336L32.2324 11.8984C32.1711 11.9633 32.0873 12 32 12C31.9129 11.9999 31.8298 11.9631 31.7686 11.8984L29.6758 9.69336C29.6111 9.62699 29.5752 9.5351 29.5771 9.44043C29.5791 9.3458 29.6183 9.25582 29.6855 9.19238ZM26.8936 6.25C29.7727 3.45271 34.2313 3.45254 37.1104 6.25C37.1753 6.31555 37.2119 6.40569 37.2129 6.5C37.2138 6.59424 37.1787 6.68502 37.1152 6.75195L35.9053 8.0293C35.7806 8.15955 35.579 8.16204 35.4512 8.03516C34.5057 7.14097 33.2754 6.64543 32 6.64551C30.7255 6.64617 29.4965 7.14155 28.5518 8.03516C28.4239 8.16207 28.2223 8.15967 28.0977 8.0293L26.8887 6.75195C26.825 6.6851 26.7892 6.59433 26.79 6.5C26.791 6.40566 26.8286 6.31554 26.8936 6.25ZM24.1006 3.31543C28.5165 -1.10519 35.4835 -1.10519 39.8994 3.31543C39.9633 3.3811 39.9995 3.47081 40 3.56445C40.0005 3.65801 39.9654 3.74804 39.9023 3.81445L38.6914 5.09082C38.5666 5.22181 38.364 5.22366 38.2373 5.09473C36.5548 3.4239 34.3215 2.49229 32 2.49219C29.6785 2.4923 27.4453 3.42389 25.7627 5.09473C25.6361 5.22376 25.4342 5.22197 25.3096 5.09082L24.0977 3.81445C24.0346 3.748 23.9995 3.65803 24 3.56445C24.0006 3.47086 24.0367 3.38104 24.1006 3.31543Z"
        fill={fill}
      />
      <Path
        d="M65.3096 0.0136719C66.6541 0.150332 67.7031 1.28635 67.7031 2.66699V9.33301C67.7031 10.7136 66.6541 11.8497 65.3096 11.9863L65.0371 12H48.667L48.3936 11.9863C47.0491 11.8496 46 10.7136 46 9.33301V2.66699C46 1.28643 47.0491 0.150438 48.3936 0.0136719L48.667 0H65.0371L65.3096 0.0136719ZM48.667 1C47.7465 1 47 1.74652 47 2.66699V9.33301C47 10.2535 47.7465 11 48.667 11H65.0371C65.9574 10.9998 66.7031 10.2533 66.7031 9.33301V2.66699C66.7031 1.74666 65.9574 1.00023 65.0371 1H48.667ZM68.6895 3.88281C69.4833 4.24152 70 5.07551 70 6C70 6.92449 69.4833 7.75848 68.6895 8.11719V3.88281Z"
        fill={fill}
        opacity={0.4}
      />
      <Rect
        fill={fill}
        height={7.76471}
        rx={1.33333}
        width={17.7573}
        x={47.973}
        y={2.11765}
      />
    </Svg>
  );
}

// The phone in "What's your move?" and "we're cooking": a dark glass card with
// a status bar, Emma's profile and the chat below it.
export function PhoneCard({
  children,
  gap,
}: {
  children: ReactNode;
  gap: number;
}) {
  return (
    <View style={styles.phoneShadow}>
      <View style={[styles.phone, { gap }]}>
        <GlowEllipse
          blur={23.7402}
          fill={colors.neutral600}
          rx={43.5237}
          ry={43.2071}
          style={{ left: -39.04 - 2 * 23.7402, top: -28.96 - 2 * 23.7402 }}
        />
        <View style={styles.statusBar}>
          <Text maxFontSizeMultiplier={1.2} style={styles.statusTime}>
            12:30
          </Text>
          <StatusIcons />
        </View>
        <View style={styles.profile}>
          <OnlineAvatar
            dot={{ offset: 46, size: 12 }}
            size={60}
            source={EMMA_AVATAR}
          />
          <Text maxFontSizeMultiplier={1.2} style={styles.profileName}>
            Emma
          </Text>
        </View>
        {children}
      </View>
    </View>
  );
}

// Emma's message in the phone. With `arriving`, the bubble shows "•••" first
// and the text fades in once `arriving.play` turns true.
export function TheirMessage({
  arriving,
  text,
}: {
  arriving?: { instant: boolean; onDone?: () => void; play: boolean };
  text: string;
}) {
  const body = (
    <Text maxFontSizeMultiplier={1.2} style={styles.theirText}>
      {text}
    </Text>
  );
  return (
    <View style={styles.theirRow}>
      <OnlineAvatar
        dot={{ offset: 20, size: 7 }}
        size={27.26}
        source={EMMA_AVATAR}
      />
      <View style={styles.theirBubble}>
        {arriving ? (
          <ArrivingText
            instant={arriving.instant}
            onDone={arriving.onDone}
            play={arriving.play}
          >
            {body}
          </ArrivingText>
        ) : (
          body
        )}
      </View>
    </View>
  );
}

// The user's own message in the phone (blue, on the right).
export function MyMessage({ text }: { text: string }) {
  return (
    <View style={styles.myRow}>
      <View style={styles.myBubble}>
        <GlowEllipse
          blur={17.0357}
          fill={colors.blue500}
          rx={53.8327}
          ry={19.7614}
          style={{ left: 83.22 - 2 * 17.0357, top: 25.21 - 2 * 17.0357 }}
        />
        <Text maxFontSizeMultiplier={1.2} style={styles.myText}>
          {text}
        </Text>
      </View>
    </View>
  );
}

// Emma's Instagram-style story (Figma b2/b3): the photo with her name and the
// progress bar at the top and the caption over a dark fade at the bottom. It
// fills the width it is given; positions are fractions of the 296 × 307 frame.
const EMMA_STORY = require("../../assets/images/redesign/welcome/emma-story.jpg");

// `compact` is for a story shown small: the caption shrinks with it.
export function StoryCard({
  caption,
  compact = false,
}: {
  caption: string;
  compact?: boolean;
}) {
  const fadeId = `storyFade${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View style={styles.story}>
      <View style={styles.storyPhoto}>
        <Image
          accessibilityIgnoresInvertColors
          resizeMode="stretch"
          source={EMMA_STORY}
          style={styles.storyImage}
        />
      </View>
      <Svg height="59.6%" style={styles.storyFade} width="100%">
        <Defs>
          <LinearGradient id={fadeId} x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#0A0A0A" stopOpacity={0} />
            <Stop offset="1" stopColor="#0A0A0A" stopOpacity={0.8} />
          </LinearGradient>
        </Defs>
        <Rect fill={`url(#${fadeId})`} height="100%" width="100%" />
      </Svg>
      <View style={styles.storyBars}>
        <View style={styles.storyTrack} />
        <View style={styles.storyProgress} />
      </View>
      <View style={styles.storyUser}>
        <CroppedImage
          crop={EMMA_AVATAR_CROP}
          height={14}
          radius={7}
          source={EMMA_AVATAR}
          width={14}
        />
        <Text maxFontSizeMultiplier={1} style={styles.storyName}>
          Emma.culate
        </Text>
      </View>
      <Text
        maxFontSizeMultiplier={compact ? 1 : 1.2}
        style={[styles.storyCaption, compact && styles.storyCaptionCompact]}
      >
        {caption}
      </Text>
    </View>
  );
}

const BUBBLE_RADIUS = 13.629;

const styles = StyleSheet.create({
  myBubble: {
    backgroundColor: colors.blue600,
    borderBottomLeftRadius: BUBBLE_RADIUS,
    borderBottomRightRadius: BUBBLE_RADIUS,
    borderTopLeftRadius: BUBBLE_RADIUS,
    overflow: "hidden",
    padding: 8.177,
  },
  myRow: {
    alignItems: "flex-end",
    paddingHorizontal: 5.451,
    paddingLeft: 40,
  },
  myText: {
    color: colors.neutral50,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 18,
  },
  onlineDot: { backgroundColor: colors.green500, position: "absolute" },
  phone: {
    backgroundColor: "rgba(23, 23, 23, 0.5)",
    borderColor: colors.primaryBlue,
    borderRadius: 25.185,
    borderWidth: 1.259,
    overflow: "hidden",
    paddingHorizontal: 13.729,
    paddingVertical: 20,
  },
  phoneShadow: {
    alignSelf: "center",
    borderRadius: 25.185,
    boxShadow: "0px 9.5px 7.9px rgba(0, 0, 0, 0.8)",
    maxWidth: 307.46,
    width: "100%",
  },
  profile: { alignItems: "center", gap: 6 },
  profileName: {
    color: colors.neutral400,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 16,
  },
  statusBar: {
    alignItems: "center",
    flexDirection: "row",
    height: 24,
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusTime: {
    color: colors.stone300,
    fontSize: 14,
    fontWeight: "500",
    letterSpacing: 0.014,
  },
  story: {
    aspectRatio: 296 / 307,
    borderRadius: 30,
    overflow: "hidden",
    width: "100%",
  },
  storyBars: {
    height: 2.423,
    left: "8.13%",
    position: "absolute",
    top: "7.89%",
    width: "83.74%",
  },
  storyCaptionCompact: { fontSize: 11, width: "80%" },
  storyCaption: {
    color: colors.white,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 20,
    left: "10.49%",
    position: "absolute",
    top: "74.25%",
    width: "68.12%",
  },
  storyFade: { bottom: 0, left: 0, position: "absolute" },
  storyImage: {
    height: "128.56%",
    left: 0,
    position: "absolute",
    top: "-2.78%",
    width: "100%",
  },
  storyName: {
    color: colors.neutral300,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 14,
  },
  storyPhoto: { ...StyleSheet.absoluteFill },
  storyProgress: {
    backgroundColor: colors.neutral300,
    borderRadius: 8,
    height: "100%",
    position: "absolute",
    width: "52.91%",
  },
  storyTrack: {
    backgroundColor: colors.neutral500,
    borderRadius: 8,
    height: "100%",
    width: "100%",
  },
  storyUser: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    left: "8.13%",
    position: "absolute",
    top: "10.26%",
  },
  theirBubble: {
    backgroundColor: colors.neutral800,
    borderBottomLeftRadius: BUBBLE_RADIUS,
    borderBottomRightRadius: BUBBLE_RADIUS,
    borderTopRightRadius: BUBBLE_RADIUS,
    flexShrink: 1,
    padding: 8.177,
  },
  theirRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 6.814,
    paddingHorizontal: 5.451,
  },
  theirText: {
    color: colors.neutral50,
    fontFamily: fontFamilies.body,
    fontSize: 18,
  },
  title: { alignItems: "stretch" },
  titleText: {
    color: colors.white,
    fontFamily: fontFamilies.display,
    fontSize: 32,
    fontWeight: "700",
  },
  wingrBubble: {
    backgroundColor: colors.neutral800,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    borderTopRightRadius: 10,
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  wingrRow: { alignItems: "flex-start", flexDirection: "row", gap: 8 },
  wingrText: {
    color: colors.white,
    fontFamily: fontFamilies.display,
    fontWeight: "700",
  },
});
