import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  type AppTab,
  SYSTEM_TAB_BAR_AVAILABLE,
  TabBar,
  type TabBarLook,
  useTabBarSpace,
} from "../components/TabBar";
import { HomeScreen } from "../screens/HomeScreen";
import { colors } from "../theme";

const TAB_BAR_LOOKS: { label: string; look: TabBarLook }[] = [
  {
    label: SYSTEM_TAB_BAR_AVAILABLE ? "Apple" : "Apple (rebuild)",
    look: "auto",
  },
  { label: "Fallback", look: "fullWidth" },
];

// Kept between Home previews, so the chosen look stays while browsing them.
let lastTabBarLook: TabBarLook = "auto";

export function HomePreview({
  animated = false,
  showStartConversation,
}: {
  animated?: boolean;
  showStartConversation: boolean;
}) {
  // Each replay remounts Home with a fresh token, as returning to Home does.
  const [replayCount, setReplayCount] = useState(1);
  const [revealToken, setRevealToken] = useState<number | null>(
    animated ? 1 : null,
  );
  const [tabBarLook, setTabBarLook] = useState(lastTabBarLook);
  // Tabs only move the bubble here; Home stays.
  const [activeTab, setActiveTab] = useState<AppTab>("home");
  const tabBarSpace = useTabBarSpace(tabBarLook);
  const insets = useSafeAreaInsets();
  // As the app's SafeAreaView does.
  const paddingBottom = Platform.OS === "ios" ? insets.bottom : 0;

  return (
    <View style={[styles.fill, { paddingBottom }]}>
      <HomeScreen
        key={replayCount}
        onAccountDeleted={async () => {}}
        onGetReplies={() => {}}
        onStartConversation={() => {}}
        onRevealStarted={(token) =>
          setRevealToken((current) => (current === token ? null : current))
        }
        revealToken={revealToken}
        showStartConversation={showStartConversation}
        tabBarSpace={tabBarSpace}
      />
      <TabBar
        active={activeTab}
        look={tabBarLook}
        onSelect={setActiveTab}
        revealed={revealToken === null}
        showOpeners={showStartConversation}
      />
      <View pointerEvents="box-none" style={styles.controls}>
        <View style={styles.switch}>
          {TAB_BAR_LOOKS.map(({ label, look }) => {
            const selected = look === tabBarLook;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected }}
                key={look}
                onPress={() => {
                  lastTabBarLook = look;
                  setTabBarLook(look);
                }}
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <Text style={styles.chipText}>{label}</Text>
              </Pressable>
            );
          })}
          {animated ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const next = replayCount + 1;
                setReplayCount(next);
                setRevealToken(next);
              }}
              style={[styles.chip, styles.replay]}
            >
              <Text style={styles.chipText}>Replay</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipSelected: { backgroundColor: colors.primaryBlue },
  chipText: { color: colors.neutral50, fontSize: 12 },
  // Over the gap above the Home header, clear of the tab bar.
  controls: {
    alignItems: "center",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
  fill: { flex: 1 },
  replay: { backgroundColor: colors.neutral700 },
  switch: {
    backgroundColor: "rgba(38, 38, 38, 0.9)",
    borderRadius: 18,
    flexDirection: "row",
    gap: 2,
    padding: 3,
  },
});
