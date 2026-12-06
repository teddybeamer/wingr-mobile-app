import { ChatRound, HomeAngle, Play } from "@solar-icons/react-native/Linear";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import { type ComponentType, type ReactNode, useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fontFamilies, iconSizes, layout } from "../theme";
import {
  FLOATING_BAR_BOTTOM,
  FloatingBar,
  LIQUID_GLASS_AVAILABLE,
} from "./FloatingBar";

export { LIQUID_GLASS_AVAILABLE };

export type AppTab = "home" | "openers" | "replies";

// "auto": the Liquid Glass pill where the phone has it, otherwise the
// full-width bar. "glass" and "fullWidth" force one (dev UI preview).
export type TabBarLook = "auto" | "glass" | "fullWidth";

export function resolveTabBarLook(look: TabBarLook): "glass" | "fullWidth" {
  if (look !== "auto") return look;
  return LIQUID_GLASS_AVAILABLE ? "glass" : "fullWidth";
}

type TabIcon = ComponentType<{ color?: string; size?: number }>;

const TABS: { icon: TabIcon; id: AppTab; label: string }[] = [
  { icon: HomeAngle, id: "home", label: "Home" },
  { icon: Play, id: "openers", label: "Openers" },
  { icon: ChatRound, id: "replies", label: "Replies" },
];

// Same height above the bottom safe area as the Replies action bar.
export const TAB_BAR_BOTTOM = FLOATING_BAR_BOTTOM;
// Figma 6978:203: 296 wide on a 360 frame, so 32 px in from each edge.
export const TAB_BAR_SIDE_INSET = layout.pageGutter * 2;

// How far below a screen the physical bottom edge is, which is how far the
// full-width bar has to reach past the screen. Measured rather than assumed:
// in the app the SafeAreaView stops screens above the home indicator, but the
// dev UI preview runs to the edge. Attach `ref` and `onLayout` to the screen's
// root view (one without transforms).
export function useTabBarOverhang() {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const ref = useRef<View>(null);
  // Until measured: what the app's SafeAreaView leaves on iOS.
  const [overhang, setOverhang] = useState(
    Platform.OS === "ios" ? insets.bottom : 0,
  );
  const onLayout = (_event?: LayoutChangeEvent) => {
    ref.current?.measureInWindow((_x, y, _width, height) => {
      const next = Math.max(0, Math.round(windowHeight - (y + height)));
      setOverhang((current) => (current === next ? current : next));
    });
  };
  return { onLayout, overhang, ref };
}

// Bottom navigation, shown on Home and on the first two steps of each flow: a
// floating Liquid Glass pill (Figma 6978:203) on phones with Liquid Glass, and
// a full-width blurred bar (Figma 6984:415) everywhere else (older iOS,
// Android). Where it goes depends on the look: see DockedTabBar and Home.
export function TabBar({
  active,
  disabled = false,
  look = "auto",
  onSelect,
  showOpeners = true,
  style,
}: {
  active: AppTab;
  disabled?: boolean;
  look?: TabBarLook;
  onSelect: (tab: AppTab) => void;
  showOpeners?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  const tabs = showOpeners ? TABS : TABS.filter((tab) => tab.id !== "openers");
  const fullWidth = resolveTabBarLook(look) === "fullWidth";

  const row = (
    <View
      accessibilityRole="tablist"
      style={[styles.row, fullWidth && styles.rowFullWidth]}
    >
      {tabs.map(({ icon: Icon, id, label }) => {
        const selected = id === active;
        const color = selected ? colors.primaryBlue : colors.neutral300;
        return (
          <Pressable
            accessibilityLabel={label}
            accessibilityRole="tab"
            accessibilityState={{ disabled, selected }}
            disabled={disabled}
            key={id}
            onPress={() => {
              if (selected) return;
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                () => {},
              );
              onSelect(id);
            }}
            style={({ pressed }) => [
              styles.tab,
              fullWidth && styles.tabFullWidth,
              selected && styles.tabSelected,
              pressed && !selected && styles.tabPressed,
            ]}
          >
            <Icon color={color} size={iconSizes.lg} />
            <Text
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
              style={[styles.label, { color }]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  if (fullWidth) {
    // Figma 6984:415: edge to edge, a heavy blur with a faint neutral/950
    // wash, running on under the home indicator.
    return (
      <View
        style={[
          styles.fullWidth,
          {
            paddingBottom: Math.max(
              FULL_WIDTH_MIN_BOTTOM_PADDING,
              insets.bottom - FULL_WIDTH_HOME_INDICATOR_OVERLAP,
            ),
          },
          style,
        ]}
      >
        <BlurView
          blurMethod={Platform.OS === "android" ? "dimezisBlurView" : undefined}
          blurReductionFactor={1}
          intensity={80}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          tint="dark"
        />
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.fullWidthWash]}
        />
        {row}
      </View>
    );
  }

  return (
    <FloatingBar padding={BAR_PADDING} style={style}>
      {row}
    </FloatingBar>
  );
}

// Puts the tab bar at the bottom of a column layout (below a flexing
// ScrollView), where it sits on Home: the pill floats above the safe area, the
// full-width bar runs on to the bottom edge.
export function DockedTabBar({
  children,
  look = "auto",
}: {
  children: ReactNode;
  look?: TabBarLook;
}) {
  const fullWidth = resolveTabBarLook(look) === "fullWidth";
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const ref = useRef<View>(null);
  // How far the bar reaches past the screen (see useTabBarOverhang). Measured
  // on the bar itself: its bottom sits `overhang` below the screen's, so the
  // gap still left to the window's bottom edge is added on.
  const [overhang, setOverhang] = useState(
    Platform.OS === "ios" ? insets.bottom : 0,
  );
  const handleLayout = () => {
    if (!fullWidth) return;
    ref.current?.measureInWindow((_x, y, _width, height) => {
      const gap = Math.round(windowHeight - (y + height));
      if (gap === 0) return;
      setOverhang((current) => Math.max(0, current + gap));
    });
  };
  return (
    <View
      onLayout={handleLayout}
      ref={ref}
      style={fullWidth ? { marginBottom: -overhang } : styles.dock}
    >
      {children}
    </View>
  );
}

const BAR_PADDING = 4;
// Full-width bar: room below the tabs without a home indicator, and how far
// the tabs may sit into the home-indicator area (34 pt inset → 83 pt bar).
const FULL_WIDTH_MIN_BOTTOM_PADDING = 10;
const FULL_WIDTH_HOME_INDICATOR_OVERLAP = 10;

const styles = StyleSheet.create({
  dock: {
    paddingBottom: TAB_BAR_BOTTOM,
    paddingHorizontal: TAB_BAR_SIDE_INSET,
  },
  fullWidth: { overflow: "hidden", paddingTop: 14 },
  fullWidthWash: { backgroundColor: "rgba(10, 10, 10, 0.1)" },
  label: { fontFamily: fontFamilies.bodyRegular, fontSize: 12 },
  row: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  rowFullWidth: { paddingHorizontal: 16 },
  tab: {
    alignItems: "center",
    borderRadius: 28,
    gap: 4,
    paddingVertical: 5,
    width: 70,
  },
  tabFullWidth: { paddingVertical: 2 },
  tabPressed: { opacity: 0.6 },
  // blue/400 at 10 %, like the selected tab in Apple's bar.
  tabSelected: { backgroundColor: "rgba(96, 165, 250, 0.1)" },
});
