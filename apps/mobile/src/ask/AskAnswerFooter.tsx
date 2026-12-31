import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { Text } from "../design/Text";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";
import { ReportAnswerButton } from "./ReportAnswerButton";

type Props = {
  /** Saving this one answer to Notes. Left out when the answer can't be saved (such as a limit notice). */
  save?: { saved: boolean; on_press: () => void; label?: string; savedLabel?: string } | null;
  listen?: { playing: boolean; failed: boolean; disabled?: boolean; on_press: () => void } | null;
  style?: StyleProp<ViewStyle>;
  reportText?: string;
};

/**
 * The one row under an Ask Votic answer: Listen, Save, and a small flag at the end that reports it.
 * Actions on the whole conversation live in the conversation menu instead, so they don't repeat under answers.
 */
export function AskAnswerFooter({ save, listen, style, reportText }: Props) {
  const { theme } = useVoticTheme();
  if (!save && !listen && !reportText) return null;
  return (
    <View>
      <View style={[s.row, style]}>
        {listen ? (
          <AnswerButton
            icon={listen.playing ? "stop-circle-outline" : "volume-high-outline"}
            text={listen.playing ? "Stop" : "Listen"}
            label={listen.playing ? "Stop reading answer" : "Listen to answer"}
            selected={listen.playing}
            disabled={Boolean(listen.disabled)}
            on_press={listen.on_press}
          />
        ) : null}
        {save ? (
          <AnswerButton
            icon={save.saved ? "bookmark" : "bookmark-outline"}
            text={save.saved ? "Saved" : "Save"}
            label={
              save.saved ? (save.savedLabel ?? "Saved to Notes") : (save.label ?? "Save answer to Notes")
            }
            selected={save.saved}
            disabled={save.saved}
            on_press={save.on_press}
          />
        ) : null}
        {reportText ? <ReportAnswerButton key={reportText} answer={reportText} /> : null}
      </View>
      {listen?.failed ? (
        <Text accessibilityRole="alert" style={[s.failed, { color: theme.text }]}>
          Couldn’t read this answer aloud. Tap Listen to try again.
        </Text>
      ) : null}
    </View>
  );
}

function AnswerButton({
  icon,
  text,
  label,
  selected,
  disabled,
  on_press,
}: {
  icon: ComponentProps<typeof Ionicons>["name"];
  text: string;
  /** What screen readers say. It contains `text`, so voice control finds the button by the word on it. */
  label: string;
  selected: boolean;
  disabled: boolean;
  on_press: () => void;
}) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={on_press}
      style={({ pressed }) => [
        s.button,
        {
          borderColor: theme.controlBorder,
          backgroundColor: selected ? theme.sentenceHighlight : theme.surface,
          opacity: disabled && !selected ? 0.4 : pressed ? 0.6 : 1,
        },
      ]}
    >
      <Ionicons accessible={false} name={icon} size={20} color={theme.accentText} />
      <Text style={[s.text, { color: theme.text }]}>{text}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  // Wraps when large text needs the room, instead of cutting a word off.
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  button: {
    minHeight: controlSizes.minimumTouch,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  text: { ...type.label },
  failed: { ...type.body, marginTop: spacing.sm },
});
