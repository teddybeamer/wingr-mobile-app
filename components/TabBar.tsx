import { ChatRound, HomeAngle, Play } from "@solar-icons/react-native/Linear";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import type { ComponentType, ReactNode } from "react";
import {
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fontFamilies, iconSizes, layout } from "../theme";
import { FLOATING_BAR_BOTTOM, FloatingBar } from "./FloatingBar";

export { LIQUID_GLASS_AVAILABLE } from "./FloatingBar";

export type AppTab = "home" | "openers" | "replies";

// "auto": Liquid Glass where the phone has it, otherwise the frosted pill.
// "frosted" and "fullWidth" are for comparing looks in the dev UI preview.
export type TabBarLook = "auto" | "frosted" | "fullWidth";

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

// How far the full-width bar reaches below the screen it sits in. On iOS the
// app's SafeAreaView stops every screen above the home indicator, and the bar
// runs on under it to the physical bottom edge; Android is edge to edge.
export function useTabBarOverhang() {
  const insets = useSafeAreaInsets();
  return Platform.OS === "ios" ? insets.bottom : 0;
}

// Floating bottom navigation (Figma 6978:203) in Apple's Liquid Glass. Shown
// on Home and on the first two steps of each flow.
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
  const fullWidth = look === "fullWidth";

  const row = (
    <View
      accessibilityRole="tablist"
      style={[styles.row, fullWidth && styles.rowFullWidth]}
    >
      {tabs.map(({ icon: Icon, id, label }) => {
        const selected = id === active;
        const color = selected
          ? colors.primaryBlue
          : fullWidth
            ? colors.neutral400
            : colors.neutral300;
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
              selected && !fullWidth && styles.tabSelected,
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
    // Figma 6978:332: edge to edge, a heavy blur with a faint neutral/950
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
    <FloatingBar
      blurIntensity={40}
      glass={look === "auto"}
      padding={BAR_PADDING}
      style={style}
      tint="rgba(10, 10, 10, 0.5)"
    >
      {row}
    </FloatingBar>
  );
}

// Puts the tab bar at the bottom of a column layout (below a flexing
// ScrollView), floating where it sits on Home.
export function DockedTabBar({ children }: { children: ReactNode }) {
  return <View style={styles.dock}>{children}</View>;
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
  tabPressed: { opacity: 0.6 },
  // blue/400 at 10 %, like the selected tab in Apple's bar.
  tabSelected: { backgroundColor: "rgba(96, 165, 250, 0.1)" },
});
