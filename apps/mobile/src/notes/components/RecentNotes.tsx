import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { SectionHeader } from "../../components/SectionHeader";
import { Text } from "../../design/Text";
import { controlSizes, spacing, type } from "../../design/tokens";
import { relative_day } from "../../home/homeModel";
import { useVoticTheme } from "../../theme/ThemeProvider";
import { NoteItem } from "../notesList";
import { NoteCard } from "./NoteCard";

/** Shown before "Show more recent notes", so the notebooks stay close by. */
const SHOWN_FIRST = 3;

/** The newest notes, at the top of Notes. */
export function RecentNotes({
  notes,
  on_view,
  on_more,
}: {
  notes: NoteItem[];
  on_view: (item: NoteItem) => void;
  on_more: (item: NoteItem) => void;
}) {
  const { theme } = useVoticTheme();
  const [showAll, setShowAll] = useState(false);
  return (
    <View style={s.section}>
      <SectionHeader title="Recent notes" />
      <View testID="notes-recent" style={s.list}>
        {(showAll ? notes : notes.slice(0, SHOWN_FIRST)).map((item) => (
          <NoteCard
            key={item.document.id + item.passage.id}
            item={item}
            when={relative_day(item.passage.updatedAt)}
            on_press={() => on_view(item)}
            on_more={on_more}
          />
        ))}
      </View>
      {notes.length > SHOWN_FIRST ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={showAll ? "Show fewer recent notes" : "Show more recent notes"}
          accessibilityState={{ expanded: showAll }}
          onPress={() => setShowAll((all) => !all)}
          style={s.more}
        >
          <Text style={[s.moreText, { color: theme.accentText }]}>
            {showAll ? "Show fewer" : "Show more recent notes"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  section: { gap: spacing.sm },
  list: { gap: spacing.md },
  more: { minHeight: controlSizes.minimumTouch, alignItems: "center", justifyContent: "center" },
  moreText: { ...type.label },
});
