import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text } from "../../design/Text";
import { card, spacing, type } from "../../design/tokens";
import { readable_title } from "../../documents/documentDisplay";
import { SavedPassage, VoticDocument } from "../../documents/types";
import { useVoticTheme } from "../../theme/ThemeProvider";
import { note_kinds } from "../noteMetadata";
import { note_palette } from "../notePalette";

/** What a note card shows: the person's own words first, else the passage they saved. */
export function note_snippet(passage: Pick<SavedPassage, "title" | "note" | "text">) {
  return (passage.note?.trim() || passage.text?.trim() || passage.title?.trim() || "").replace(/\s+/g, " ");
}

/** Where a note came from: its document, or the Quick Notes notebook. */
export function note_source(document: Pick<VoticDocument, "title" | "notebookKind">) {
  return document.notebookKind === "quick-notes" ? "Quick Notes" : readable_title(document.title);
}

/** As much of a long note as a screen reader says before the note is opened. */
const SPOKEN_LENGTH = 200;

/** What a screen reader says for a note's card: what it is, its first words, and where it came from. */
export function note_card_label(document: VoticDocument, passage: SavedPassage, when?: string) {
  const kinds = note_kinds(passage).join(", ");
  const snippet = note_snippet(passage);
  const spoken =
    snippet.length > SPOKEN_LENGTH ? `${snippet.slice(0, SPOKEN_LENGTH).replace(/\s+\S*$/, "")}…` : snippet;
  return `${passage.pinned ? `Pinned ${kinds.charAt(0).toLowerCase()}${kinds.slice(1)}` : kinds}. ${spoken}. From ${note_source(document)}${when ? `, ${when}` : ""}.`;
}

/** Home's small note card, in the color of its type: what it is, the first lines, then where it came from. */
export function NoteSnippetCard({
  document,
  passage,
  when,
  width,
  on_press,
  hint,
}: {
  document: VoticDocument;
  passage: SavedPassage;
  /** "Today", "3 days ago": shown after the source. */
  when?: string;
  width?: number;
  on_press: () => void;
  hint: string;
}) {
  const { theme } = useVoticTheme();
  const { fontScale } = useWindowDimensions();
  const snippet = note_snippet(passage);
  const source = note_source(document);
  const colors = note_palette(passage, theme);
  // A saved passage without a note of its own is the document's text.
  const quoted = !passage.note?.trim();
  return (
    <Pressable
      testID="note-snippet-card"
      accessibilityRole="button"
      accessibilityLabel={note_card_label(document, passage, when)}
      accessibilityHint={hint}
      onPress={on_press}
      style={({ pressed }) => [
        s.card,
        width ? { width } : s.full,
        { borderColor: colors.border, backgroundColor: pressed ? colors.pressed : colors.surface },
      ]}
    >
      <Text style={[s.kind, { color: colors.ink }]}>{note_kinds(passage).join(" · ")}</Text>
      <Text
        numberOfLines={fontScale > 1.3 ? 4 : 3}
        style={[quoted ? s.quote : s.note, { color: colors.ink }]}
      >
        {snippet}
      </Text>
      <View style={s.footer}>
        {passage.pinned ? <Ionicons name="pin" size={13} color={colors.detail} accessible={false} /> : null}
        <Text numberOfLines={2} style={[s.source, { color: colors.detail }]}>
          {source}
          {when ? ` · ${when}` : ""}
        </Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { ...card, padding: spacing.md + 2, gap: spacing.sm, minHeight: 112 },
  full: { alignSelf: "stretch" },
  kind: { ...type.meta, fontWeight: "700" },
  note: { ...type.body, fontSize: 15, lineHeight: 21 },
  quote: { fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  footer: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: "auto" },
  source: { ...type.meta, flexShrink: 1 },
});
