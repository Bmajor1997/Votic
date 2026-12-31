import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text } from "../../design/Text";
import { card, spacing, type } from "../../design/tokens";
import { readable_title } from "../../documents/documentDisplay";
import { VoticDocument } from "../../documents/types";
import { useVoticTheme } from "../../theme/ThemeProvider";
import { date_label } from "../notesList";
import { notebook_counts_label } from "../notebookCounts";
import { note_snippet } from "./NoteSnippetCard";

/** A notebook in the standard card style: its title, the latest note in a line or two, and what it holds. */
export function NotebookCard({
  document,
  fullWidth,
  on_press,
}: {
  document: VoticDocument;
  fullWidth: boolean;
  on_press: () => void;
}) {
  const { theme } = useVoticTheme();
  const { fontScale } = useWindowDimensions();
  const entries = document.savedPassages || [];
  const notes = entries.filter((entry) => entry.note.trim()).length;
  const passages = entries.length - notes;
  const latestEntry = [...entries].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const latest = Math.max(document.importedAt, ...entries.map((entry) => entry.updatedAt));
  const quick = document.notebookKind === "quick-notes";
  const title = quick ? "Quick Notes" : readable_title(document.title);
  // The source file's own name, so notes from similarly titled documents stay distinguishable.
  const filename = quick ? null : document.sourceName.trim() || null;
  const counts = notebook_counts_label(notes, passages);
  // A renamed document also names its file, so it can still be told apart; otherwise the title says it all.
  const renamed = filename && filename.replace(/\.[^.]+$/, "").trim() !== title ? filename : null;
  const snippet = latestEntry ? note_snippet(latestEntry) : "";
  return (
    <Pressable
      testID="notebook-card"
      accessibilityRole="button"
      accessibilityLabel={`Open ${title} notebook`}
      accessibilityHint={`${filename ? `From ${filename}. ` : ""}${counts}. Opens this document’s notes.`}
      onPress={on_press}
      style={({ pressed }) => [
        s.card,
        {
          width: fullWidth ? "100%" : "47.5%",
          borderColor: theme.cardBorder,
          backgroundColor: pressed ? theme.surfaceMuted : theme.surface,
        },
      ]}
    >
      <Text numberOfLines={fontScale > 1.3 ? undefined : 3} style={[s.title, { color: theme.text }]}>
        {title}
      </Text>
      {renamed ? (
        <Text numberOfLines={1} style={[s.meta, { color: theme.mutedText }]}>
          {renamed}
        </Text>
      ) : null}
      {snippet ? (
        <Text numberOfLines={fontScale > 1.3 ? 3 : 2} style={[s.snippet, { color: theme.mutedText }]}>
          {snippet}
        </Text>
      ) : null}
      <View style={s.footer}>
        <Text style={[s.meta, { color: theme.mutedText }]}>
          {counts}
          {entries.length ? ` · ${date_label(latest)}` : ""}
        </Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { ...card, gap: spacing.sm, minHeight: 128 },
  title: { ...type.cardTitle },
  snippet: { ...type.body, fontSize: 14, lineHeight: 20 },
  footer: { marginTop: "auto" },
  meta: { ...type.meta },
});
