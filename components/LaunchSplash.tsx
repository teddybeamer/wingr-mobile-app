import * as SplashScreen from "expo-splash-screen";
import { type RefObject, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  ReduceMotion,
  type SharedValue,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, G, Mask, Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { slamHaptic, tapHaptic } from "../lib/haptics";
import {
  getSplashExit,
  getSplashFlight,
  type LaunchDestination,
  SPLASH_EXIT_MS,
  SPLASH_STILL_MS,
  SPLASH_TIMEOUT_MS,
  SPLASH_TIMES,
  type SplashRect,
} from "../lib/launch-splash";
import {
  INK_DRAWINGS,
  INK_FILL,
  INK_OUTLINE,
  INK_OUTLINE_LENGTH,
  type InkStroke,
} from "../lib/splash-ink";
import { colors } from "../theme";
import { WingrLogoMark } from "./WingrLogoMark";

const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedPath = Animated.createAnimatedComponent(Path);

// The whole logo tile at splash size. Only the W shows until it takes off.
const TILE_SIZE = 290;
// Home's logo, drawn at its real size for a sharp landing.
const LANDED_SIZE = 39;
// Points per icon unit: the W's outline is 40 units in the icon and 1.17188 in
// the 30-unit logo tile, so the two drawings line up exactly.
const UNIT = ((1.17188 / 40) * TILE_SIZE) / 30;
// The icon is 716 x 585 units; the padding leaves room for the splats.
const CANVAS_PADDING = 100;
const CANVAS = {
  height: (585 + CANVAS_PADDING * 2) * UNIT,
  left: (4.5117 / 30) * TILE_SIZE - CANVAS_PADDING * UNIT,
  top: (7.0588 / 30) * TILE_SIZE - CANVAS_PADDING * UNIT,
  width: (716 + CANVAS_PADDING * 2) * UNIT,
};
const VIEW_BOX = `${-CANVAS_PADDING} ${-CANVAS_PADDING} ${716 + CANVAS_PADDING * 2} ${585 + CANVAS_PADDING * 2}`;

const TILT_DEG = -5;
// How far beside the line the blue lands, in points.
const MISPRINT = { x: 36 * UNIT, y: 28 * UNIT };
const SHAKE = 12;
const TREMBLE_MS = 110;

// Horizontal strips (icon units) and how far each one jumps on impact.
const SLICES = [
  { from: -CANVAS_PADDING, shift: -70, to: 130 },
  { from: 130, shift: 95, to: 260 },
  { from: 260, shift: -120, to: 370 },
  { from: 370, shift: 50, to: 585 + CANVAS_PADDING },
];
// Position of the strips in each of the five hard steps of the jump.
const SLICE_STEPS = [0.8, 0.13, -0.21, 0.12, 0];

const FIRST_SPLATS = [
  [-34, 60, 13],
  [-58, 96, 6],
  [-20, -18, 8],
];
const IMPACT_SPLATS = [
  [735, 170, 12],
  [762, 132, 5],
  [640, 560, 14],
  [668, 598, 7],
  [600, 590, 5],
  [300, -22, 7],
];

const drawEasing = Easing.bezierFn(0.7, 0, 0.25, 1);
const slamEasing = Easing.bezierFn(0.7, 0, 1, 0.6);
const flyEasing = Easing.bezierFn(0.6, 0, 0.15, 1);

type LaunchSplashProps = {
  // Where the app opens; null while it is still loading.
  destination: LaunchDestination | null;
  onFinish: () => void;
  // The app shows from here on, with the mark still settling on Home's logo.
  onUncover: () => void;
  // Previews only: replaces the system setting, and slows the splash down.
  reduceMotion?: boolean;
  speed?: number;
  // Home's logo, measured right before the mark flies to it.
  targetRef: RefObject<View | null>;
};

export function LaunchSplash({
  destination,
  onFinish,
  onUncover,
  reduceMotion: reduceMotionOverride,
  speed = 1,
  targetRef,
}: LaunchSplashProps) {
  const systemReduceMotion = useReducedMotion();
  const reduceMotion = reduceMotionOverride ?? systemReduceMotion;
  const containerRef = useRef<View>(null);
  const startedRef = useRef(false);
  const exitStartedRef = useRef(false);
  const [holding, setHolding] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  // Read when the exit's steps end, which is after the render that began it.
  const callbacksRef = useRef({ onFinish, onUncover });
  callbacksRef.current = { onFinish, onUncover };

  // ms since the start, stopping at SPLASH_TIMES.hold.
  const clock = useSharedValue(0);
  const tremble = useSharedValue(0);
  // The exit's steps, each 0 to 1.
  const register = useSharedValue(0);
  const fly = useSharedValue(0);
  const land = useSharedValue(0);
  const fade = useSharedValue(0);
  const still = useSharedValue(0);
  const flight = useSharedValue({ scale: 1, x: 0, y: 0 });

  // Linear timings the styles below shape. Reduce Motion is handled here, by
  // playing a different splash, so Reanimated must not skip them.
  const timing = (duration: number) => ({
    duration: duration / speed,
    easing: Easing.linear,
    reduceMotion: ReduceMotion.Never,
  });

  const handleLayout = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    SplashScreen.hide();

    const onHold = () => setHolding(true);
    if (reduceMotion) {
      still.value = withTiming(1, timing(200));
      clock.value = withTiming(1, timing(SPLASH_STILL_MS), (finished) => {
        if (finished) scheduleOnRN(onHold);
      });
      return;
    }
    tremble.value = withRepeat(
      withTiming(INK_DRAWINGS.length, timing(TREMBLE_MS * INK_DRAWINGS.length)),
      -1,
      false,
      undefined,
      ReduceMotion.Never,
    );
    clock.value = withTiming(
      SPLASH_TIMES.hold,
      timing(SPLASH_TIMES.hold),
      (finished) => {
        if (finished) scheduleOnRN(onHold);
      },
    );
  };

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), SPLASH_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(
    () => () => {
      [clock, tremble, register, fly, land, fade, still].forEach(
        cancelAnimation,
      );
    },
    [],
  );

  useAnimatedReaction(
    () => !reduceMotion && clock.value >= SPLASH_TIMES.impact,
    (hit, previous) => {
      if (hit && previous === false) scheduleOnRN(slamHaptic);
    },
  );

  const exit = getSplashExit({ destination, reduceMotion, timedOut });

  useEffect(() => {
    if (!holding || exit === "wait" || exitStartedRef.current) return;
    exitStartedRef.current = true;

    const finish = () => callbacksRef.current.onFinish();
    const uncoverAndFinish = () => {
      callbacksRef.current.onUncover();
      callbacksRef.current.onFinish();
    };
    const startFade = () => {
      fade.value = withTiming(1, timing(SPLASH_EXIT_MS.fade), (finished) => {
        if (finished) scheduleOnRN(uncoverAndFinish);
      });
    };
    const handleLanded = () => {
      tapHaptic();
      callbacksRef.current.onUncover();
      land.value = withTiming(1, timing(SPLASH_EXIT_MS.land), (finished) => {
        if (finished) scheduleOnRN(finish);
      });
    };
    const startFlight = async () => {
      const [container, target] = await Promise.all([
        measure(containerRef.current),
        measure(targetRef.current),
      ]);
      const path =
        container && target
          ? getSplashFlight({ container, markSize: TILE_SIZE, target })
          : null;
      if (!path) {
        startFade();
        return;
      }
      flight.value = path;
      fly.value = withTiming(1, timing(SPLASH_EXIT_MS.fly), (finished) => {
        if (finished) scheduleOnRN(handleLanded);
      });
    };
    const afterRegister = () => {
      if (exit === "fly") void startFlight();
      else startFade();
    };

    if (reduceMotion) {
      startFade();
      return;
    }
    register.value = withTiming(
      1,
      timing(SPLASH_EXIT_MS.register),
      (finished) => {
        if (finished) scheduleOnRN(afterRegister);
      },
    );
  }, [exit, holding]);

  // The line trembles while it is drawn and while the splash waits, and stands
  // still through the slam.
  const drawingIndex = useDerivedValue(() =>
    clock.value < SPLASH_TIMES.impact ||
    (clock.value >= SPLASH_TIMES.hold && register.value === 0)
      ? Math.floor(tremble.value) % INK_DRAWINGS.length
      : 0,
  );

  const containerStyle = useAnimatedStyle(() => ({ opacity: 1 - fade.value }));
  const backgroundStyle = useAnimatedStyle(() => ({ opacity: 1 - land.value }));

  const shakeStyle = useAnimatedStyle(() => {
    const { impact, shakeEnd } = SPLASH_TIMES;
    const p = interpolate(clock.value, [impact, shakeEnd], [0, 1], "clamp");
    const steps = [0, 0.25, 0.5, 0.75, 1];
    return {
      transform: [
        {
          translateX:
            SHAKE * interpolate(p, steps, [0, 1, -1, 0.4, 0], "clamp"),
        },
        {
          translateY:
            SHAKE * interpolate(p, steps, [0, -1, 0.6, 0.3, 0], "clamp"),
        },
      ],
    };
  });

  const flightStyle = useAnimatedStyle(() => {
    const p = flyEasing(fly.value);
    const bump = interpolate(land.value, [0, 0.35, 1], [1, 1.14, 1]);
    return {
      transform: [
        { translateX: flight.value.x * p },
        { translateY: flight.value.y * p },
        { scale: (1 + (flight.value.scale - 1) * p) * bump },
      ],
    };
  });

  // The W straightens up on its way, and gives under the slam.
  const printStyle = useAnimatedStyle(() => ({
    opacity: interpolate(fly.value, [0.45, 0.8], [1, 0], "clamp"),
    transform: [
      { rotate: `${TILT_DEG * (1 - flyEasing(fly.value))}deg` },
      {
        scale: interpolate(
          clock.value,
          [
            SPLASH_TIMES.impact - 60,
            SPLASH_TIMES.impact,
            SPLASH_TIMES.impact + 140,
          ],
          [1, 0.92, 1],
          "clamp",
        ),
      },
    ],
  }));

  const blueStyle = useAnimatedStyle(() => {
    const { impact, slamStart } = SPLASH_TIMES;
    const slam = interpolate(clock.value, [slamStart, impact], [0, 1], "clamp");
    const p = slamEasing(slam);
    const misprint = 1 - register.value * register.value;
    return {
      opacity: p,
      transform: [
        {
          translateX:
            interpolate(p, [0, 1], [120 * UNIT, MISPRINT.x]) * misprint,
        },
        {
          translateY:
            interpolate(p, [0, 1], [-90 * UNIT, MISPRINT.y]) * misprint,
        },
        { scale: interpolate(p, [0, 1], [1.5, 1]) },
      ],
    };
  });

  const isSliced = useDerivedValue(
    () =>
      clock.value >= SPLASH_TIMES.impact && clock.value < SPLASH_TIMES.slicesEnd,
  );
  const lineStyle = useAnimatedStyle(() => ({
    opacity: isSliced.value ? 0 : 1,
  }));
  const slicesStyle = useAnimatedStyle(() => ({
    opacity: isSliced.value ? 1 : 0,
  }));
  const firstSplatsStyle = useAnimatedStyle(() => ({
    opacity: clock.value >= SPLASH_TIMES.firstSplats ? 1 : 0,
  }));
  const impactSplatsStyle = useAnimatedStyle(() => ({
    opacity: clock.value >= SPLASH_TIMES.impact ? 1 : 0,
  }));

  const maskProps = useAnimatedProps(() => {
    const p = interpolate(
      clock.value,
      [SPLASH_TIMES.drawStart, SPLASH_TIMES.drawEnd],
      [0, 1],
      "clamp",
    );
    return { strokeDashoffset: INK_OUTLINE_LENGTH * (1 - drawEasing(p)) };
  });

  const cleanStyle = useAnimatedStyle(() => ({
    opacity: interpolate(fly.value, [0.3, 0.65], [0, 1], "clamp"),
  }));
  // Scaled-down drawings lose their sharpness, so the last stretch shows the
  // logo at its real size.
  const landedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(fly.value, [0.8, 1], [0, 1], "clamp"),
  }));
  const stillStyle = useAnimatedStyle(() => ({ opacity: still.value }));

  return (
    <Animated.View
      accessibilityLabel="WiNGR"
      accessibilityRole="image"
      accessible
      onLayout={handleLayout}
      ref={containerRef}
      style={[styles.container, containerStyle]}
    >
      <Animated.View style={[styles.background, backgroundStyle]} />
      {reduceMotion ? (
        <Animated.View style={stillStyle}>
          <WingrLogoMark size={120} />
        </Animated.View>
      ) : (
        <Animated.View style={shakeStyle}>
          <Animated.View style={[styles.tile, flightStyle]}>
            <Animated.View style={[styles.canvas, printStyle]}>
              <Animated.View style={[StyleSheet.absoluteFill, blueStyle]}>
                <Canvas>
                  <Path d={INK_FILL} fill={colors.primaryBlue} />
                </Canvas>
              </Animated.View>
              <Animated.View style={[StyleSheet.absoluteFill, lineStyle]}>
                <Canvas>
                  <Defs>
                    <Mask
                      height={585 + CANVAS_PADDING * 2}
                      id="launch-splash-marker"
                      maskUnits="userSpaceOnUse"
                      width={716 + CANVAS_PADDING * 2}
                      x={-CANVAS_PADDING}
                      y={-CANVAS_PADDING}
                    >
                      <AnimatedPath
                        animatedProps={maskProps}
                        d={INK_OUTLINE}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeDasharray={[
                          INK_OUTLINE_LENGTH,
                          INK_OUTLINE_LENGTH,
                        ]}
                        strokeWidth={100}
                      />
                    </Mask>
                  </Defs>
                  <G mask="url(#launch-splash-marker)">
                    {INK_DRAWINGS.map((strokes, index) => (
                      <Drawing
                        activeIndex={drawingIndex}
                        index={index}
                        key={index}
                        strokes={strokes}
                      />
                    ))}
                  </G>
                </Canvas>
              </Animated.View>
              <Animated.View style={[StyleSheet.absoluteFill, slicesStyle]}>
                {SLICES.map((slice) => (
                  <Slice clock={clock} key={slice.from} slice={slice} />
                ))}
              </Animated.View>
              <Animated.View
                style={[StyleSheet.absoluteFill, firstSplatsStyle]}
              >
                <Splats splats={FIRST_SPLATS} />
              </Animated.View>
              <Animated.View
                style={[StyleSheet.absoluteFill, impactSplatsStyle]}
              >
                <Splats splats={IMPACT_SPLATS} />
              </Animated.View>
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, cleanStyle]}>
              <WingrLogoMark size={TILE_SIZE} />
            </Animated.View>
            <Animated.View style={[styles.landed, landedStyle]}>
              <WingrLogoMark size={LANDED_SIZE} />
            </Animated.View>
          </Animated.View>
        </Animated.View>
      )}
    </Animated.View>
  );
}

function measure(view: View | null) {
  return new Promise<SplashRect | null>((resolve) => {
    if (!view) {
      resolve(null);
      return;
    }
    view.measureInWindow((x, y, width, height) =>
      resolve({ height, width, x, y }),
    );
  });
}

function Canvas({ children }: { children: React.ReactNode }) {
  return (
    <Svg height={CANVAS.height} viewBox={VIEW_BOX} width={CANVAS.width}>
      {children}
    </Svg>
  );
}

function Strokes({ strokes }: { strokes: InkStroke[] }) {
  return strokes.map(({ d, dash, width }, index) => (
    <Path
      d={d}
      fill="none"
      key={index}
      stroke={colors.neutral50}
      strokeDasharray={dash ?? undefined}
      strokeLinejoin="round"
      strokeWidth={width}
    />
  ));
}

function Drawing({
  activeIndex,
  index,
  strokes,
}: {
  activeIndex: SharedValue<number>;
  index: number;
  strokes: InkStroke[];
}) {
  const animatedProps = useAnimatedProps(() => ({
    opacity: activeIndex.value === index ? 1 : 0,
  }));
  return (
    <AnimatedG animatedProps={animatedProps}>
      <Strokes strokes={strokes} />
    </AnimatedG>
  );
}

// One strip of the finished line.
function Slice({
  clock,
  slice,
}: {
  clock: SharedValue<number>;
  slice: (typeof SLICES)[number];
}) {
  const style = useAnimatedStyle(() => {
    const { impact, slicesEnd } = SPLASH_TIMES;
    const p = interpolate(clock.value, [impact, slicesEnd], [0, 1], "clamp");
    const step = Math.min(
      SLICE_STEPS.length - 1,
      Math.floor(p * SLICE_STEPS.length),
    );
    return {
      transform: [{ translateX: slice.shift * UNIT * SLICE_STEPS[step] }],
    };
  });
  const top = (slice.from + CANVAS_PADDING) * UNIT;
  return (
    <Animated.View
      style={[
        styles.slice,
        { height: (slice.to - slice.from) * UNIT, top },
        style,
      ]}
    >
      <View style={{ marginTop: -top }}>
        <Canvas>
          <Strokes strokes={INK_DRAWINGS[0]} />
        </Canvas>
      </View>
    </Animated.View>
  );
}

function Splats({ splats }: { splats: number[][] }) {
  return (
    <Canvas>
      {splats.map(([x, y, radius]) => (
        <Circle
          cx={x}
          cy={y}
          fill={colors.neutral50}
          key={`${x}-${y}`}
          r={radius}
        />
      ))}
    </Canvas>
  );
}

const styles = StyleSheet.create({
  background: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
  },
  canvas: {
    height: CANVAS.height,
    left: CANVAS.left,
    position: "absolute",
    top: CANVAS.top,
    width: CANVAS.width,
  },
  container: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 100,
  },
  // Drawn at its real size and scaled up to the tile, which the flight then
  // scales back down.
  landed: {
    height: LANDED_SIZE,
    left: (TILE_SIZE - LANDED_SIZE) / 2,
    position: "absolute",
    top: (TILE_SIZE - LANDED_SIZE) / 2,
    transform: [{ scale: TILE_SIZE / LANDED_SIZE }],
    width: LANDED_SIZE,
  },
  slice: {
    left: 0,
    overflow: "hidden",
    position: "absolute",
    width: CANVAS.width,
  },
  tile: { height: TILE_SIZE, width: TILE_SIZE },
});
