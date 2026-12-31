import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../design/Text";
import { useAccessibilityPreferences } from "../accessibility/AccessibilityProvider";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";
import { ask_text } from "./askText";

/** A one-time note under the first answer. It sits in the conversation, so it never covers what someone is reading. */
export function AnswerTip({ on_done }: { on_done: () => void }) {
  const { theme } = useVoticTheme();
  const text = ask_text(useAccessibilityPreferences().textSize);
  return (
    <View accessibilityLiveRegion="polite" style={[s.note, { backgroundColor: theme.surfaceMuted }]}>
      <Text style={[text.support, { color: theme.text }]}>
        Tap “Hear it in the document” to listen to the passage an answer came from. Listen reads the answer
        aloud, and Save to Notes keeps it.
      </Text>
      <Pressable accessibilityRole="button" onPress={on_done} style={s.done}>
        <Text style={[s.label, { color: theme.accentText }]}>Got it</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  note: { borderRadius: radii.md, paddingHorizontal: spacing.md, paddingTop: spacing.md },
  done: { minHeight: controlSizes.minimumTouch, alignSelf: "flex-start", justifyContent: "center" },
  label: { ...type.label },
});
