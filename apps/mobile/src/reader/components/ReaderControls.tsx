import { Ionicons } from "@expo/vector-icons";
import { ComponentProps, ReactNode, useRef, useState } from "react";
import { GestureResponderEvent, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../design/Text";
import { radii, spacing, typography } from "../../design/tokens";
import { useVoticTheme } from "../../theme/ThemeProvider";
import { sheetStyles } from "./sheetStyles";

type IconName = ComponentProps<typeof Ionicons>["name"];

export function Choice<T extends string>({
  label,
  value,
  current,
  on_change,
}: {
  label: string;
  value: T;
  current: T;
  on_change: (value: T) => void;
}) {
  const { theme } = useVoticTheme();
  const selected = value === current;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={() => on_change(value)}
      style={({ pressed }) => [
        s.choice,
        {
          borderColor: selected ? theme.accent : theme.controlBorder,
          backgroundColor: selected ? theme.sentenceHighlight : theme.surface,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text style={[s.choiceText, { color: selected ? theme.accentText : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Setting({ label, children }: { label: string; children: ReactNode }) {
  const { theme } = useVoticTheme();
  return (
    <View style={s.setting}>
      <Text style={[sheetStyles.settingLabel, { color: theme.mutedText }]}>{label}</Text>
      <View style={s.choiceRow}>{children}</View>
    </View>
  );
}

/** A progress bar that can be dragged or tapped, and adjusted with screen-reader actions. */
export function SeekableProgress({
  value,
  on_seek_start,
  on_seek,
}: {
  value: number;
  on_seek_start: () => void;
  on_seek: (value: number) => void;
}) {
  const { theme } = useVoticTheme();
  const [draft, setDraft] = useState<number | null>(null);
  const width = useRef(1);
  const shown = draft ?? value;
  function value_from_event(event: GestureResponderEvent) {
    return Math.max(0, Math.min(1, event.nativeEvent.locationX / width.current));
  }
  function begin(event: GestureResponderEvent) {
    const next = value_from_event(event);
    on_seek_start();
    setDraft(next);
  }
  function move(event: GestureResponderEvent) {
    setDraft(value_from_event(event));
  }
  function finish(event: GestureResponderEvent) {
    const next = value_from_event(event);
    setDraft(null);
    on_seek(next);
  }
  function adjust(direction: "increment" | "decrement") {
    on_seek_start();
    on_seek(Math.max(0, Math.min(1, value + (direction === "increment" ? 0.05 : -0.05))));
  }
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Document playback position"
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.round(shown * 100),
        text: `${Math.round(shown * 100)} percent`,
      }}
      accessibilityActions={[
        { name: "increment", label: "Move forward" },
        { name: "decrement", label: "Move backward" },
      ]}
      onAccessibilityAction={(event) => {
        const name = event.nativeEvent.actionName;
        if (name === "increment" || name === "decrement") adjust(name);
      }}
      onLayout={(event) => {
        width.current = Math.max(1, event.nativeEvent.layout.width);
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={begin}
      onResponderMove={move}
      onResponderRelease={finish}
      onResponderTerminate={finish}
      onResponderTerminationRequest={() => false}
      style={s.seekTarget}
    >
      {/* Touches land on the target itself, so a place on the bar is measured from its own left edge. */}
      <View pointerEvents="none" style={[s.track, { backgroundColor: theme.controlBorder }]}>
        <View
          style={[s.fill, { backgroundColor: theme.accentText, width: `${shown * 100}%` as `${number}%` }]}
        />
        <View
          style={[
            s.seekThumb,
            {
              backgroundColor: theme.accentText,
              borderColor: theme.background,
              left: `${shown * 100}%` as `${number}%`,
            },
          ]}
        />
      </View>
    </View>
  );
}

export function VoiceChoice({
  name,
  detail,
  selected,
  previewing,
  on_preview,
  on_select,
}: {
  name: string;
  /** Accent and connection needs, e.g. "British English", read after the name. */
  detail?: string;
  selected: boolean;
  previewing: boolean;
  on_preview: () => void;
  on_select: () => void;
}) {
  const { theme } = useVoticTheme();
  return (
    <View
      style={[
        s.voiceChoice,
        {
          borderColor: selected ? theme.accent : theme.controlBorder,
          backgroundColor: selected ? theme.sentenceHighlight : theme.surface,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={previewing ? `Stop ${name} voice preview` : `Preview ${name} voice`}
        onPress={on_preview}
        style={({ pressed }) => [
          s.voicePreview,
          { backgroundColor: selected ? theme.accent : theme.surfaceMuted, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Ionicons
          name={previewing ? "stop" : "play"}
          size={18}
          color={selected ? "#FFF" : theme.accentText}
        />
      </Pressable>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={detail ? `Select ${name} voice, ${detail}` : `Select ${name} voice`}
        onPress={on_select}
        style={({ pressed }) => [s.voiceSelect, { opacity: pressed ? 0.7 : 1 }]}
      >
        <View style={s.voiceCopy}>
          <Text style={[s.voiceName, { color: selected ? theme.accentText : theme.text }]}>{name}</Text>
          {detail ? <Text style={[s.voiceDetail, { color: theme.mutedText }]}>{detail}</Text> : null}
        </View>
        {selected ? <Ionicons name="checkmark-circle" size={19} color={theme.accentText} /> : null}
      </Pressable>
    </View>
  );
}

export function ToolButton({
  icon,
  label,
  accessibilityLabel,
  active,
  on_press,
}: {
  icon: IconName;
  label: string;
  /** Spoken name when it should differ from the visible label. */
  accessibilityLabel?: string;
  active: boolean;
  on_press: () => void;
}) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ expanded: active }}
      onPress={on_press}
      style={({ pressed }) => [
        s.tool,
        { backgroundColor: active ? theme.sentenceHighlight : "transparent", opacity: pressed ? 0.65 : 1 },
      ]}
    >
      <Ionicons name={icon} size={22} color={active ? theme.accentText : theme.text} />
      <Text style={[s.toolLabel, { color: active ? theme.accentText : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  setting: { gap: spacing.sm },
  choiceRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  choice: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    alignItems: "center",
    justifyContent: "center",
    flexGrow: 1,
  },
  choiceText: { ...typography.control },
  seekTarget: { minHeight: 48, justifyContent: "center", marginHorizontal: spacing.sm },
  track: { height: 8, borderRadius: 4 },
  fill: { height: "100%", borderRadius: 4 },
  seekThumb: {
    position: "absolute",
    top: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    marginLeft: -10,
  },
  voiceChoice: {
    width: "100%",
    minHeight: 54,
    borderWidth: 1,
    borderRadius: radii.md,
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.xs,
  },
  voicePreview: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  voiceSelect: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  voiceCopy: { flex: 1, gap: 2 },
  voiceDetail: { fontSize: 13, lineHeight: 18 },
  voiceName: { ...typography.control, fontSize: 15 },
  // The row wraps at a large text size, so no label is cut.
  tool: {
    flexGrow: 1,
    minWidth: 60,
    minHeight: 52,
    paddingHorizontal: 2,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  toolLabel: { fontSize: 12, fontWeight: "700" },
});
