import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../design/Text";
import { controlSizes, spacing, type } from "../../design/tokens";
import { SavedPassage, VoticDocument } from "../../documents/types";
import { FeedbackPop } from "../../motion/FeedbackPop";
import { saved_motion_trigger, useMotionFeedback } from "../../motion/MotionFeedback";
import { useVoticTheme } from "../../theme/ThemeProvider";
import { note_selection_id } from "../askVoticNotesContext";
import { notebook_counts_label } from "../notebookCounts";
import { date_label, NoteItem } from "../notesList";
import { NoteCard } from "./NoteCard";
import { note_source } from "./NoteSnippetCard";

/** One document's notes and saved passages in the Notes list. */
export function NoteGroupCard({
  document,
  passages,
  inNotebook,
  selecting,
  selectedIds,
  on_open_notebook,
  on_toggle_selected,
  on_view,
  on_more,
}: {
  document: VoticDocument;
  passages: SavedPassage[];
  inNotebook: boolean;
  selecting: boolean;
  /** Selection keys from noteSelectionId. */
  selectedIds: string[];
  on_open_notebook: () => void;
  on_toggle_selected: (selectionId: string) => void;
  on_view: (item: NoteItem) => void;
  on_more: (item: NoteItem) => void;
}) {
  const { theme } = useVoticTheme();
  const { event } = useMotionFeedback();
  const noteCount = passages.filter((passage) => passage.note.trim()).length;
  const counts = notebook_counts_label(noteCount, passages.length - noteCount);
  const title = note_source(document);
  return (
    <View style={s.group}>
      {!inNotebook ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${title} notebook`}
          accessibilityHint={counts}
          onPress={on_open_notebook}
          style={({ pressed }) => [s.header, { opacity: pressed ? 0.7 : 1 }]}
        >
          <View style={s.headerCopy}>
            <Text style={[s.documentTitle, { color: theme.text }]}>{title}</Text>
            <Text style={[s.counts, { color: theme.mutedText }]}>{counts}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={theme.mutedText} accessible={false} />
        </Pressable>
      ) : null}
      {passages.map((passage) => {
        const selectionId = note_selection_id(document.id, passage.id);
        const item = { document, passage };
        return (
          <FeedbackPop key={passage.id} trigger={saved_motion_trigger(event, "note", passage.id)}>
            <NoteCard
              item={item}
              when={date_label(passage.updatedAt)}
              on_press={() => on_view(item)}
              on_more={on_more}
              selection={
                selecting
                  ? {
                      selected: selectedIds.includes(selectionId),
                      on_toggle: () => on_toggle_selected(selectionId),
                    }
                  : undefined
              }
            />
          </FeedbackPop>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  group: { gap: spacing.md },
  header: {
    minHeight: controlSizes.minimumTouch,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  headerCopy: { flex: 1 },
  documentTitle: { ...type.sectionTitle },
  counts: { ...type.meta },
});
