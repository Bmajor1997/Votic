import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";
import { DocumentWings } from "../components/DocumentWings";
import { document_color, DOCUMENT_INK } from "../design/documentColors";
import { Text, TextNode } from "../design/Text";
import { title_growth } from "../design/titleGrowth";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { continue_progress_label, document_type_label, readable_title } from "./documentDisplay";
import { VoticDocument } from "./types";

/** The column with the menu and the play button on a wide card. */
const SIDE = 72;

/**
 * A document in the library, in its own color: its title, what is left in words, its file type, a play button and its
 * menu. `wide` is a card across the page; otherwise it is a cover for the grid. While documents are being chosen, the
 * whole card is a checkbox and the buttons are gone.
 */
export function LibraryCard({
  document,
  wide,
  width,
  choosing,
  selected,
  recent,
  on_open,
  on_toggle,
  on_listen,
  on_more,
  cardRef,
  titleRef,
  moreRef,
}: {
  document: VoticDocument;
  wide: boolean;
  /** How wide the card is, for fitting the longest word of its title. */
  width: number;
  choosing: boolean;
  selected: boolean;
  recent: boolean;
  on_open: () => void;
  on_toggle: () => void;
  on_listen: () => void;
  on_more: () => void;
  cardRef: (node: View | null) => void;
  titleRef: (node: TextNode | null) => void;
  moreRef?: (node: View | null) => void;
}) {
  const title = readable_title(document.title);
  const color = document_color(document.id);
  const progress = continue_progress_label(document);
  const kind = document_type_label(document);
  const titleStyle = title_style(title, wide);
  const room = width - (wide ? spacing.lg + SIDE : 2 * spacing.lg);
  const buttons = choosing ? null : (
    <>
      <Pressable
        ref={moreRef}
        accessibilityRole="button"
        accessibilityLabel={`More options for ${title}`}
        accessibilityHint="Shows document actions"
        onPress={on_more}
        style={({ pressed }) => [s.more, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Ionicons name="ellipsis-horizontal" size={24} color={DOCUMENT_INK} accessible={false} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Listen to ${title}`}
        accessibilityHint="Opens the Reader and plays from where you left off"
        onPress={on_listen}
        style={({ pressed }) => [s.play, { opacity: pressed ? 0.8 : 1 }]}
      >
        <Ionicons name="play" size={22} color="#FFFFFF" style={s.playIcon} accessible={false} />
      </Pressable>
    </>
  );
  return (
    <View
      ref={cardRef}
      collapsable={false}
      testID={wide ? "document-list-row" : "document-grid-card"}
      style={[s.card, wide ? s.wide : { width, minHeight: 208 }, { backgroundColor: color.main }]}
    >
      <DocumentWings color={color} width={wide ? 200 : 150} style={wide ? s.wideWings : s.coverWings} />
      <Pressable
        {...(choosing
          ? {
              accessibilityRole: "checkbox" as const,
              accessibilityLabel: `Select ${title}`,
              accessibilityState: { checked: selected },
              onPress: on_toggle,
            }
          : {
              accessibilityRole: "button" as const,
              accessibilityLabel: `Open ${title}`,
              accessibilityHint: `${kind}. ${progress}. ${
                document.collection ? `In ${document.collection}. ` : ""
              }Choose Read or Listen.`,
              onPress: on_open,
            })}
        style={({ pressed }) => [s.main, wide && s.wideMain, { opacity: pressed ? 0.7 : 1 }]}
      >
        {choosing ? (
          <Ionicons
            name={selected ? "checkmark-circle" : "ellipse-outline"}
            size={30}
            color={DOCUMENT_INK}
            accessible={false}
          />
        ) : null}
        <View style={s.copy}>
          {recent ? <Text style={s.line}>Recently opened</Text> : null}
          <Text
            ref={titleRef}
            maxFontSizeMultiplier={title_growth(title, titleStyle.fontSize, room)}
            style={titleStyle}
          >
            {title}
          </Text>
          <Text style={s.line}>{progress}</Text>
          <Text style={s.line}>
            {kind}
            {document.collection ? ` · ${document.collection}` : ""}
          </Text>
        </View>
      </Pressable>
      {buttons ? <View style={wide ? s.side : s.bottom}>{buttons}</View> : null}
    </View>
  );
}

/** A long title, or on a cover a long word, is smaller, so the card stays a card. */
function title_style(title: string, wide: boolean) {
  if (wide) return title.length > 60 ? s.longTitle : s.title;
  return title.length > 40 || /\S{12}/.test(title) ? s.longCoverTitle : s.coverTitle;
}

const s = StyleSheet.create({
  card: { borderRadius: radii.lg, overflow: "hidden" },
  wide: { width: "100%", minHeight: 144, flexDirection: "row" },
  wideWings: { right: -56, top: 4 },
  coverWings: { right: -40, bottom: -30 },
  main: { flexGrow: 1, padding: spacing.lg, gap: spacing.md },
  wideMain: { flex: 1, minWidth: 0, flexDirection: "row", paddingRight: 0 },
  copy: { flexShrink: 1, gap: spacing.xs },
  title: { ...type.cardTitle, fontSize: 26, lineHeight: 32, color: DOCUMENT_INK },
  longTitle: { ...type.cardTitle, fontSize: 20, lineHeight: 26, color: DOCUMENT_INK },
  coverTitle: { ...type.cardTitle, fontSize: 22, lineHeight: 28, color: DOCUMENT_INK },
  longCoverTitle: { ...type.cardTitle, color: DOCUMENT_INK },
  line: { ...type.label, fontSize: 15, lineHeight: 21, color: DOCUMENT_INK },
  side: { width: SIDE, alignItems: "center", justifyContent: "space-between", paddingBottom: spacing.lg },
  bottom: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.md,
    paddingTop: 0,
  },
  more: {
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  play: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: DOCUMENT_INK,
  },
  // The triangle's weight is on its left, so it is nudged to look centered.
  playIcon: { marginLeft: 3 },
});
