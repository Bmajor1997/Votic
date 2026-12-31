import { Ionicons } from "@expo/vector-icons";
import { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../design/Text";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";

/**
 * One calm empty state: an optional picture or icon, a short heading, one line of help, and at most one button.
 * `compact` is a single row for sections inside a page.
 */
export function EmptyState({
  icon,
  art,
  title,
  message,
  actionLabel,
  actionHint,
  on_action,
  compact = false,
  testID,
}: {
  icon?: ComponentProps<typeof Ionicons>["name"];
  art?: ReactNode;
  title: string;
  message?: string;
  actionLabel?: string;
  actionHint?: string;
  on_action?: () => void;
  compact?: boolean;
  testID?: string;
}) {
  const { theme } = useVoticTheme();
  if (compact)
    return (
      <View
        testID={testID}
        style={[s.compact, { borderColor: theme.cardBorder, backgroundColor: theme.surface }]}
      >
        {icon ? <Ionicons name={icon} size={22} color={theme.mutedText} accessible={false} /> : null}
        <View accessible style={s.grow}>
          <Text style={[s.compactTitle, { color: theme.text }]}>{title}</Text>
          {message ? <Text style={[s.message, { color: theme.mutedText }]}>{message}</Text> : null}
        </View>
        {actionLabel && on_action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            accessibilityHint={actionHint}
            onPress={on_action}
            style={s.link}
          >
            <Text style={[s.linkText, { color: theme.accentText }]}>{actionLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  return (
    <View testID={testID} style={s.full}>
      {art ??
        (icon ? (
          <View style={[s.iconCircle, { backgroundColor: theme.surfaceMuted }]}>
            <Ionicons name={icon} size={28} color={theme.mutedText} accessible={false} />
          </View>
        ) : null)}
      <Text accessibilityRole="header" style={[s.title, { color: theme.text }]}>
        {title}
      </Text>
      {message ? <Text style={[s.message, s.center, { color: theme.mutedText }]}>{message}</Text> : null}
      {actionLabel && on_action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          accessibilityHint={actionHint}
          onPress={on_action}
          style={({ pressed }) => [s.button, { backgroundColor: theme.accent, opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={[s.buttonText, { color: theme.onAccent }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1, minWidth: 0, gap: 2 },
  compact: {
    minHeight: 64,
    borderWidth: 1,
    borderRadius: radii.card,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.md,
  },
  compactTitle: { ...type.label },
  full: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl, paddingHorizontal: spacing.sm },
  iconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  title: { ...type.sectionTitle, textAlign: "center" },
  message: { ...type.body, fontSize: 15, lineHeight: 21 },
  center: { textAlign: "center" },
  link: { minHeight: controlSizes.minimumTouch, justifyContent: "center" },
  linkText: { ...type.label },
  button: {
    minHeight: controlSizes.minimumTouch,
    borderRadius: radii.md,
    paddingHorizontal: spacing.xl,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.sm,
  },
  buttonText: { ...type.label, fontSize: 16 },
});
