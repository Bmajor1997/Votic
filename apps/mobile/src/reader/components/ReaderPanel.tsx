import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useAccessibilityPreferences } from "../../accessibility/AccessibilityProvider";
import { VoticLogo } from "../../components/VoticLogo";
import { Text } from "../../design/Text";
import { radii, spacing, typography } from "../../design/tokens";
import { ModeMotion } from "../../motion/ModeMotion";
import { PlaybackMorph } from "../../motion/PlaybackMorph";
import { format_playback_rate } from "../../playback/rates";
import { ThemeColors, useVoticTheme } from "../../theme/ThemeProvider";
import { useWalkthrough, useWalkthroughTarget } from "../../walkthrough/WalkthroughProvider";
import { time_left_label } from "../listenLook";
import { clock_label, passages_left_label } from "../readerText";
import { SeekableProgress, ToolButton } from "./ReaderControls";
import type { ReaderSheet } from "./ReaderSettingsSheet";

/** Above this text size, or on a short screen, Play comes before the voice and speed so it needs no scrolling. */
export const LARGE_TEXT = 1.3;
/** The Votic mark keeps its own colors on the blue button, so it has a white disc of its own. */
const MARK_COLORS = { isDark: false, surface: "#FFFFFF" };

type Narration = {
  playing: boolean;
  on_toggle: () => void;
  atStart: boolean;
  atEnd: boolean;
  empty: boolean;
  on_previous: () => void;
  on_next: () => void;
  elapsedSeconds: number;
  totalSeconds: number;
  passagesLeft: number;
  rate: number;
  voiceName: string;
  on_seek_start: () => void;
  on_seek: (value: number) => void;
  on_pronounce: () => void;
};

/** The Reader's controls in one dark panel. Read has only Ask and the reading tools; Listen adds the narration's. */
export function ReaderPanel({
  narration,
  progress,
  maxHeight,
  expanded,
  on_expanded,
  sheet,
  on_sheet,
  saving,
  saved,
  on_bookmark,
  on_ask,
}: {
  /** Null in Read. */
  narration: Narration | null;
  progress: number;
  /** Taller controls, at a large text size, scroll inside the panel. */
  maxHeight: number;
  expanded: boolean;
  on_expanded: (expanded: boolean) => void;
  sheet: ReaderSheet;
  on_sheet: (sheet: ReaderSheet) => void;
  saving: boolean;
  saved: boolean;
  on_bookmark: () => void;
  on_ask: () => void;
}) {
  const { theme } = useVoticTheme();
  const { fontScale } = useWindowDimensions();
  const walkthrough = useWalkthrough();
  const progressTarget = useWalkthroughTarget("reader.progress");
  const askTarget = useWalkthroughTarget("reader.ask");
  const moreTarget = useWalkthroughTarget("reader.more");
  const toolsTarget = useWalkthroughTarget("reader.tools");
  const more = narration
    ? ["Expand listening controls", "Collapse listening controls"]
    : ["Show reading tools", "Hide reading tools"];
  return (
    <View
      style={[
        s.panel,
        {
          backgroundColor: theme.surface,
          borderColor: theme.highContrast ? theme.border : theme.controlBorder,
        },
      ]}
    >
      <ScrollView
        testID="reader-panel"
        style={{ maxHeight, flexGrow: 0 }}
        contentContainerStyle={s.content}
        bounces={false}
        persistentScrollbar
      >
        {narration ? (
          <View ref={progressTarget} collapsable={false}>
            <View style={s.times}>
              <Text style={[s.time, { color: theme.text }]}>{clock_label(narration.elapsedSeconds)}</Text>
              <Text style={[s.time, { color: theme.mutedText }]}>{Math.round(progress * 100)}% read</Text>
              <Text style={[s.time, { color: theme.text }]}>
                {time_left_label(narration.totalSeconds - narration.elapsedSeconds)}
              </Text>
            </View>
            <SeekableProgress
              value={progress}
              on_seek_start={narration.on_seek_start}
              on_seek={narration.on_seek}
            />
          </View>
        ) : null}
        <ModeMotion key={narration ? "listen" : "read"} listening={Boolean(narration)}>
          <View style={s.controls}>
            {narration ? (
              <View style={fontScale > LARGE_TEXT ? s.playFirst : s.voiceFirst}>
                <VoiceAndSpeed narration={narration} on_sheet={on_sheet} />
                <Transport narration={narration} />
              </View>
            ) : null}
            <View style={s.askRow}>
              <Pressable
                ref={askTarget}
                accessibilityRole="button"
                accessibilityLabel="Ask about this part"
                onPress={on_ask}
                style={({ pressed }) => [
                  s.ask,
                  {
                    backgroundColor: theme.accent,
                    borderColor: theme.controlBorder,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={s.mark}
                >
                  <ThemeColors colors={MARK_COLORS}>
                    <VoticLogo compact markOnly progress={progress} />
                  </ThemeColors>
                </View>
                <Text style={[s.askText, { color: theme.onAccent }]}>Ask about this part</Text>
              </Pressable>
              <Pressable
                ref={moreTarget}
                accessibilityRole="button"
                accessibilityLabel={more[expanded ? 1 : 0]}
                accessibilityState={{ expanded }}
                onPress={() => {
                  if (!expanded) walkthrough.pressed("reader.more");
                  on_expanded(!expanded);
                }}
                style={({ pressed }) => [s.more, { opacity: pressed ? 0.62 : 1 }]}
              >
                <Text style={[s.moreText, { color: theme.text }]}>{expanded ? "Less" : "More"}</Text>
                <Ionicons name={expanded ? "chevron-down" : "chevron-up"} size={18} color={theme.text} />
              </Pressable>
            </View>
          </View>
        </ModeMotion>
        {expanded ? (
          <View ref={toolsTarget} collapsable={false} style={[s.tools, { borderTopColor: theme.border }]}>
            {narration ? (
              <Text style={[s.time, s.passagesLeft, { color: theme.mutedText }]}>
                {passages_left_label(narration.passagesLeft)}
              </Text>
            ) : null}
            <ToolButton
              icon="text-outline"
              label="Text"
              active={sheet === "text"}
              on_press={() => on_sheet("text")}
            />
            <ToolButton
              icon="color-palette-outline"
              label="Color"
              active={sheet === "color"}
              on_press={() => on_sheet("color")}
            />
            {narration ? (
              // Both are about the spoken text, so they belong to Listen.
              <>
                <ToolButton
                  icon="eye-outline"
                  label="Focus"
                  active={sheet === "focus"}
                  on_press={() => on_sheet("focus")}
                />
                <ToolButton
                  icon="chatbubble-ellipses-outline"
                  label="Pronounce"
                  accessibilityLabel="Pronounce: fix how the current word is said"
                  active={false}
                  on_press={narration.on_pronounce}
                />
              </>
            ) : null}
            <ToolButton
              icon={saved ? "bookmark" : "bookmark-outline"}
              label="Bookmark"
              active={saving}
              on_press={on_bookmark}
            />
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function VoiceAndSpeed({
  narration,
  on_sheet,
}: {
  narration: Narration;
  on_sheet: (sheet: ReaderSheet) => void;
}) {
  const voiceTarget = useWalkthroughTarget("reader.voice");
  const speed = format_playback_rate(narration.rate);
  return (
    <View style={s.pills}>
      <Pill
        target={voiceTarget}
        accessibilityLabel={`Voice: ${narration.voiceName}. Change voice`}
        on_press={() => on_sheet("voice")}
      >
        Voice: {narration.voiceName}
      </Pill>
      <Pill accessibilityLabel={`Playback speed ${speed}`} on_press={() => on_sheet("listen")}>
        Speed {speed}
      </Pill>
    </View>
  );
}

function Pill({
  target,
  accessibilityLabel,
  on_press,
  children,
}: {
  target?: ComponentProps<typeof Pressable>["ref"];
  accessibilityLabel: string;
  on_press: () => void;
  children: ReactNode;
}) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      ref={target}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={on_press}
      style={({ pressed }) => [s.pill, { borderColor: theme.controlBorder, opacity: pressed ? 0.7 : 1 }]}
    >
      <Text style={[s.pillText, { color: theme.text }]}>{children}</Text>
    </Pressable>
  );
}

/** Back, Play or Pause, and forward. */
function Transport({ narration }: { narration: Narration }) {
  const { theme } = useVoticTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const playTarget = useWalkthroughTarget("reader.play");
  const { playing, atStart, atEnd, empty } = narration;
  return (
    <View style={s.transport}>
      <Pressable
        disabled={atStart}
        accessibilityRole="button"
        accessibilityLabel="Previous passage"
        onPress={narration.on_previous}
        style={({ pressed }) => [s.step, { opacity: atStart ? 0.4 : pressed ? 0.55 : 1 }]}
      >
        <Ionicons name="play-skip-back" size={30} color={theme.text} />
      </Pressable>
      <Pressable
        ref={playTarget}
        accessibilityRole="button"
        accessibilityLabel={playing ? "Pause" : "Play"}
        onPress={narration.on_toggle}
        style={({ pressed }) => [
          s.play,
          { backgroundColor: theme.playButton },
          !reduceMotion && { transform: [{ scale: pressed ? 0.96 : 1 }] },
        ]}
      >
        <PlaybackMorph playing={playing} size={36} color={theme.playIcon} />
      </Pressable>
      <Pressable
        disabled={empty}
        accessibilityRole="button"
        accessibilityLabel={atEnd ? "Finish document" : "Next passage"}
        onPress={narration.on_next}
        style={({ pressed }) => [s.step, { opacity: empty ? 0.4 : pressed ? 0.55 : 1 }]}
      >
        <Ionicons name={atEnd ? "checkmark" : "play-skip-forward"} size={30} color={theme.text} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  panel: {
    borderWidth: 1,
    borderRadius: radii.sheet,
    overflow: "hidden",
    marginHorizontal: -spacing.sm,
    marginBottom: spacing.sm,
  },
  content: { padding: spacing.md },
  times: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  time: { fontSize: 14, fontWeight: "700" },
  controls: { gap: spacing.md },
  voiceFirst: { gap: spacing.md },
  playFirst: { gap: spacing.md, flexDirection: "column-reverse" },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  pill: {
    flexGrow: 1,
    minHeight: 48,
    maxWidth: "100%",
    borderWidth: 1,
    borderRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  pillText: { ...typography.control, fontSize: 15, textAlign: "center" },
  transport: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xxl,
  },
  step: { width: 56, height: 56, alignItems: "center", justifyContent: "center" },
  play: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
  askRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  ask: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 26,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  askText: { ...typography.control, flexShrink: 1 },
  mark: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  more: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  moreText: { fontSize: 14, fontWeight: "700" },
  tools: { borderTopWidth: 1, flexDirection: "row", flexWrap: "wrap", marginTop: spacing.md, paddingTop: 4 },
  passagesLeft: { width: "100%", textAlign: "center", paddingVertical: spacing.xs },
});
