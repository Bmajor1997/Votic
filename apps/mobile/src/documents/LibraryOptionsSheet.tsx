import { Ionicons } from "@expo/vector-icons";
import { ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccessibilityPreferences } from "../accessibility/AccessibilityProvider";
import { FilterChip } from "../components/FilterChip";
import { Text } from "../design/Text";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { sheetStyles } from "../reader/components/sheetStyles";
import { useVoticTheme } from "../theme/ThemeProvider";
import { DOCUMENT_TYPE_FILTERS, DocumentTypeFilter, Sort, SORTS } from "./documentDisplay";
import type { LibraryView } from "./useLibraryView";

export type LibraryOptions = {
  typeFilter: DocumentTypeFilter;
  sort: Sort;
  view: LibraryView;
  finishedOnly: boolean;
  collection: string;
};

const VIEWS: { value: LibraryView; label: string; name: string }[] = [
  { value: "list", label: "Wide cards", name: "List view" },
  { value: "grid", label: "Grid", name: "Grid view" },
];

/** Everything that changes how the library is shown, in one sheet: file type, layout, order, progress, collection and Select. */
export function LibraryOptionsSheet({
  visible,
  options,
  collections,
  count,
  can_reset,
  on_change,
  on_reset,
  on_select,
  on_new_collection,
  on_close,
}: {
  visible: boolean;
  options: LibraryOptions;
  collections: string[];
  /** How many documents these options show now. */
  count: number;
  can_reset: boolean;
  on_change: (change: Partial<LibraryOptions>) => void;
  on_reset: () => void;
  on_select: () => void;
  on_new_collection: () => void;
  on_close: () => void;
}) {
  const { theme } = useVoticTheme();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useAccessibilityPreferences();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? "none" : "slide"}
      onRequestClose={on_close}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close sort and filter"
        onPress={on_close}
        style={sheetStyles.modalBackdrop}
      >
        <Pressable
          testID="library-options-sheet"
          accessibilityViewIsModal
          onPress={(event) => event.stopPropagation()}
          style={[
            sheetStyles.sheet,
            s.sheet,
            {
              backgroundColor: theme.surface,
              paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.md,
            },
          ]}
        >
          <View style={[sheetStyles.handle, { backgroundColor: theme.border }]} />
          <ScrollView contentContainerStyle={s.content}>
            <View style={s.heading}>
              <Text accessibilityRole="header" style={[sheetStyles.sheetTitle, { color: theme.text }]}>
                Sort and filter
              </Text>
              {can_reset ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reset sort and filter"
                  onPress={on_reset}
                  style={s.reset}
                >
                  <Text style={[s.actionText, { color: theme.accentText }]}>Reset</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={s.actions}>
              <Action
                icon="checkmark-circle-outline"
                label="Select documents"
                hint="Choose one, several, or all documents to delete"
                disabled={!count}
                on_press={on_select}
              />
              <Action
                icon="folder-outline"
                label="New collection"
                hint="Creates a collection to group your documents"
                on_press={on_new_collection}
              />
            </View>
            <Group title="File type" chips>
              {DOCUMENT_TYPE_FILTERS.map((item) => (
                <FilterChip
                  key={item.value}
                  label={item.label}
                  accessibilityLabel={`${item.label} filter`}
                  selected={options.typeFilter === item.value}
                  on_press={() => on_change({ typeFilter: item.value })}
                />
              ))}
            </Group>
            <Group title="Layout" chips>
              {VIEWS.map((item) => (
                <FilterChip
                  key={item.value}
                  label={item.label}
                  accessibilityLabel={`${item.label}, ${item.name}`}
                  selected={options.view === item.value}
                  on_press={() => on_change({ view: item.value })}
                />
              ))}
            </Group>
            <Group title="Sort by">
              {SORTS.map((item) => (
                <Choice
                  key={item.value}
                  label={item.label}
                  selected={options.sort === item.value}
                  on_press={() => on_change({ sort: item.value })}
                />
              ))}
            </Group>
            <Group title="Show">
              <Choice
                label="All progress"
                selected={!options.finishedOnly}
                on_press={() => on_change({ finishedOnly: false })}
              />
              <Choice
                label="Finished"
                selected={options.finishedOnly}
                on_press={() => on_change({ finishedOnly: true })}
              />
            </Group>
            <Group title="Collection">
              {[
                { value: "all", label: "All documents" },
                { value: "unfiled", label: "Unfiled" },
                ...collections.map((name) => ({ value: name, label: name })),
              ].map((item) => (
                <Choice
                  key={item.value}
                  label={item.label}
                  selected={options.collection === item.value}
                  on_press={() => on_change({ collection: item.value })}
                />
              ))}
            </Group>
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            onPress={on_close}
            style={[s.done, { backgroundColor: theme.accent }]}
          >
            <Text style={[s.doneText, { color: theme.onAccent }]}>
              Show {count} {count === 1 ? "document" : "documents"}
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Group({ title, chips = false, children }: { title: string; chips?: boolean; children: ReactNode }) {
  const { theme } = useVoticTheme();
  return (
    <View style={s.group}>
      <Text accessibilityRole="header" style={[s.groupTitle, { color: theme.text }]}>
        {title}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={title} style={chips && s.chips}>
        {children}
      </View>
    </View>
  );
}

function Action({
  icon,
  label,
  hint,
  disabled = false,
  on_press,
}: {
  icon: "checkmark-circle-outline" | "folder-outline";
  label: string;
  hint: string;
  disabled?: boolean;
  on_press: () => void;
}) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={on_press}
      style={({ pressed }) => [
        s.action,
        {
          borderColor: theme.controlBorder,
          backgroundColor: pressed ? theme.surfaceMuted : theme.surface,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={20} color={theme.accentText} accessible={false} />
      <Text style={[s.actionText, { color: theme.accentText }]}>{label}</Text>
    </Pressable>
  );
}

function Choice({ label, selected, on_press }: { label: string; selected: boolean; on_press: () => void }) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={on_press}
      style={[s.choice, { borderBottomColor: theme.border }]}
    >
      <Ionicons
        name={selected ? "radio-button-on" : "radio-button-off"}
        size={22}
        color={selected ? theme.accentText : theme.mutedText}
        accessible={false}
      />
      <Text style={[s.choiceText, { color: theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  sheet: { maxHeight: "88%" },
  content: { gap: spacing.lg, paddingBottom: spacing.md },
  heading: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  reset: {
    minWidth: controlSizes.minimumTouch,
    minHeight: controlSizes.minimumTouch,
    justifyContent: "center",
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  action: {
    minHeight: controlSizes.minimumTouch,
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  actionText: { ...type.label, fontSize: 15, lineHeight: 21, flexShrink: 1 },
  group: { gap: spacing.sm },
  groupTitle: { ...type.label, fontSize: 16, lineHeight: 22 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  choice: {
    minHeight: 50,
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  choiceText: { fontSize: 16, flex: 1 },
  done: {
    minHeight: 52,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  doneText: { ...type.label, fontSize: 16, lineHeight: 22, textAlign: "center" },
});
