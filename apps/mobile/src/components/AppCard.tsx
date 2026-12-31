import { PropsWithChildren } from "react";
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { card, spacing } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";

type CardTone = "standard" | "featured";

/** The card colors for a tone: the plain surface, or the navy featured card. */
export function card_colors(theme: ReturnType<typeof useVoticTheme>["theme"], tone: CardTone = "standard") {
  return tone === "featured"
    ? { backgroundColor: theme.featured, borderColor: theme.featuredBorder }
    : { backgroundColor: theme.surface, borderColor: theme.cardBorder };
}

/**
 * The one card style: the shared corner radius and inner padding, no shadow, and no outline outside the Reader.
 * `featured` is the single navy card a screen may have. With `on_press` the card is a button.
 */
export function AppCard({
  children,
  tone = "standard",
  padded = true,
  style,
  on_press,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: PropsWithChildren<{
  tone?: CardTone;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  on_press?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}>) {
  const { theme } = useVoticTheme();
  const base = [s.card, !padded && s.unpadded, card_colors(theme, tone), style];
  if (!on_press)
    return (
      <View testID={testID} style={base}>
        {children}
      </View>
    );
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={on_press}
      style={({ pressed }) => [
        ...base,
        pressed && { backgroundColor: tone === "featured" ? theme.featuredBorder : theme.surfaceMuted },
      ]}
    >
      {children}
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { ...card, gap: spacing.md, overflow: "hidden" },
  unpadded: { padding: 0, gap: 0 },
});
