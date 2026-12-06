import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import {
  LIQUID_GLASS_AVAILABLE,
  resolveTabBarLook,
  type TabBarLook,
} from "../components/TabBar";
import { HomeScreen } from "../screens/HomeScreen";
import { colors } from "../theme";

// Without Liquid Glass in the build, "glass" shows the frosted pill.
const TAB_BAR_LOOKS: { label: string; look: "glass" | "fullWidth" }[] = [
  {
    label: LIQUID_GLASS_AVAILABLE ? "Liquid Glass" : "Glass (rebuild)",
    look: "glass",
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

  return (
    <View style={styles.fill}>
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
        tabBarLook={tabBarLook}
      />
      <View pointerEvents="box-none" style={styles.controls}>
        <View style={styles.switch}>
          {TAB_BAR_LOOKS.map(({ label, look }) => {
            const selected = look === resolveTabBarLook(tabBarLook);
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
