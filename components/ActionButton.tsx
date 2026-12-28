import type { ReactNode } from "react";
import { StyleSheet, Text, TouchableOpacity } from "react-native";

import { colors, radii, spacing, typography } from "../theme";

// Full-width button from the redesign: 12 px padding, 12 px radius, 6 px gap
// between label and icon. The height is fixed by padding and a 44 px minimum,
// so it does not change with screen width.
export function ActionButton({
  accessibilityHint,
  accessibilityLabel,
  disabled = false,
  label,
  leading,
  onPress,
  size = "default",
  trailing,
  variant,
}: {
  accessibilityHint?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  label: string;
  leading?: ReactNode;
  onPress: () => void;
  // "compact" is the 14 px label used inside the dialogs, "large" the 20 px
  // label (4 px gap to the icon) of the onboarding buttons.
  size?: "compact" | "default" | "large";
  trailing?: ReactNode;
  // "inactive" is the onboarding's Continue before an answer is picked:
  // neutral/600 at full strength. Pair it with `disabled`; it is not dimmed.
  variant: "primary" | "secondary" | "danger" | "inactive";
}) {
  const isPrimary = variant === "primary";
  const isDanger = variant === "danger";
  const isInactive = variant === "inactive";

  return (
    <TouchableOpacity
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      activeOpacity={0.85}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        size === "large" && styles.buttonLarge,
        isPrimary
          ? styles.primary
          : isDanger
            ? styles.danger
            : isInactive
              ? styles.inactive
              : styles.secondary,
        disabled && !isInactive && styles.disabled,
      ]}
    >
      {leading}
      <Text
        maxFontSizeMultiplier={1.2}
        numberOfLines={1}
        style={[
          styles.label,
          size === "compact" && styles.labelCompact,
          size === "large" && styles.labelLarge,
          isPrimary
            ? styles.labelPrimary
            : isDanger
              ? styles.labelDanger
              : isInactive
                ? styles.labelInactive
                : styles.labelSecondary,
        ]}
      >
        {label}
      </Text>
      {trailing}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    borderRadius: radii.sm,
    flexDirection: "row",
    gap: spacing.xs,
    justifyContent: "center",
    minHeight: 44,
    padding: spacing.lg,
    width: "100%",
  },
  buttonLarge: { gap: spacing.xxs },
  danger: { backgroundColor: colors.red900 },
  disabled: { opacity: 0.6 },
  inactive: { backgroundColor: colors.neutral600 },
  label: { ...typography.titleSemibold16, flexShrink: 1 },
  labelCompact: { ...typography.buttonLabel14 },
  labelLarge: { ...typography.buttonLabel20 },
  labelDanger: { color: colors.red100 },
  labelInactive: { color: colors.neutral100 },
  labelPrimary: { color: colors.neutral50 },
  labelSecondary: { color: colors.neutral200 },
  primary: { backgroundColor: colors.primaryBlue },
  secondary: { backgroundColor: colors.neutral700 },
});
