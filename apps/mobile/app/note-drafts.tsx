import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet } from "react-native";
import { Text } from "../src/design/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppCard } from "../src/components/AppCard";
import { BackHeader } from "../src/components/BackHeader";
import { EmptyState } from "../src/components/EmptyState";
import { controlSizes, spacing, type } from "../src/design/tokens";
import { useDocumentLibrary } from "../src/documents/DocumentLibraryProvider";
import { useAccountData } from "../src/storage/AccountDataProvider";
import { useVoticTheme } from "../src/theme/ThemeProvider";
import { discard_note_draft, load_note_drafts, RecoverableNote } from "../src/notes/draftStorage";
import { NoteEditor } from "../src/notes/components/NoteEditor";
import { note_from_draft } from "../src/notes/noteDraft";

export default function NoteDraftsScreen() {
  const { uid } = useAccountData();
  const { theme } = useVoticTheme();
  const library = useDocumentLibrary();
  const [drafts, setDrafts] = useState<RecoverableNote[]>([]);
  const [editing, setEditing] = useState<RecoverableNote | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    if (uid && !editing)
      void load_note_drafts(uid)
        .then((records) => {
          if (current) setDrafts(records);
        })
        .catch(() => setError("Could not read drafts. Try again after restarting Votic."));
    return () => {
      current = false;
    };
  }, [uid, editing]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <BackHeader title="Note drafts" />
      <ScrollView contentContainerStyle={s.content}>
        <Text style={[s.copy, { color: theme.mutedText }]}>
          Drafts are private to this account on this device. Review before saving. They are not included in
          library backups.
        </Text>
        {error ? (
          <Text accessibilityRole="alert" style={[s.copy, { color: theme.text }]}>
            {error}
          </Text>
        ) : null}
        {!drafts.length ? <EmptyState icon="create-outline" title="No unfinished notes" /> : null}
        {drafts.map((record) => (
          <AppCard key={JSON.stringify([record.item.document.id, record.item.passage.id])}>
            <Text numberOfLines={3} style={[s.title, { color: theme.text }]}>
              {record.draft.title || record.draft.note || "Untitled draft"}
            </Text>
            <Text style={[s.meta, { color: theme.mutedText }]}>
              {record.item.document.title} · {new Date(record.updatedAt).toLocaleDateString()}
            </Text>
            <Pressable
              accessibilityRole="button"
              style={s.action}
              onPress={() => {
                const document = library.documents.find((d) => d.id === record.item.document.id);
                if (
                  (!document && record.item.document.id !== "new-quick-note") ||
                  library.recovery.notes.some(
                    (n) =>
                      n.document.id === record.item.document.id && n.passage.id === record.item.passage.id,
                  )
                ) {
                  Alert.alert(
                    "Restore the document first",
                    "The source document is unavailable. Restore it from Recently Deleted before resuming this draft.",
                  );
                  return;
                }
                setEditing({
                  ...record,
                  item: { ...record.item, document: document || record.item.document },
                });
              }}
            >
              <Text style={[s.actionText, { color: theme.accentText }]}>Review draft</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={s.action}
              onPress={() =>
                Alert.alert("Discard this draft?", "Your saved note will not change.", [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Discard",
                    style: "destructive",
                    onPress: () => {
                      if (uid)
                        void discard_note_draft(uid, record.item)
                          .then(() => setDrafts((items) => items.filter((r) => r !== record)))
                          .catch(() => setError("Could not discard draft. Try again."));
                    },
                  },
                ])
              }
            >
              <Text style={[s.actionText, { color: theme.text }]}>Discard draft</Text>
            </Pressable>
          </AppCard>
        ))}
      </ScrollView>
      <NoteEditor
        item={editing?.item || null}
        on_close={() => setEditing(null)}
        on_save={(item, draft) => {
          const passage = note_from_draft(item.passage, draft);
          const saved =
            item.document.id === "new-quick-note"
              ? library.add_quick_note(passage)
              : library.save_passage(item.document.id, passage);
          if (!saved) throw new Error("Free note limit reached");
          setEditing(null);
        }}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  content: { padding: spacing.screen, gap: spacing.lg, flexGrow: 1 },
  copy: { ...type.body },
  title: { ...type.cardTitle },
  meta: { ...type.meta, fontSize: 14, lineHeight: 20 },
  action: { minHeight: controlSizes.minimumTouch, justifyContent: "center" },
  actionText: { ...type.label, fontSize: 16 },
});
