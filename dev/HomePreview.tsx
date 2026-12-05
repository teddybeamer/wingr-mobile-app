import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { HomeScreen } from "../screens/HomeScreen";
import { colors } from "../theme";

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

  return (
    <View style={styles.fill}>
      <HomeScreen
        key={replayCount}
        onAccountDeleted={async () => {}}
        onGetReplies={() => {}}
        onRevealStarted={(token) =>
          setRevealToken((current) => (current === token ? null : current))
        }
        revealToken={revealToken}
        showStartConversation={showStartConversation}
      />
      {animated ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            const next = replayCount + 1;
            setReplayCount(next);
            setRevealToken(next);
          }}
          style={styles.replay}
        >
          <Text style={styles.replayText}>Replay</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  replay: {
    alignSelf: "center",
    backgroundColor: colors.primaryBlue,
    borderRadius: 20,
    bottom: 24,
    paddingHorizontal: 16,
    paddingVertical: 8,
    position: "absolute",
  },
  replayText: { color: colors.neutral50, fontSize: 13 },
});
