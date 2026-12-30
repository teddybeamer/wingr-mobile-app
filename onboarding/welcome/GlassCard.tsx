import type { ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";

import { GlowEllipse } from "../../components/GlowEllipse";
import { colors } from "../../theme";

// The dark glass photo card of the testimonials and the paywall (Figma "onboarding
// dec 28", e and f): a blue hairline, a soft drop shadow and neutral/700 glows
// clipped inside it. It may shrink in height: give the photo inside it
// `flexShrink: 1` so the photo gives up the space and the text keeps its size.

// One of the blurred ellipses. `blur` is the SVG standard deviation (half the
// Figma blur); `at` places the ellipse itself, as in Figma, from the card's
// edges.
export type CardGlow = {
  at: { bottom?: number; left?: number; right?: number; top?: number };
  blur: number;
  rx: number;
  ry: number;
};

// Figma's glow layers, shared by the cards.
export const SMALL_GLOW = { blur: 15, rx: 27.5, ry: 16 };
export const ROUND_GLOW = { blur: 19.4798, rx: 30.7781, ry: 24.9342 };
export const WIDE_GLOW = { blur: 19.4798, rx: 49.5, ry: 25 };

export function GlassCard({
  children,
  glows,
  maxWidth,
}: {
  children: ReactNode;
  glows: CardGlow[];
  maxWidth: number;
}) {
  return (
    <View style={[styles.shadow, { maxWidth }]}>
      <View style={styles.card}>
        {glows.map((glow, index) => (
          <GlowEllipse
            blur={glow.blur}
            fill={colors.neutral700}
            key={index}
            rx={glow.rx}
            ry={glow.ry}
            style={canvasPosition(glow)}
          />
        ))}
        {children}
      </View>
    </View>
  );
}

// GlowEllipse is positioned by its canvas, which reaches 2 blurs past the
// ellipse on every side.
function canvasPosition({ at, blur }: CardGlow): ViewStyle {
  const pad = 2 * blur;
  return {
    bottom: at.bottom === undefined ? undefined : at.bottom - pad,
    left: at.left === undefined ? undefined : at.left - pad,
    right: at.right === undefined ? undefined : at.right - pad,
    top: at.top === undefined ? undefined : at.top - pad,
  };
}

const RADIUS = 23.25;

const styles = StyleSheet.create({
  card: {
    flexShrink: 1,
    backgroundColor: "rgba(23, 23, 23, 0.5)",
    borderColor: colors.blue600,
    borderRadius: RADIUS,
    borderWidth: 0.775,
    gap: 6,
    overflow: "hidden",
    padding: 8,
  },
  shadow: {
    alignSelf: "center",
    borderRadius: RADIUS,
    boxShadow: "0px 5.844px 4.87px rgba(0, 0, 0, 0.8)",
    flexShrink: 1,
    width: "100%",
  },
});
