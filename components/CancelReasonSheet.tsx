import { Pressable, StyleSheet, Text, View } from "react-native";

import { CANCEL_REASONS, type CancelReasonId } from "../lib/paywall-cancel";
import { colors, fontFamilies, radii, spacing, typography } from "../theme";
import { FloatingSheet } from "./FloatingSheet";

const TITLE = "what stopped you?";

// One question after someone backs out of Apple's purchase sheet. One tap
// answers and closes it; "skip" and a tap outside close it without an answer.
export function CancelReasonSheet({
  onSelect,
  onSkip,
  visible,
}: {
  onSelect: (reason: CancelReasonId) => void;
  onSkip: () => void;
  visible: boolean;
}) {
  return (
    <FloatingSheet
      horizontalPadding={spacing.xxl}
      onClose={onSkip}
      title={TITLE}
      visible={visible}
    >
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.2}
        style={styles.title}
      >
        {TITLE}
      </Text>
      <View style={styles.reasons}>
        {CANCEL_REASONS.map(({ id, label }) => (
          <Pressable
            accessibilityRole="button"
            key={id}
            onPress={() => onSelect(id)}
            style={({ pressed }) => [styles.reason, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={1.2} style={styles.reasonText}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onSkip}
        style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
      >
        <Text maxFontSizeMultiplier={1.2} style={styles.skipText}>
          skip
        </Text>
      </Pressable>
    </FloatingSheet>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  reason: {
    alignItems: "center",
    backgroundColor: colors.neutral800,
    borderRadius: radii.sm,
    justifyContent: "center",
    minHeight: 52,
    padding: spacing.lg,
  },
  reasons: { gap: spacing.md },
  reasonText: {
    color: colors.white,
    fontFamily: fontFamilies.displayMedium,
    fontSize: 16,
    textAlign: "center",
  },
  skip: { alignItems: "center", justifyContent: "center", minHeight: 44 },
  skipText: { ...typography.body, color: colors.neutral400 },
  title: {
    ...typography.h1,
    color: colors.white,
    paddingVertical: spacing.md,
    textAlign: "center",
  },
});
