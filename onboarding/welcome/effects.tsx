import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  type StyleProp,
  type TextStyle,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { colors } from "../../theme";
import { haptics } from "./haptics";
import { Typewriter } from "./Typewriter";

// Effects for welcome screen 1. None of them scale anything: iOS draws scaled
// photos and text soft until the animation ends. They only move, fade and turn.

// Runs `run` after `ms`, and forgets it if the component goes away first.
function useTimers() {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    },
    [],
  );
  return (ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms));
  };
}

// --- AI scan -----------------------------------------------------------------

const SCAN_MS = 900;
const SCAN_TICK_MS = 150;
const SCAN_TRAIL = 64;
// Where the sparkles blink up, as fractions of the photo.
const SPARKLES = [
  { size: 13, x: 0.22, y: 0.14 },
  { size: 10, x: 0.71, y: 0.27 },
  { size: 15, x: 0.42, y: 0.43 },
  { size: 11, x: 0.83, y: 0.58 },
  { size: 14, x: 0.16, y: 0.71 },
  { size: 10, x: 0.6, y: 0.86 },
];

// A glowing blue line reads the photo top to bottom, a soft trail behind it
// and sparkles blinking up where it passes. Lay it over the photo, inside its
// rounded clip. A tick plays every 150 ms, like a scanner.
export function ScanSweep({
  height,
  onDone,
  play,
  width,
}: {
  height: number;
  onDone?: () => void;
  play: boolean;
  width: number;
}) {
  const progress = useSharedValue(0);
  const at = useTimers();
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!play) return;
    progress.value = withTiming(1, {
      duration: SCAN_MS,
      easing: Easing.inOut(Easing.quad),
    });
    for (let ms = 0; ms < SCAN_MS; ms += SCAN_TICK_MS) at(ms, haptics.tick);
    at(SCAN_MS, () => onDoneRef.current?.());
  }, [play]);

  const sweepStyle = useAnimatedStyle(() => {
    const p = progress.value;
    const lineY = -4 + p * (height + 8);
    return {
      opacity: p <= 0 ? 0 : Math.min(1, p / 0.08, (1 - p) / 0.12),
      transform: [{ translateY: lineY - SCAN_TRAIL }],
    };
  });

  if (!play) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.sweep, { width }, sweepStyle]}>
        <Svg height={SCAN_TRAIL} width={width}>
          <Defs>
            <LinearGradient id="scanTrail" x1="0" x2="0" y1="0" y2="1">
              <Stop offset="0" stopColor={colors.blue500} stopOpacity={0} />
              <Stop offset="1" stopColor={colors.blue500} stopOpacity={0.32} />
            </LinearGradient>
            <LinearGradient id="scanGlow" x1="0" x2="1" y1="0" y2="0">
              <Stop offset="0" stopColor={colors.blue500} stopOpacity={0} />
              <Stop offset="0.5" stopColor={colors.blue500} stopOpacity={0.7} />
              <Stop offset="1" stopColor={colors.blue500} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect fill="url(#scanTrail)" height={SCAN_TRAIL} width={width} />
          <Rect
            fill="url(#scanGlow)"
            height={8}
            width={width}
            y={SCAN_TRAIL - 5}
          />
        </Svg>
        <Svg height={2} style={styles.scanLine} width={width}>
          <Defs>
            <LinearGradient id="scanLine" x1="0" x2="1" y1="0" y2="0">
              <Stop offset="0" stopColor={colors.blue400} stopOpacity={0} />
              <Stop offset="0.5" stopColor={colors.blue100} stopOpacity={1} />
              <Stop offset="1" stopColor={colors.blue400} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect fill="url(#scanLine)" height={2} width={width} />
        </Svg>
      </Animated.View>
      {SPARKLES.map((sparkle) => (
        <ScanSparkle
          height={height}
          key={`${sparkle.x}-${sparkle.y}`}
          progress={progress}
          size={sparkle.size}
          x={sparkle.x * width}
          y={sparkle.y * height}
        />
      ))}
    </View>
  );
}

function ScanSparkle({
  height,
  progress,
  size,
  x,
  y,
}: {
  height: number;
  progress: SharedValue<number>;
  size: number;
  x: number;
  y: number;
}) {
  const style = useAnimatedStyle(() => {
    // How far the line has gone past this sparkle.
    const passed = -4 + progress.value * (height + 8) - y;
    const opacity =
      passed < 0 ? Math.max(0, 1 + passed / 8) : Math.max(0, 1 - passed / 90);
    return {
      opacity,
      transform: [
        { translateY: -Math.max(0, passed) * 0.12 },
        { rotate: `${passed * 1.4}deg` },
      ],
    };
  });
  return (
    <Animated.Text
      maxFontSizeMultiplier={1}
      style={[
        styles.sparkle,
        {
          fontSize: size,
          left: x - size / 2,
          lineHeight: size * 1.2,
          top: y - size * 0.6,
        },
        style,
      ]}
    >
      ✦
    </Animated.Text>
  );
}

// --- Emoji burst ---------------------------------------------------------------

const BURST_MS = 720;
const BURST_COUNT = 9;

type Particle = {
  delay: number;
  drop: number;
  dx: number;
  dy: number;
  emoji: string;
  rotate: number;
  size: number;
  // Where it starts, as a fraction of the pill (-0.5 to 0.5 from its centre).
  fromX: number;
  fromY: number;
};

function makeParticles(emojis: string[], mode: "float" | "sparks") {
  return Array.from({ length: BURST_COUNT }, (_, index): Particle => {
    const r = () => Math.random();
    const size = 10 + r() * 8;
    const emoji = emojis[index % emojis.length];
    if (mode === "float") {
      return {
        delay: index * 35,
        drop: 0,
        dx: (r() - 0.5) * 44,
        dy: -(40 + r() * 50),
        emoji,
        fromX: (r() - 0.5) * 0.8,
        fromY: -0.5,
        rotate: (r() - 0.5) * 60,
        size,
      };
    }
    // Sparks fly out of the sides, mostly flat, then fall: the top of the
    // collage is right under the title, so nothing should go far up.
    const side = index % 2 === 0 ? 1 : -1;
    const angle = ((-20 + r() * 50) * Math.PI) / 180;
    const distance = 30 + r() * 50;
    return {
      delay: index * 18,
      drop: 22 + r() * 22,
      dx: side * Math.cos(angle) * distance,
      dy: -Math.sin(angle) * distance,
      emoji,
      fromX: side * 0.5,
      fromY: (r() - 0.5) * 0.5,
      rotate: side * (90 + r() * 180),
      size,
    };
  });
}

// Little copies of a pill's emoji burst out of it once, as it lands. Lay it
// over the pill. "sparks" fly out of the sides and fall; "float" rises.
export function EmojiBurst({
  emojis,
  mode,
  play,
}: {
  emojis: string[];
  mode: "float" | "sparks";
  play: boolean;
}) {
  const [particles] = useState(() => makeParticles(emojis, mode));
  const [size, setSize] = useState<{ height: number; width: number } | null>(
    null,
  );
  const at = useTimers();

  useEffect(() => {
    if (!play) return;
    at(90, haptics.tick);
    at(210, haptics.tick);
  }, [play]);

  return (
    <View
      onLayout={({ nativeEvent }) =>
        setSize({
          height: nativeEvent.layout.height,
          width: nativeEvent.layout.width,
        })
      }
      pointerEvents="none"
      style={styles.burst}
    >
      {play && size
        ? particles.map((particle, index) => (
            <BurstParticle
              key={index}
              particle={particle}
              x={particle.fromX * size.width}
              y={particle.fromY * size.height}
            />
          ))
        : null}
    </View>
  );
}

function BurstParticle({
  particle,
  x,
  y,
}: {
  particle: Particle;
  x: number;
  y: number;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(
      particle.delay,
      withTiming(1, { duration: BURST_MS, easing: Easing.linear }),
    );
    return () => cancelAnimation(t);
  }, []);
  const style = useAnimatedStyle(() => {
    const time = t.value;
    const out = 1 - (1 - time) * (1 - time);
    return {
      opacity:
        time <= 0 ? 0 : time < 0.12 ? time / 0.12 : 1 - (time - 0.12) / 0.88,
      transform: [
        { translateX: x + particle.dx * out },
        { translateY: y + particle.dy * out + particle.drop * time * time },
        { rotate: `${particle.rotate * out}deg` },
      ],
    };
  });
  return (
    <Animated.Text
      maxFontSizeMultiplier={1}
      style={[
        styles.particle,
        { fontSize: particle.size, lineHeight: particle.size * 1.25 },
        style,
      ]}
    >
      {particle.emoji}
    </Animated.Text>
  );
}

// --- Celebration -------------------------------------------------------------

// How long the celebration takes; the next beat should wait about this long.
export const CELEBRATION_MS = 1300;
const FLAME_COUNT = 16;
const FLAME_MS = 1050;

type Flame = {
  delay: number;
  dx: number;
  dy: number;
  // Where it starts, as fractions of the box (0 to 1).
  fromX: number;
  fromY: number;
  rotate: number;
  size: number;
};

// Flames start along the top and bottom edges of the bubble (and a few at its
// right end) and burst outwards, drifting up like fire. They stay close: the
// phone card clips anything that flies past its sides.
function makeFlames(): Flame[] {
  const r = () => Math.random();
  return Array.from({ length: FLAME_COUNT }, (_, index) => {
    const wave = index < FLAME_COUNT / 2 ? 0 : 1;
    const edge = index % 4;
    // Skip the avatar on the left: the bubble starts about a fifth in.
    const along = 0.22 + r() * 0.76;
    const base =
      edge === 0 || edge === 2
        ? { fromX: along, fromY: 0, dx: (r() - 0.5) * 24, dy: -(26 + r() * 34) }
        : edge === 1
          ? { fromX: along, fromY: 1, dx: (r() - 0.5) * 24, dy: 14 + r() * 18 }
          : { fromX: 0.96, fromY: r(), dx: 6 + r() * 10, dy: -(10 + r() * 24) };
    return {
      ...base,
      delay: wave * 230 + r() * 120,
      rotate: (r() - 0.5) * 50,
      size: 14 + r() * 10,
    };
  });
}

// Fire emojis burst out around a message in two waves, with a run of haptics
// that dies down, to celebrate a good reply. Lay it over the message.
export function FireCelebration({ play }: { play: boolean }) {
  const [flames] = useState(makeFlames);
  const [size, setSize] = useState<{ height: number; width: number } | null>(
    null,
  );
  const at = useTimers();

  useEffect(() => {
    if (!play) return;
    haptics.success();
    at(140, haptics.heavy);
    at(300, haptics.medium);
    at(470, haptics.rigid);
    at(640, haptics.light);
    at(820, haptics.tick);
  }, [play]);

  return (
    <View
      onLayout={({ nativeEvent }) =>
        setSize({
          height: nativeEvent.layout.height,
          width: nativeEvent.layout.width,
        })
      }
      pointerEvents="none"
      style={styles.celebration}
    >
      {play && size
        ? flames.map((flame, index) => (
            <FlameParticle
              flame={flame}
              key={index}
              x={flame.fromX * size.width}
              y={flame.fromY * size.height}
            />
          ))
        : null}
    </View>
  );
}

function FlameParticle({
  flame,
  x,
  y,
}: {
  flame: Flame;
  x: number;
  y: number;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(
      flame.delay,
      withTiming(1, { duration: FLAME_MS, easing: Easing.linear }),
    );
    return () => cancelAnimation(t);
  }, []);
  const half = flame.size / 2;
  const style = useAnimatedStyle(() => {
    const time = t.value;
    const out = 1 - (1 - time) * (1 - time) * (1 - time);
    return {
      opacity:
        time <= 0
          ? 0
          : time < 0.1
            ? time / 0.1
            : 1 - Math.max(0, time - 0.45) / 0.55,
      transform: [
        { translateX: x - half + flame.dx * out },
        // Fire rises: a little extra lift as it fades.
        { translateY: y - half + flame.dy * out - 10 * time * time },
        { rotate: `${flame.rotate * out}deg` },
      ],
    };
  });
  return (
    <Animated.Text
      maxFontSizeMultiplier={1}
      style={[
        styles.flame,
        { fontSize: flame.size, lineHeight: flame.size * 1.25 },
        style,
      ]}
    >
      🔥
    </Animated.Text>
  );
}

// --- "Let's cook" --------------------------------------------------------------

const SHINE_EVERY_MS = 2800;
// The part of each round the stripe is moving; it waits out the rest.
const SHINE_SWEEP = 0.3;
const SHINE_STRIPE = 56;
const SHINE_HEIGHT = 140;

// A white stripe glides across a button every 2.8 s. Lay it over the button.
export function Shine({ play, radius }: { play: boolean; radius: number }) {
  const t = useSharedValue(0);
  const width = useSharedValue(0);

  useEffect(() => {
    if (!play) return;
    t.value = withDelay(
      350,
      withRepeat(
        withTiming(1, { duration: SHINE_EVERY_MS, easing: Easing.linear }),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(t);
  }, [play]);

  const style = useAnimatedStyle(() => {
    const sweep = Math.min(1, t.value / SHINE_SWEEP);
    const eased = sweep * sweep * (3 - 2 * sweep);
    return {
      opacity: t.value > 0 && sweep < 1 ? 1 : 0,
      transform: [
        {
          translateX:
            -SHINE_STRIPE * 1.5 + eased * (width.value + SHINE_STRIPE * 3),
        },
        { rotate: "20deg" },
      ],
    };
  });

  if (!play) return null;
  return (
    <View
      onLayout={({ nativeEvent }) => {
        width.value = nativeEvent.layout.width;
      }}
      pointerEvents="none"
      style={[styles.shine, { borderRadius: radius }]}
    >
      <Animated.View style={[styles.shineStripe, style]}>
        <Svg height={SHINE_HEIGHT} width={SHINE_STRIPE}>
          <Defs>
            <LinearGradient id="ctaShine" x1="0" x2="1" y1="0" y2="0">
              <Stop offset="0" stopColor={colors.white} stopOpacity={0} />
              <Stop offset="0.5" stopColor={colors.white} stopOpacity={0.35} />
              <Stop offset="1" stopColor={colors.white} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect
            fill="url(#ctaShine)"
            height={SHINE_HEIGHT}
            width={SHINE_STRIPE}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

// Nudges its child 4 pt forward and back, softly, on a loop.
export function Nudge({
  children,
  play,
}: {
  children: ReactNode;
  play: boolean;
}) {
  const shift = useSharedValue(0);
  useEffect(() => {
    if (!play) return;
    const ease = Easing.inOut(Easing.quad);
    shift.value = withRepeat(
      withSequence(
        withTiming(4, { duration: 420, easing: ease }),
        withTiming(0, { duration: 420, easing: ease }),
        withTiming(0, { duration: 500 }),
      ),
      -1,
    );
    return () => {
      cancelAnimation(shift);
      shift.value = 0;
    };
  }, [play]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: shift.value }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

// --- Messages: "•••", then the text --------------------------------------------

const THEIR_DOTS_MS = 300;
const MY_DOTS_MS = 250;
const MY_CHAR_MS = 14;

// One of the three bobbing dots in a typing bubble. `bobs` limits how many
// times it bobs before it rests (-1 bobs for as long as it shows).
export function TypingDot({
  bobs = -1,
  color,
  delay,
  play,
}: {
  bobs?: number;
  color: string;
  delay: number;
  play: boolean;
}) {
  const lift = useSharedValue(0);
  useEffect(() => {
    if (!play) return;
    lift.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 260 }),
          withTiming(0, { duration: 260 }),
          withTiming(0, { duration: 220 }),
        ),
        bobs,
      ),
    );
    return () => cancelAnimation(lift);
  }, [bobs, delay, lift, play]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: -2.5 * lift.value }],
  }));
  return (
    <Animated.View
      style={[styles.typingDot, { backgroundColor: color }, style]}
    />
  );
}

function DotsOverlay({
  colors: dotColors,
  play,
  style,
}: {
  colors: string[];
  play: boolean;
  style: ReturnType<typeof useAnimatedStyle>;
}) {
  return (
    <Animated.View pointerEvents="none" style={[styles.dots, style]}>
      {dotColors.map((color, index) => (
        <TypingDot
          color={color}
          delay={index * 140}
          key={`${color}-${index}`}
          play={play}
        />
      ))}
    </Animated.View>
  );
}

const THEIR_DOT_COLORS = [
  colors.neutral500,
  colors.neutral600,
  colors.neutral700,
];
const MY_DOT_COLORS = [colors.blue100, colors.blue200, colors.blue400];

// Her message: the bubble shows "•••" at its finished size, then the text
// fades in. Put it inside the bubble in place of the text.
export function ArrivingText({
  children,
  instant,
  onDone,
  play,
}: {
  children: ReactNode;
  instant: boolean;
  onDone?: () => void;
  play: boolean;
}) {
  const text = useSharedValue(instant ? 1 : 0);
  const dots = useSharedValue(0);
  const at = useTimers();
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (instant) {
      text.value = 1;
      dots.value = 0;
      return;
    }
    if (!play) return;
    dots.value = 1;
    at(THEIR_DOTS_MS, () => {
      dots.value = withTiming(0, { duration: 120 });
      text.value = withTiming(1, { duration: 220 });
      haptics.light();
    });
    at(THEIR_DOTS_MS + 220, () => onDoneRef.current?.());
  }, [instant, play]);

  const textStyle = useAnimatedStyle(() => ({ opacity: text.value }));
  const dotsStyle = useAnimatedStyle(() => ({ opacity: dots.value }));
  return (
    <>
      <Animated.View style={textStyle}>{children}</Animated.View>
      <DotsOverlay
        colors={THEIR_DOT_COLORS}
        play={play && !instant}
        style={dotsStyle}
      />
    </>
  );
}

// My (or WiNGR's) message: "•••" for a moment, then it types itself out.
// Put it inside the bubble in place of the text; `wrapStyle` sizes the text.
export function TypedText({
  instant,
  onDone,
  play,
  style,
  text,
  wrapStyle,
}: {
  instant: boolean;
  onDone?: () => void;
  play: boolean;
  style: StyleProp<TextStyle>;
  text: string;
  wrapStyle?: StyleProp<ViewStyle>;
}) {
  const [typing, setTyping] = useState(false);
  const dots = useSharedValue(0);
  const at = useTimers();

  useEffect(() => {
    if (instant || !play) return;
    dots.value = 1;
    at(MY_DOTS_MS, () => {
      dots.value = withTiming(0, { duration: 100 });
      setTyping(true);
    });
  }, [instant, play]);

  const dotsStyle = useAnimatedStyle(() => ({ opacity: dots.value }));
  return (
    <>
      <View style={wrapStyle}>
        <Typewriter
          charMs={MY_CHAR_MS}
          instant={instant}
          onDone={instant ? undefined : onDone}
          play={instant || typing}
          style={style}
          text={text}
        />
      </View>
      <DotsOverlay
        colors={MY_DOT_COLORS}
        play={play && !instant}
        style={dotsStyle}
      />
    </>
  );
}

const styles = StyleSheet.create({
  burst: {
    alignItems: "center",
    bottom: 0,
    justifyContent: "center",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
  dots: {
    alignItems: "center",
    bottom: 0,
    flexDirection: "row",
    gap: 3.35,
    justifyContent: "center",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
  particle: { position: "absolute", textAlign: "center" },
  celebration: {
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
  flame: { left: 0, position: "absolute", textAlign: "center", top: 0 },
  scanLine: { left: 0, position: "absolute", top: SCAN_TRAIL - 1 },
  shine: {
    bottom: 0,
    left: 0,
    overflow: "hidden",
    position: "absolute",
    right: 0,
    top: 0,
  },
  shineStripe: {
    left: 0,
    position: "absolute",
    top: -SHINE_HEIGHT / 2 + 26,
  },
  sparkle: {
    color: colors.blue100,
    position: "absolute",
    textShadowColor: colors.blue500,
    textShadowOffset: { height: 0, width: 0 },
    textShadowRadius: 6,
  },
  sweep: { height: SCAN_TRAIL + 4, left: 0, position: "absolute", top: 0 },
  typingDot: { borderRadius: 2.535, height: 5.07, width: 5.07 },
});
