import { ChatRound, HomeAngle, Play } from "@solar-icons/react-native/Linear";
import { requireNativeView, requireOptionalNativeModule } from "expo";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import { type ComponentType, useLayoutEffect, useRef } from "react";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fontFamilies, iconSizes } from "../theme";
import { LIQUID_GLASS_AVAILABLE, useFloatingBarBottom } from "./FloatingBar";

export type AppTab = "home" | "openers" | "replies";

type Tab = {
  icon: ComponentType<{ color?: string; size?: number }>;
  // The same Solar icon as path data, for the native bar.
  iconPaths: string[];
  id: AppTab;
  title: string;
};

const TABS: Tab[] = [
  {
    icon: HomeAngle,
    iconPaths: [
      "M2.36407 12.9579C1.98463 10.3208 1.79491 9.00229 2.33537 7.87495C2.87583 6.7476 4.02619 6.06234 6.32691 4.69181L7.71175 3.86687C9.80104 2.62229 10.8457 2 12 2C13.1543 2 14.199 2.62229 16.2882 3.86687L17.6731 4.69181C19.9738 6.06234 21.1242 6.7476 21.6646 7.87495C22.2051 9.00229 22.0154 10.3208 21.6359 12.9579L21.3572 14.8952C20.8697 18.2827 20.626 19.9764 19.451 20.9882C18.2759 22 16.5526 22 13.1061 22H10.8939C7.44737 22 5.72409 22 4.54903 20.9882C3.37396 19.9764 3.13025 18.2827 2.64284 14.8952L2.36407 12.9579Z",
      "M15 18H9",
    ],
    id: "home",
    title: "Home",
  },
  {
    icon: Play,
    iconPaths: [
      "M20.4086 9.35258C22.5305 10.5065 22.5305 13.4935 20.4086 14.6474L7.59662 21.6145C5.53435 22.736 3 21.2763 3 18.9671L3 5.0329C3 2.72368 5.53435 1.26402 7.59661 2.38548L20.4086 9.35258Z",
    ],
    id: "openers",
    title: "Openers",
  },
  {
    icon: ChatRound,
    iconPaths: [
      "M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 13.5997 2.37562 15.1116 3.04346 16.4525C3.22094 16.8088 3.28001 17.2161 3.17712 17.6006L2.58151 19.8267C2.32295 20.793 3.20701 21.677 4.17335 21.4185L6.39939 20.8229C6.78393 20.72 7.19121 20.7791 7.54753 20.9565C8.88837 21.6244 10.4003 22 12 22Z",
    ],
    id: "replies",
    title: "Replies",
  },
];

// Apple's own tab bar (modules/wingr-tab-bar): the Liquid Glass pill with the
// bubble that travels between tabs. Only where the phone has Liquid Glass and
// the build contains the module; everything else gets the full-width bar.
type SystemTabBarProps = ViewProps & {
  activeColor: string;
  activeId: AppTab;
  activeLabelColor: string;
  activeLabelFontName: string;
  inactiveColor: string;
  labelFontName: string;
  labelFontSize: number;
  onSelectTab: (event: { nativeEvent: { id: AppTab } }) => void;
  tabs: { iconPaths: string[]; id: AppTab; title: string }[];
};
const SystemTabBar: ComponentType<SystemTabBarProps> | null =
  LIQUID_GLASS_AVAILABLE && requireOptionalNativeModule("WingrTabBar")
    ? requireNativeView<SystemTabBarProps>("WingrTabBar")
    : null;
export const SYSTEM_TAB_BAR_AVAILABLE = SystemTabBar !== null;

// "auto": Apple's bar where available, otherwise the full-width bar.
// "fullWidth" forces the latter (dev UI preview).
export type TabBarLook = "auto" | "fullWidth";

// The pill's height is UIKit's own.
const SYSTEM_BAR_HEIGHT = 62;
// Labels (Figma 6982:397): Medium in neutral/300, the active tab's in Bold
// white; the active icon stays blue. UIKit looks fonts up by PostScript name.
const LABEL_FONT_POSTSCRIPT_NAME = "UncutSans-Md";
const ACTIVE_LABEL_FONT_POSTSCRIPT_NAME = "UncutSans-Bd";
const LABEL_FONT_SIZE = 12;

// Full-width bar (Figma 6984:415): the space around the tabs, and how far they
// may sit into the home-indicator area (34 pt inset → 24 pt below the tabs).
const FULL_WIDTH_TOP_PADDING = 14;
const FULL_WIDTH_MIN_BOTTOM_PADDING = 10;
const FULL_WIDTH_HOME_INDICATOR_OVERLAP = 10;
const LABEL_LINE_HEIGHT = 15;
const LABEL_MAX_SCALE = 1.2;
// 2 + icon 24 + 6 + label + 2.
const TAB_HEIGHT_WITHOUT_LABEL = 34;

function useFullWidthMetrics() {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const tabHeight =
    TAB_HEIGHT_WITHOUT_LABEL +
    Math.ceil(LABEL_LINE_HEIGHT * Math.min(fontScale, LABEL_MAX_SCALE));
  const paddingBottom = Math.max(
    FULL_WIDTH_MIN_BOTTOM_PADDING,
    insets.bottom - FULL_WIDTH_HOME_INDICATOR_OVERLAP,
  );
  return {
    height: FULL_WIDTH_TOP_PADDING + tabHeight + paddingBottom,
    paddingBottom,
    tabHeight,
  };
}

// How much of a screen's bottom the tab bar covers. On iOS the app's
// SafeAreaView ends screens above the home indicator; Android is edge to edge.
export function useTabBarSpace(look: TabBarLook = "auto") {
  const insets = useSafeAreaInsets();
  const fullWidth = useFullWidthMetrics();
  const floatingBarBottom = useFloatingBarBottom();
  const belowScreen = Platform.OS === "ios" ? insets.bottom : 0;
  const barTop =
    SystemTabBar && look === "auto"
      ? floatingBarBottom.display + SYSTEM_BAR_HEIGHT
      : fullWidth.height;
  return barTop - belowScreen;
}

// The entrance: up from below the screen, after Home's cards have started.
const ENTRANCE_DELAY_MS = 340;
const ENTRANCE_OFFSET = 140;
const ENTRANCE_SPRING = { friction: 11, tension: 150 } as const;

// The app's bottom navigation, over Home and the first two steps of each flow.
// One bar is rendered above the screens and stays mounted while they change, so
// the bubble can travel from tab to tab. Place it directly in a view that
// reaches the bottom edge of the display (padding does not matter).
export function TabBar({
  active,
  look = "auto",
  onSelect,
  revealed = true,
  showOpeners = true,
}: {
  active: AppTab;
  look?: TabBarLook;
  onSelect: (tab: AppTab) => void;
  // false keeps the bar off screen; turning true plays its entrance.
  revealed?: boolean;
  showOpeners?: boolean;
}) {
  const floatingBarBottom = useFloatingBarBottom();
  // Moves but does not fade: glass is not drawn under a transparent parent.
  const entrance = useRef(new Animated.Value(revealed ? 1 : 0)).current;

  useLayoutEffect(() => {
    if (!revealed) {
      entrance.setValue(0);
      return;
    }
    const animation = Animated.sequence([
      Animated.delay(ENTRANCE_DELAY_MS),
      Animated.spring(entrance, {
        ...ENTRANCE_SPRING,
        toValue: 1,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [entrance, revealed]);

  const tabs = showOpeners ? TABS : TABS.filter((tab) => tab.id !== "openers");
  const select = (tab: AppTab) => {
    if (tab === active) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onSelect(tab);
  };

  return (
    <Animated.View
      pointerEvents={revealed ? "box-none" : "none"}
      style={[
        styles.overlay,
        {
          transform: [
            {
              translateY: entrance.interpolate({
                inputRange: [0, 1],
                outputRange: [ENTRANCE_OFFSET, 0],
              }),
            },
          ],
        },
      ]}
    >
      {SystemTabBar && look === "auto" ? (
        <SystemTabBar
          activeColor={colors.primaryBlue}
          activeId={active}
          activeLabelColor={colors.white}
          activeLabelFontName={ACTIVE_LABEL_FONT_POSTSCRIPT_NAME}
          inactiveColor={colors.neutral300}
          labelFontName={LABEL_FONT_POSTSCRIPT_NAME}
          labelFontSize={LABEL_FONT_SIZE}
          onSelectTab={({ nativeEvent }) => select(nativeEvent.id)}
          style={{
            height: SYSTEM_BAR_HEIGHT,
            marginBottom: floatingBarBottom.display,
          }}
          tabs={tabs.map(({ iconPaths, id, title }) => ({
            iconPaths,
            id,
            title,
          }))}
        />
      ) : (
        <FullWidthTabBar active={active} onSelect={select} tabs={tabs} />
      )}
    </Animated.View>
  );
}

// Older iOS and Android (Figma 6984:415): edge to edge, a heavy blur with a
// faint neutral/950 wash, running on under the home indicator.
function FullWidthTabBar({
  active,
  onSelect,
  tabs,
}: {
  active: AppTab;
  onSelect: (tab: AppTab) => void;
  tabs: Tab[];
}) {
  const { paddingBottom, tabHeight } = useFullWidthMetrics();

  return (
    <View style={[styles.fullWidth, { paddingBottom }]}>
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
      <View accessibilityRole="tablist" style={styles.row}>
        {tabs.map(({ icon: Icon, id, title }) => {
          const selected = id === active;
          const iconColor = selected ? colors.primaryBlue : colors.neutral300;
          return (
            <Pressable
              accessibilityLabel={title}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              key={id}
              onPress={() => onSelect(id)}
              style={({ pressed }) => [
                styles.tab,
                { height: tabHeight },
                selected && styles.tabSelected,
                pressed && !selected && styles.tabPressed,
              ]}
            >
              <Icon color={iconColor} size={iconSizes.lg} />
              <Text
                maxFontSizeMultiplier={LABEL_MAX_SCALE}
                numberOfLines={1}
                style={[styles.label, selected && styles.labelSelected]}
              >
                {title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fullWidth: { overflow: "hidden", paddingTop: FULL_WIDTH_TOP_PADDING },
  fullWidthWash: { backgroundColor: "rgba(10, 10, 10, 0.1)" },
  label: {
    color: colors.neutral300,
    fontFamily: fontFamilies.body,
    fontSize: LABEL_FONT_SIZE,
    lineHeight: LABEL_LINE_HEIGHT,
  },
  labelSelected: { color: colors.white, fontFamily: fontFamilies.bodyBold },
  overlay: { bottom: 0, left: 0, position: "absolute", right: 0 },
  row: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  tab: {
    alignItems: "center",
    borderRadius: 30,
    gap: 6,
    paddingVertical: 2,
    width: 70,
  },
  tabPressed: { opacity: 0.6 },
  // blue/400 at 10 %.
  tabSelected: { backgroundColor: "rgba(96, 165, 250, 0.1)" },
});
