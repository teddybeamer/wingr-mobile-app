import { requireOptionalNativeModule } from "expo";
import { BlurView } from "expo-blur";
import type { ReactNode } from "react";
import {
  type LayoutChangeEvent,
  Platform,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";

// Space between the bottom safe area and a floating bar.
export const FLOATING_BAR_BOTTOM = 16;

// Apple's Liquid Glass (iOS 26+), through expo-glass-effect. It is loaded only
// when the native module is in the build, so an older dev client (or Android)
// gets the frosted pill instead of a crash.
type GlassEffect = typeof import("expo-glass-effect");
const glassEffect: GlassEffect | null =
  Platform.OS === "ios" && requireOptionalNativeModule("ExpoGlassEffect")
    ? (require("expo-glass-effect") as GlassEffect)
    : null;
const LiquidGlassView =
  glassEffect &&
  glassEffect.isGlassEffectAPIAvailable() &&
  glassEffect.isLiquidGlassAvailable()
    ? glassEffect.GlassView
    : null;
export const LIQUID_GLASS_AVAILABLE = LiquidGlassView !== null;

// Frosted fallback: a blur under a neutral/700 wash, so on the near-black
// background it reads as a raised surface (about neutral/800) rather than
// disappearing, with a faint light rim like the edge of glass.
const FROSTED_BLUR_INTENSITY = 40;
const FROSTED_TINT = "rgba(64, 64, 64, 0.55)";
const FROSTED_RIM = "rgba(255, 255, 255, 0.12)";

// A pill floating over content: Apple's Liquid Glass where the phone has it,
// otherwise a frosted pill with a soft shadow. Shared by the Replies action bar
// and the tab bar so they read as one family.
export function FloatingBar({
  children,
  glass = true,
  onLayout,
  padding,
  style,
}: {
  children: ReactNode;
  // false forces the frosted pill (to compare the two in the dev preview).
  glass?: boolean;
  onLayout?: (event: LayoutChangeEvent) => void;
  padding: number;
  style?: StyleProp<ViewStyle>;
}) {
  if (glass && LiquidGlassView) {
    return (
      // A plain wrapper takes the placement and reports the size, which the
      // screens' scroll math relies on.
      <View onLayout={onLayout} style={style}>
        <LiquidGlassView
          colorScheme="dark"
          glassEffectStyle="regular"
          isInteractive
          style={[styles.glass, { padding }]}
        >
          {children}
        </LiquidGlassView>
      </View>
    );
  }

  return (
    <View onLayout={onLayout} style={[styles.shell, { padding }, style]}>
      <BlurView
        blurMethod={Platform.OS === "android" ? "dimezisBlurView" : undefined}
        blurReductionFactor={1}
        intensity={FROSTED_BLUR_INTENSITY}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        tint="dark"
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.frostedTint]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  frostedTint: { backgroundColor: FROSTED_TINT },
  glass: { borderRadius: 30 },
  shell: {
    borderColor: FROSTED_RIM,
    borderRadius: 30,
    borderWidth: 1,
    elevation: 6,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOffset: { height: 4, width: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
});
