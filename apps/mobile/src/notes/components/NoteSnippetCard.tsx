import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { card, spacing, type } from "../../design/tokens";
import { editorial } from "../../design/editorial";
import { readable_title } from "../../documents/documentDisplay";
import { SavedPassage, VoticDocument } from "../../documents/types";
import { useVoticTheme } from "../../theme/ThemeProvider";

/** What a note card shows: the person's own words first, else the passage they saved. */
export function note_snippet(passage: Pick<SavedPassage, "title" | "note" | "text">) {
  return (passage.note?.trim() || passage.text?.trim() || passage.title?.trim() || "").replace(/\s+/g, " ");
}

/** Where a note came from: its document, or the Quick Notes notebook. */
export function note_source(document: Pick<VoticDocument, "title" | "notebookKind">) {
  return document.notebookKind === "quick-notes" ? "Quick Notes" : readable_title(document.title);
}

/**
 * A small note card: two or three lines of the note, then the document or notebook it came from. Shared by
 * Home's Recent notes and the top of Notes.
 */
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
  // The person's own note reads as interface text; a saved passage is the document's text, so it's serif.
  const quoted = !passage.note?.trim();
  return (
    <Pressable
      testID="note-snippet-card"
      accessibilityRole="button"
      accessibilityLabel={`${passage.pinned ? "Pinned note. " : ""}${snippet}. From ${source}${when ? `, ${when}` : ""}.`}
      accessibilityHint={hint}
      onPress={on_press}
      style={({ pressed }) => [
        s.card,
        width ? { width } : s.full,
        { borderColor: theme.border, backgroundColor: pressed ? theme.surfaceMuted : theme.surface },
      ]}
    >
      <Text
        numberOfLines={fontScale > 1.3 ? 4 : 3}
        style={[quoted ? s.quote : s.note, { color: theme.text }]}
      >
        {snippet}
      </Text>
      <View style={s.footer}>
        {passage.pinned ? <Ionicons name="pin" size={13} color={theme.mutedText} accessible={false} /> : null}
        <Text numberOfLines={2} style={[s.source, { color: theme.mutedText }]}>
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
  note: { ...type.body, fontSize: 15, lineHeight: 21 },
  quote: { ...editorial, fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  footer: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: "auto" },
  source: { ...type.meta, flexShrink: 1 },
});
