import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet } from "react-native";
import { Text } from "../src/design/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppCard } from "../src/components/AppCard";
import { BackHeader } from "../src/components/BackHeader";
import { EmptyState } from "../src/components/EmptyState";
import { controlSizes, spacing, type } from "../src/design/tokens";
import { useDocumentLibrary } from "../src/documents/DocumentLibraryProvider";
import { useVoticTheme } from "../src/theme/ThemeProvider";

export default function RecentlyDeletedScreen() {
  const { recovery, flush, persistenceError } = useDocumentLibrary();
  const [error, setError] = useState<string | null>(null);
  const { theme } = useVoticTheme();
  const items = [
    ...recovery.documents.map((d) => ({
      documentId: d.id,
      passageId: undefined as string | undefined,
      title: d.title,
      at: d.deletedAt!,
      detail: "Document and associated notes",
    })),
    ...recovery.notes.map(({ document, passage }) => ({
      documentId: document.id,
      passageId: passage.id,
      title: passage.title || passage.note || passage.text,
      at: passage.deletedAt!,
      detail: `Note in ${document.title}`,
    })),
  ].sort((a, b) => b.at - a.at);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <BackHeader title="Recently Deleted" />
      <ScrollView contentContainerStyle={s.content}>
        <Text style={[s.copy, { color: theme.mutedText }]}>
          Restore items for 30 days. Deleting a document also hides its notes. Items still use device storage
          and are included in library backups until permanently deleted or expired. Older exported backups
          keep their own copies.
        </Text>
        {error || recovery.error || persistenceError ? (
          <Text accessibilityRole="alert" style={[s.copy, { color: theme.text }]}>
            {error || recovery.error || persistenceError}
          </Text>
        ) : null}
        {!items.length ? <EmptyState icon="trash-outline" title="No recently deleted items" /> : null}
        {items.map((item) => (
          <AppCard key={JSON.stringify([item.documentId, item.passageId || null])}>
            <Text numberOfLines={3} style={[s.title, { color: theme.text }]}>
              {item.title}
            </Text>
            <Text style={[s.meta, { color: theme.mutedText }]}>
              {item.detail} · Deleted {new Date(item.at).toLocaleDateString()}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Restore ${item.title}`}
              style={s.action}
              onPress={() => {
                recovery.restore(item.documentId, item.passageId);
                void flush().catch(() =>
                  setError("Restore could not be saved. Keep Votic open and try again."),
                );
              }}
            >
              <Text style={[s.actionText, { color: theme.accentText }]}>Restore</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={s.action}
              onPress={() =>
                Alert.alert(
                  "Delete permanently?",
                  "This device copy cannot be recovered. Exported backups are not changed.",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Delete permanently",
                      style: "destructive",
                      onPress: () =>
                        void recovery
                          .permanently_delete(item.documentId, item.passageId)
                          .then(flush)
                          .catch(() =>
                            setError(
                              "Permanent deletion could not be confirmed. Keep Votic open, free device storage, and retry.",
                            ),
                          ),
                    },
                  ],
                )
              }
            >
              <Text style={[s.actionText, { color: theme.text }]}>Delete permanently</Text>
            </Pressable>
          </AppCard>
        ))}
      </ScrollView>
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
