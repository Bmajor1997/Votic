import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text } from "../../design/Text";
import { card, controlSizes, spacing, type } from "../../design/tokens";
import { useVoticTheme } from "../../theme/ThemeProvider";
import { note_kinds } from "../noteMetadata";
import { note_palette } from "../notePalette";
import { NoteItem } from "../notesList";
import { note_card_label, note_snippet, note_source } from "./NoteSnippetCard";

/**
 * A note on the Notes screens, in the color of its type: what it is in words, its text large, then the document it
 * came from. The whole note is one tap away, so a long one ends in "…" here.
 */
export function NoteCard({
  item,
  when,
  on_press,
  on_more,
  selection,
}: {
  item: NoteItem;
  /** "Today", "3 days ago". */
  when: string;
  on_press: () => void;
  on_more: (item: NoteItem) => void;
  /** Given while notes are being chosen. */
  selection?: { selected: boolean; on_toggle: () => void };
}) {
  const { theme } = useVoticTheme();
  const { fontScale } = useWindowDimensions();
  const { document, passage } = item;
  const colors = note_palette(passage, theme);
  const hasNote = Boolean(passage.note.trim());
  const title = passage.title?.trim();
  const text = note_snippet(passage);
  const source = note_source(document);
  return (
    <View
      testID="note-card"
      style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      {selection ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: selection.selected }}
          accessibilityLabel={`${selection.selected ? "Deselect" : "Select"} note from ${source}`}
          accessibilityHint={note_card_label(document, passage, when)}
          onPress={selection.on_toggle}
          style={s.checkbox}
        >
          <Ionicons
            name={selection.selected ? "checkmark-circle" : "ellipse-outline"}
            size={26}
            color={colors.ink}
            accessible={false}
          />
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={note_card_label(document, passage, when)}
        accessibilityHint={selection ? "Chooses this note, or leaves it out" : "Opens this note"}
        onPress={selection ? selection.on_toggle : on_press}
        style={({ pressed }) => [s.main, pressed ? { backgroundColor: colors.pressed } : null]}
      >
        <View style={s.kindRow}>
          {passage.pinned ? <Ionicons name="pin" size={15} color={colors.ink} accessible={false} /> : null}
          <Text style={[s.kind, { color: colors.ink }]}>
            {note_kinds(passage).join(" · ")}
            {passage.pinned ? " · Pinned" : ""}
          </Text>
        </View>
        {title ? <Text style={[s.title, { color: colors.ink }]}>{title}</Text> : null}
        <Text numberOfLines={fontScale > 1.3 ? 6 : 4} style={[s.text, { color: colors.ink }]}>
          {text}
        </Text>
        <Text style={[s.source, { color: colors.detail }]}>
          {source} · {when}
        </Text>
        {passage.tags?.length ? (
          <Text style={[s.source, { color: colors.detail }]}>
            {passage.tags.map((tag) => `#${tag}`).join("  ")}
          </Text>
        ) : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`More options for ${hasNote ? "note" : "saved passage"}`}
        onPress={() => on_more(item)}
        style={s.more}
      >
        <Ionicons name="ellipsis-horizontal" size={22} color={colors.ink} accessible={false} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  card: { ...card, padding: 0, overflow: "hidden" },
  main: { padding: spacing.lg, gap: spacing.sm },
  // The first line leaves room for the options button in the corner.
  kindRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingRight: 40 },
  kind: { ...type.label, flexShrink: 1 },
  title: { ...type.body, fontWeight: "700" },
  text: { ...type.cardTitle, fontSize: 22, lineHeight: 29 },
  source: { ...type.body, fontSize: 15, lineHeight: 21 },
  checkbox: {
    minHeight: controlSizes.minimumTouch,
    width: controlSizes.minimumTouch + spacing.lg,
    // Lined up with the text below it.
    paddingLeft: spacing.lg - 2,
    justifyContent: "center",
    marginBottom: -spacing.md,
  },
  more: {
    position: "absolute",
    top: 0,
    right: 0,
    width: controlSizes.icon,
    height: controlSizes.minimumTouch,
    alignItems: "center",
    justifyContent: "center",
  },
});
