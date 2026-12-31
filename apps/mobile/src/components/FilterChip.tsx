import { Pressable, StyleSheet } from "react-native";
import { Text } from "../design/Text";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";

/**
 * A choice chip: a neutral outline when not chosen, a solid accent fill when chosen, so an unselected chip never
 * looks half selected. Use inside a container with accessibilityRole "radiogroup".
 */
export function FilterChip({
  label,
  selected,
  on_press,
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  on_press: () => void;
  accessibilityLabel?: string;
}) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked: selected }}
      onPress={on_press}
      style={({ pressed }) => [
        s.chip,
        selected
          ? { backgroundColor: theme.accent, borderColor: theme.accent }
          : {
              backgroundColor: pressed ? theme.surfaceMuted : theme.surface,
              borderColor: theme.controlBorder,
            },
      ]}
    >
      <Text style={[s.text, { color: selected ? theme.onAccent : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  chip: {
    minHeight: controlSizes.minimumTouch,
    minWidth: controlSizes.minimumTouch,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { ...type.label, fontSize: 14 },
});
