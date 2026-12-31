import { Ionicons } from "@expo/vector-icons";
import { ComponentProps, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../design/Text";
import { DocumentTypeIcon } from "../../components/DocumentTypeIcon";
import { radii, spacing } from "../../design/tokens";
import { readable_title } from "../../documents/documentDisplay";
import { VoticDocument } from "../../documents/types";
import { useVoticTheme } from "../../theme/ThemeProvider";
import { notebook_counts_label } from "../notebookCounts";

/** A notebook's summary and sharing controls, shown above its notes. */
export function NotebookHeader({
  notebook,
  on_back,
  on_share,
}: {
  notebook: VoticDocument;
  on_back: () => void;
  on_share: () => void;
}) {
  const { theme } = useVoticTheme();
  const [toolsOpen, setToolsOpen] = useState(false);
  const passages = notebook.savedPassages || [];
  const notes = passages.filter((passage) => passage.note.trim()).length;
  const saved = passages.length - notes;
  return (
    <View style={s.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to all notes"
        onPress={on_back}
        style={s.back}
      >
        <Ionicons name="chevron-back" size={20} color={theme.accentText} />
        <Text style={[s.backText, { color: theme.accentText }]}>All notebooks</Text>
      </Pressable>
      <View style={[s.hero, { borderColor: theme.cardBorder, backgroundColor: theme.surface }]}>
        <View style={s.heading}>
          <DocumentTypeIcon sourceName={notebook.sourceName} size={44} />
          <View style={s.copy}>
            <Text accessibilityRole="header" style={[s.title, { color: theme.text }]}>
              {readable_title(notebook.title)}
            </Text>
            <Text style={[s.counts, { color: theme.mutedText }]}>{notebook_counts_label(notes, saved)}</Text>
          </View>
        </View>
        <View style={s.toolbar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notebook tools"
            accessibilityState={{ expanded: toolsOpen }}
            onPress={() => setToolsOpen((open) => !open)}
            style={[
              s.tools,
              {
                borderColor: theme.controlBorder,
                backgroundColor: toolsOpen ? theme.brandTint : theme.surface,
              },
            ]}
          >
            <Text style={[s.actionText, { color: theme.text }]}>Notebook tools</Text>
            <Ionicons name={toolsOpen ? "chevron-up" : "chevron-down"} size={16} color={theme.mutedText} />
          </Pressable>
        </View>
        {toolsOpen ? (
          <View style={[s.actions, { borderTopColor: theme.border }]}>
            <Text style={[s.toolsCopy, { color: theme.mutedText }]}>Work with this notebook</Text>
            <NotebookAction icon="share-outline" label="Share notebook" on_press={on_share} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

function NotebookAction({
  icon,
  label,
  on_press,
}: {
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  on_press: () => void;
}) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={on_press}
      style={[s.action, { borderColor: theme.controlBorder }]}
    >
      <Ionicons name={icon} size={17} color={theme.accentText} />
      <Text style={[s.actionText, { color: theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  container: { gap: spacing.xs },
  hero: { borderWidth: 1, borderRadius: radii.lg, padding: spacing.md, gap: spacing.md },
  back: { minHeight: 48, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4 },
  backText: { fontSize: 13, fontWeight: "800" },
  heading: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  copy: { flex: 1 },
  title: { fontSize: 21, lineHeight: 28, fontWeight: "800" },
  counts: { fontSize: 13, lineHeight: 20, marginTop: 4 },
  toolbar: { flexDirection: "row", gap: spacing.sm },
  tools: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  toolsCopy: { fontSize: 12, fontWeight: "600", marginBottom: 4 },
  actions: { gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  action: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  actionText: { fontSize: 12, fontWeight: "700", flexShrink: 1 },
});
