import { Ionicons } from "@expo/vector-icons";
import { FlatList, Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccessibilityPreferences } from "../accessibility/AccessibilityProvider";
import { document_color, DOCUMENT_INK } from "../design/documentColors";
import { Text } from "../design/Text";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { continue_progress_label, readable_title } from "../documents/documentDisplay";
import type { VoticDocument } from "../documents/types";
import { sheetStyles } from "../reader/components/sheetStyles";
import { useVoticTheme } from "../theme/ThemeProvider";

/** Which document to ask about, or help with Votic itself. Choosing one doesn't open it. */
export function AskDocumentSheet({
  visible,
  documents,
  selected,
  on_choose,
  on_close,
}: {
  visible: boolean;
  documents: VoticDocument[];
  /** The document asked about now; null for help with Votic, undefined when asking about notes. */
  selected: string | null | undefined;
  on_choose: (id: string | null) => void;
  on_close: () => void;
}) {
  const { theme } = useVoticTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? "none" : "slide"}
      onRequestClose={on_close}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cancel choosing a document"
        onPress={on_close}
        style={sheetStyles.modalBackdrop}
      >
        <Pressable
          accessible={false}
          accessibilityViewIsModal
          onPress={(event) => event.stopPropagation()}
          style={[sheetStyles.sheet, s.sheet, { backgroundColor: theme.surface }]}
        >
          <View style={[sheetStyles.handle, { backgroundColor: theme.border }]} />
          <FlatList
            data={documents}
            keyExtractor={(document) => document.id}
            contentContainerStyle={[s.list, { paddingBottom: Math.max(insets.bottom, spacing.xl) }]}
            ListHeaderComponent={
              <Text accessibilityRole="header" style={[s.heading, { color: theme.text }]}>
                What do you want to ask about?
              </Text>
            }
            renderItem={({ item }) => (
              <Choice
                title={readable_title(item.title)}
                detail={continue_progress_label(item)}
                color={document_color(item.id).main}
                selected={item.id === selected}
                on_press={() => on_choose(item.id)}
              />
            )}
            ListFooterComponent={
              <>
                <Choice
                  title="Using Votic"
                  detail="Help with the app, not a document"
                  color={null}
                  selected={selected === null}
                  on_press={() => on_choose(null)}
                />
                <Pressable accessibilityRole="button" onPress={on_close} style={s.cancel}>
                  <Text style={[s.title, { color: theme.accentText }]}>Cancel</Text>
                </Pressable>
              </>
            }
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Choice({
  title,
  detail,
  color,
  selected,
  on_press,
}: {
  title: string;
  detail: string;
  color: string | null;
  selected: boolean;
  on_press: () => void;
}) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${title}. ${detail}`}
      accessibilityState={{ checked: selected }}
      onPress={on_press}
      style={({ pressed }) => [s.choice, { opacity: pressed ? 0.6 : 1 }]}
    >
      <View style={[s.swatch, { backgroundColor: color ?? theme.surfaceMuted }]}>
        <Ionicons
          accessible={false}
          name={color ? "document-text" : "help"}
          size={20}
          color={color ? DOCUMENT_INK : theme.text}
        />
      </View>
      <View style={s.copy}>
        <Text style={[s.title, { color: theme.text }]}>{title}</Text>
        <Text style={[s.detail, { color: theme.mutedText }]}>{detail}</Text>
      </View>
      <Ionicons
        accessible={false}
        name={selected ? "radio-button-on" : "radio-button-off"}
        size={24}
        color={selected ? theme.accentText : theme.controlBorder}
      />
    </Pressable>
  );
}

const s = StyleSheet.create({
  sheet: { maxHeight: "80%", paddingBottom: 0 },
  list: { gap: spacing.xs },
  heading: { ...type.sectionTitle, fontSize: 22, lineHeight: 28, paddingBottom: spacing.sm },
  choice: {
    minHeight: 64,
    paddingVertical: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  swatch: {
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...type.label, fontSize: 17, lineHeight: 23 },
  detail: { ...type.body, fontSize: 15, lineHeight: 21 },
  cancel: { minHeight: controlSizes.minimumTouch, alignItems: "center", justifyContent: "center" },
});
