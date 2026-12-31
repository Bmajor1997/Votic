import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../design/Text";
import { controlSizes, type } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";

/** A section title with an optional link ("See all") on the same row. */
export function SectionHeader({
  title,
  actionLabel,
  actionText = "See all",
  on_action,
}: {
  title: string;
  actionLabel?: string;
  actionText?: string;
  on_action?: () => void;
}) {
  const { theme } = useVoticTheme();
  return (
    <View style={s.row}>
      <Text accessibilityRole="header" style={[s.title, { color: theme.text }]}>
        {title}
      </Text>
      {actionLabel && on_action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={on_action}
          style={s.link}
        >
          <Text style={[s.linkText, { color: theme.accentText }]}>{actionText}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  title: { ...type.sectionTitle, flexShrink: 1 },
  link: {
    minHeight: controlSizes.minimumTouch,
    minWidth: controlSizes.minimumTouch,
    justifyContent: "center",
    alignItems: "flex-end",
  },
  linkText: { ...type.label },
});
