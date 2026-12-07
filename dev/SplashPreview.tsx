import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { LaunchSplash } from "../components/LaunchSplash";
import type { LaunchDestination } from "../lib/launch-splash";
import { HomeScreen } from "../screens/HomeScreen";
import { colors } from "../theme";

const SPEEDS = [1, 0.35, 0.1];

// The launch splash over Home (or a stand-in for the other first screens).
// `loadingMs` is how long the pretend app takes to find out where it opens.
export function SplashPreview({
  destination,
  loadingMs = 300,
  reduceMotion = false,
}: {
  destination: LaunchDestination;
  loadingMs?: number;
  reduceMotion?: boolean;
}) {
  const [run, setRun] = useState(1);
  const [speed, setSpeed] = useState(1);
  const replay = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    setRun((current) => current + 1);
  };

  return (
    <View style={styles.fill}>
      <SplashRun
        destination={destination}
        key={run}
        loadingMs={loadingMs}
        reduceMotion={reduceMotion}
        speed={speed}
      />
      <View pointerEvents="box-none" style={styles.controls}>
        {SPEEDS.map((value) => (
          <Pressable
            accessibilityRole="button"
            key={value}
            onPress={() => replay(value)}
            style={[styles.chip, value === speed && styles.chipSelected]}
          >
            <Text style={styles.chipText}>Replay {value}x</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function SplashRun({
  destination,
  loadingMs,
  reduceMotion,
  speed,
}: {
  destination: LaunchDestination;
  loadingMs: number;
  reduceMotion: boolean;
  speed: number;
}) {
  const logoRef = useRef<View>(null);
  const [ready, setReady] = useState(false);
  const [uncovered, setUncovered] = useState(false);
  const [finished, setFinished] = useState(false);
  const [revealToken, setRevealToken] = useState<number | null>(1);

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), loadingMs);
    return () => clearTimeout(timer);
  }, [loadingMs]);

  return (
    <View style={styles.fill}>
      {ready && destination === "home" ? (
        <HomeScreen
          holdReveal={!uncovered}
          logoRef={logoRef}
          onAccountDeleted={async () => {}}
          onGetReplies={() => {}}
          onRevealStarted={() => setRevealToken(null)}
          revealToken={revealToken}
          showStartConversation
        />
      ) : null}
      {ready && destination === "other" ? (
        <View style={styles.other}>
          <Text style={styles.chipText}>Onboarding or paywall</Text>
        </View>
      ) : null}
      {finished ? null : (
        <LaunchSplash
          destination={ready ? destination : null}
          onFinish={() => setFinished(true)}
          onUncover={() => setUncovered(true)}
          reduceMotion={reduceMotion}
          speed={speed}
          targetRef={logoRef}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    backgroundColor: colors.neutral700,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipSelected: { backgroundColor: colors.primaryBlue },
  chipText: { color: colors.neutral50, fontSize: 12 },
  controls: {
    bottom: 40,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    left: 0,
    position: "absolute",
    right: 0,
    zIndex: 200,
  },
  fill: { backgroundColor: colors.background, flex: 1 },
  other: { alignItems: "center", flex: 1, justifyContent: "center" },
});
