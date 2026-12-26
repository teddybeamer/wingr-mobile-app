import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { spacing } from "../../theme";
import { WingrBubble } from "./parts";

// WelcomeScreen2 (Figma 7212:611): WiNGR sends four messages, each popping in
// and typing itself, then the screens move on by themselves.

const MESSAGES = [
  "look who finally showed up...",
  "we’ve got a little situation...",
  "she’s cute. she’s flirting.",
  "time to cook 🔥",
];

const NEXT_BUBBLE_MS = 140;
// Time to read the last message before moving on.
const LINGER_MS = 650;

export function SituationPage({
  active,
  instant,
  onDone,
}: {
  active: boolean;
  instant: boolean;
  onDone: () => void;
}) {
  // How many bubbles are showing (the last one may still be typing).
  const [shown, setShown] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    if (active && shown === 0) setShown(instant ? MESSAGES.length : 1);
  }, [active]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const handleTyped = (index: number) => {
    if (index < MESSAGES.length - 1) {
      if (!instant) {
        timers.current.push(
          setTimeout(() => setShown(index + 2), NEXT_BUBBLE_MS),
        );
      }
      return;
    }
    timers.current.push(setTimeout(onDone, instant ? 1800 : LINGER_MS));
  };

  return (
    <View style={styles.page}>
      <View style={styles.messages}>
        {MESSAGES.map((message, index) => (
          <WingrBubble
            fontSize={32}
            instant={instant}
            key={message}
            onDone={() => handleTyped(index)}
            play={index < shown}
            text={message}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  messages: { gap: spacing.xxl },
  page: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
});
