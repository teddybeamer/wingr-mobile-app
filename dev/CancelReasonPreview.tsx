import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { CancelReasonSheet } from "../components/CancelReasonSheet";
import { colors, typography } from "../theme";

// The question after a cancelled purchase, open on load. Answer or skip it and
// tap the button to open it again. Nothing is sent to PostHog from here.
export function CancelReasonPreview() {
  const [visible, setVisible] = useState(true);

  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: colors.background,
        flex: 1,
        justifyContent: "center",
      }}
    >
      <Pressable accessibilityRole="button" onPress={() => setVisible(true)}>
        <Text style={{ ...typography.titleSemibold16, color: colors.neutral200 }}>
          Open cancel question
        </Text>
      </Pressable>
      <CancelReasonSheet
        onSelect={() => setVisible(false)}
        onSkip={() => setVisible(false)}
        visible={visible}
      />
    </View>
  );
}
