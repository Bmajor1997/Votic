import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../design/Text";
import { radii, spacing, type } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";

/** Under an answer that rests on one passage: opens the Reader at that passage and starts reading it aloud. */
export function HearInDocumentCard({
  passage,
  section,
  on_press,
}: {
  passage: number;
  /** The heading that passage is under, when the document has one. */
  section?: string | null;
  on_press: () => void;
}) {
  const { theme } = useVoticTheme();
  const place = `Passage ${passage}${section?.trim() ? ` · ${section.trim()}` : ""}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Hear it in the document, ${place.replace(" · ", ", ")}`}
      accessibilityHint="Opens this passage in the Reader and starts listening"
      onPress={on_press}
      style={({ pressed }) => [
        s.card,
        { backgroundColor: theme.surface, borderColor: theme.controlBorder, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={[s.play, { backgroundColor: theme.text }]}>
        <Ionicons accessible={false} name="play" size={20} color={theme.surface} style={s.playIcon} />
      </View>
      <View style={s.copy}>
        <Text style={[s.title, { color: theme.text }]}>Hear it in the document</Text>
        <Text style={[s.place, { color: theme.mutedText }]}>{place}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    minHeight: 72,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  play: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  // The triangle's weight is on its left, so it is nudged to look centered.
  playIcon: { marginLeft: 3 },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...type.label, fontSize: 17, lineHeight: 23 },
  place: { ...type.body, fontSize: 15, lineHeight: 21 },
});
