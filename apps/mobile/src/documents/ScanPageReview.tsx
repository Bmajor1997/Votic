import { UsageLimitNoticeCard, useUsageLimitNotice } from "../subscription/UsageLimitNotice";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../design/Text";
import { radii, type } from "../design/tokens";
import { ScanDraft } from "./scanDraftModel";
import { SCAN_COLORS } from "./scanStyles";

type Props = {
  /** The scanner's one limit notice, so its Votic Plus sheet opens once whichever view is showing. */
  limitNotice: ReturnType<typeof useUsageLimitNotice>;
  draft: ScanDraft;
  selected: string;
  busy: boolean;
  progress: string | null;
  on_select: (id: string) => void;
  on_title: (text: string) => void;
  on_add: () => void;
  on_retake: () => void;
  on_rotate: () => void;
  on_move: (direction: -1 | 1) => void;
  on_remove: () => void;
  on_finish: () => void;
};
/** A compact, scrollable page collection. The numbered strip is the document's reading order. */
export function ScanPageReview(props: Props) {
  const index = props.draft.pages.findIndex((p) => p.id === props.selected);
  return (
    <ScrollView style={s.panel} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={s.title}>
        One scan. One document.
      </Text>
      <Text style={s.copy}>
        Page {index + 1} of {props.draft.pages.length}. Add all your sheets before finishing.
      </Text>
      <ScrollView
        horizontal
        contentContainerStyle={s.thumbnails}
        accessibilityLabel="Scanned pages in reading order"
      >
        {props.draft.pages.map((page, at) => (
          <Pressable
            key={page.id}
            accessibilityRole="button"
            accessibilityLabel={`Select page ${at + 1}`}
            accessibilityState={{ selected: props.selected === page.id, disabled: props.busy }}
            disabled={props.busy}
            onPress={() => props.on_select(page.id)}
            style={[s.thumbnail, props.selected === page.id && s.selected]}
          >
            <Image source={{ uri: page.uri }} style={s.photo} resizeMode="contain" />
            <Text style={s.copy}>Page {at + 1}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Text style={s.label}>Document title</Text>
      <TextInput
        accessibilityLabel="Scanned document title"
        value={props.draft.title}
        maxLength={120}
        editable={!props.busy}
        onChangeText={props.on_title}
        style={s.input}
        placeholder="Name this document"
        placeholderTextColor={SCAN_COLORS.mutedText}
      />
      <View style={s.actions}>
        <ScanAction label="Retake page" on_press={props.on_retake} disabled={props.busy} />
        <ScanAction label="Rotate page" on_press={props.on_rotate} disabled={props.busy} />
        <ScanAction label="Remove page" on_press={props.on_remove} disabled={props.busy} />
        <ScanAction
          label="Move page earlier"
          on_press={() => props.on_move(-1)}
          disabled={props.busy || index < 1}
        />
        <ScanAction
          label="Move page later"
          on_press={() => props.on_move(1)}
          disabled={props.busy || index >= props.draft.pages.length - 1}
        />
      </View>
      <View style={s.actions}>
        <ScanAction label="Add another page" on_press={props.on_add} disabled={props.busy} />
        <ScanAction
          label={props.progress || "Finish scan"}
          on_press={props.on_finish}
          disabled={props.busy}
          primary
        />
      </View>
      <Text accessibilityLiveRegion="polite" style={s.copy}>
        {props.progress || "Finish scan checks the text from every page before saving one document."}
      </Text>
      <UsageLimitNoticeCard {...props.limitNotice} />
    </ScrollView>
  );
}
export function ScanAction({
  label,
  on_press,
  disabled,
  primary = false,
}: {
  label: string;
  on_press: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={on_press}
      style={[s.action, primary && s.primary, disabled && { opacity: 0.5 }]}
    >
      <Text style={[s.actionText, primary && { color: SCAN_COLORS.background }]}>{label}</Text>
    </Pressable>
  );
}
const s = StyleSheet.create({
  panel: { flexGrow: 0, maxHeight: "62%", backgroundColor: SCAN_COLORS.background },
  content: { padding: 16, gap: 12 },
  title: { ...type.sectionTitle, color: SCAN_COLORS.text, fontSize: 21, lineHeight: 28 },
  copy: { color: SCAN_COLORS.mutedText, fontSize: 14, lineHeight: 21 },
  label: { color: "#FFF", fontSize: 15, fontWeight: "700" },
  input: {
    color: "#FFF",
    borderWidth: 1,
    borderColor: SCAN_COLORS.controlBorder,
    borderRadius: radii.md,
    padding: 12,
    minHeight: 48,
    fontSize: 16,
  },
  thumbnails: { gap: 10 },
  thumbnail: {
    padding: 6,
    borderWidth: 2,
    borderColor: SCAN_COLORS.controlBorder,
    borderRadius: radii.sm,
    gap: 4,
  },
  selected: { borderColor: "#FFF", backgroundColor: SCAN_COLORS.surfaceMuted },
  photo: { width: 64, height: 70 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: SCAN_COLORS.controlBorder,
    justifyContent: "center",
    flexGrow: 1,
  },
  primary: { backgroundColor: "#FFF", borderColor: "#FFF" },
  actionText: { color: "#FFF", fontSize: 15, fontWeight: "700", textAlign: "center" },
});
