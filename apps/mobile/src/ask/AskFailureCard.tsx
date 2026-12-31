import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../design/Text";
import { useAccessibilityPreferences } from "../accessibility/AccessibilityProvider";
import { controlSizes, radii, spacing, typography } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";
import { ask_text } from "./askText";

const PROBLEM = "#DC2626";

/** Says why there is no answer, with a button that asks again. The question itself stays above it. */
export function AskFailureCard({
  message,
  on_retry,
  summary = false,
  retrying = false,
  disabled = false,
}: {
  message: string;
  /** Left out when asking again can't help. */
  on_retry?: () => void;
  /** What failed was a summary of the conversation, not a question. */
  summary?: boolean;
  retrying?: boolean;
  disabled?: boolean;
}) {
  const { theme } = useVoticTheme();
  const text = ask_text(useAccessibilityPreferences().textSize);
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[s.card, { borderColor: PROBLEM, backgroundColor: theme.surface }]}
    >
      {message ? (
        <View style={s.message}>
          <Ionicons accessible={false} name="alert-circle-outline" size={22} color={PROBLEM} />
          <Text style={[text.support, s.words, { color: theme.text }]}>{message}</Text>
        </View>
      ) : null}
      {on_retry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Try again"
          accessibilityHint={summary ? "Summarizes the conversation again" : "Asks the same question again"}
          accessibilityState={{ busy: retrying, disabled }}
          disabled={disabled}
          onPress={on_retry}
          style={({ pressed }) => [
            s.retry,
            { backgroundColor: theme.accent, opacity: disabled ? 0.55 : pressed ? 0.8 : 1 },
          ]}
        >
          {retrying ? (
            <ActivityIndicator size="small" color={theme.onAccent} />
          ) : (
            <Ionicons accessible={false} name="refresh" size={18} color={theme.onAccent} />
          )}
          <Text style={[s.retryText, { color: theme.onAccent }]}>
            {retrying ? "Trying again…" : "Try again"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radii.md, padding: spacing.md, gap: spacing.md },
  message: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  words: { flex: 1 },
  retry: {
    minHeight: controlSizes.minimumTouch,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  retryText: { ...typography.control },
});
