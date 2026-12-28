import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { spacing } from "../../theme";
import { WingrBubble } from "./parts";

// WiNGR talking on its own (Figma a / a1 and d): its messages rise in and
// type one after the other, then the page moves on by itself after `lingerMs`
// to read the last one.

const NEXT_BUBBLE_MS = 140;
// With Reduce Motion everything shows at once, so give time to read it all.
const INSTANT_LINGER_MS = 2200;

export function MessagesPage({
  active,
  instant,
  lingerMs,
  messages,
  onDone,
}: {
  active: boolean;
  instant: boolean;
  lingerMs: number;
  messages: string[];
  onDone: () => void;
}) {
  // How many bubbles are showing (the last one may still be typing).
  const [shown, setShown] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    if (active && shown === 0) setShown(instant ? messages.length : 1);
  }, [active]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const at = (ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms));
  };

  const handleTyped = (index: number) => {
    if (index < messages.length - 1) {
      if (!instant) at(NEXT_BUBBLE_MS, () => setShown(index + 2));
      return;
    }
    at(instant ? INSTANT_LINGER_MS : lingerMs, onDone);
  };

  return (
    <View style={styles.page}>
      <View style={styles.messages}>
        {messages.map((message, index) => (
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
