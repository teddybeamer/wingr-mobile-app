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

// A pill floating over content: Apple's Liquid Glass where the phone has it,
// otherwise a frosted blur with a translucent tint and a soft shadow. Shared by
// the Replies action bar and the tab bar so they read as one family.
export function FloatingBar({
  blurIntensity = 20,
  children,
  glass = true,
  onLayout,
  padding,
  style,
  tint,
}: {
  // Frosted fallback only: how strong the blur is.
  blurIntensity?: number;
  children: ReactNode;
  // false forces the frosted pill (to compare the two in the dev preview).
  glass?: boolean;
  onLayout?: (event: LayoutChangeEvent) => void;
  padding: number;
  style?: StyleProp<ViewStyle>;
  // Frosted fallback only: the fill over the blur.
  tint: string;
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
        intensity={blurIntensity}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        tint="dark"
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: tint }]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  glass: { borderRadius: 30 },
  shell: {
    borderRadius: 30,
    elevation: 6,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOffset: { height: 4, width: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
});
