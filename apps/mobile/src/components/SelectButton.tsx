import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet } from "react-native";
import { Text } from "../design/Text";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";

/** "Select", the same outlined pill on Documents and Notes, which starts choosing several items. */
export function SelectButton({
  accessibilityLabel,
  accessibilityHint,
  on_press,
}: {
  accessibilityLabel: string;
  accessibilityHint?: string;
  on_press: () => void;
}) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={on_press}
      style={({ pressed }) => [
        s.button,
        { borderColor: theme.controlBorder, backgroundColor: pressed ? theme.surfaceMuted : theme.surface },
      ]}
    >
      <Ionicons name="checkmark-circle-outline" size={18} color={theme.accentText} accessible={false} />
      <Text style={[s.label, { color: theme.accentText }]}>Select</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  button: {
    minHeight: controlSizes.minimumTouch,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  label: { ...type.label, fontSize: 14 },
});
