import { memo, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { VoticDocument } from "../documents/types";
import { split_passages } from "../documents/passages";
import { resolve_file_type } from "../documents/fileTypes";
import { document_type_label } from "../documents/documentDisplay";
import { editorial } from "../design/editorial";

/** Which kind of sheet the preview is (for tests and future styling); the type itself is named in the card's text. */
function preview_identity(document: VoticDocument) {
  const type = resolve_file_type({ filename: document.sourceName });
  const label = document_type_label(document);
  if (label === "Scan" && type.family !== "image" && type.family !== "photo") return { kind: "page" };
  if (label === "Webpage") return { kind: "browser" };
  const kind =
    type.family === "html"
      ? "browser"
      : type.family === "pdf"
        ? "pdf"
        : type.family === "epub"
          ? "book"
          : "page";
  return { kind };
}

/** Minimal frame around actual retained text, explicitly labeled as reflowed, not a source page. */
export const HomeDocumentArtwork = memo(function HomeDocumentArtwork({
  document,
}: {
  document: VoticDocument;
}) {
  const identity = preview_identity(document);
  const excerpt = useMemo(
    () => split_passages(document.plainText.slice(0, 1200)).join(" ").slice(0, 520),
    [document.plainText],
  );
  return (
    <View
      testID="home-document-artwork"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={s.artwork}
    >
      {/* A plain sheet of the document's own text. The type is named once, in the card's metadata line. */}
      <View testID={`home-preview-${identity.kind}`} style={s.frame}>
        <View testID="home-page-preview" style={s.page}>
          <Text allowFontScaling={false} numberOfLines={8} style={s.content}>
            {excerpt || "Preview unavailable"}
          </Text>
        </View>
      </View>
    </View>
  );
});
const s = StyleSheet.create({
  artwork: { width: "100%", height: "100%" },
  frame: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  page: { flex: 1, paddingHorizontal: 14, paddingVertical: 14, overflow: "hidden" },
  content: { ...editorial, color: "#202124", fontSize: 12, lineHeight: 18, letterSpacing: 0 },
});
