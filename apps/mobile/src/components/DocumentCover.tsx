import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { DOCUMENT_INK, document_color } from "../design/documentColors";
import { Text } from "../design/Text";
import { radii } from "../design/tokens";
import { document_type_label } from "../documents/documentDisplay";
import { resolve_file_type } from "../documents/fileTypes";
import { VoticDocument } from "../documents/types";
import { useVoticTheme } from "../theme/ThemeProvider";
import { DocumentWings } from "./DocumentWings";

const SIZES = { sm: 44, lg: 88 } as const;

/** What kind of document it is, in a few letters. Webpages and scans are saved as text, so they say what they are. */
function kind_letters(document: VoticDocument) {
  const kind = document_type_label(document);
  if (kind === "Webpage") return "WEB";
  const type = resolve_file_type({ filename: document.sourceName });
  if (kind === "Scan" && type.family !== "image" && type.family !== "photo") return "SCAN";
  return type.monogram;
}

/**
 * A document's small cover, beside its title: its own color, the wings and its kind in letters. Quick Notes belongs to
 * no document, so its cover is neutral. Screen readers skip it, because the title and details beside it say the same.
 */
export function DocumentCover({
  document,
  size = "sm",
}: {
  document: VoticDocument;
  size?: keyof typeof SIZES;
}) {
  const { theme } = useVoticTheme();
  const quickNotes = document.notebookKind === "quick-notes";
  const color = document_color(document.id);
  const side = SIZES[size];
  const letters = quickNotes ? "" : kind_letters(document);
  return (
    <View
      testID="document-cover"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        s.cover,
        { width: side, height: side, backgroundColor: quickNotes ? theme.surfaceMuted : color.main },
      ]}
    >
      {quickNotes ? (
        <Ionicons name="create-outline" size={side / 2} color={theme.text} />
      ) : (
        <>
          <DocumentWings color={color} width={side} style={{ right: -side / 3, bottom: -side / 3 }} />
          <Text
            numberOfLines={1}
            allowFontScaling={false}
            style={[s.letters, { fontSize: side * (letters.length > 3 ? 0.25 : 0.3) }]}
          >
            {letters}
          </Text>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  cover: {
    borderRadius: radii.sm,
    overflow: "hidden",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  letters: { color: DOCUMENT_INK, fontWeight: "700", includeFontPadding: false },
});
