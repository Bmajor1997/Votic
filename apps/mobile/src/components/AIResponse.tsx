import { useEffect, useState, type ReactNode } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Text } from "../design/Text";
import { useAccessibilityPreferences } from "../accessibility/AccessibilityProvider";
import { ShimmerStatusLabel } from "./ShimmerStatusLabel";
import { LeadText, RevealingText, type TextLead } from "./RevealingText";
import { lay_down_text, readable_ai_text, type TextRevealFrame } from "./textReveal";
import { useVoticTheme } from "../theme/ThemeProvider";
import { ask_status } from "../ask/askStatus";
import { answer_lead_length, answer_lead_type } from "../ask/answerLead";

/** The room beside an answer on the Ask screen, which is never less than in the Reader's Ask panel. */
const ANSWER_MARGINS = 48;

/**
 * Reveal completed answers in reading order; the complete answer remains available to assistive technology.
 * While the answer is being written, its status row comes first, in the same place and at the same height as
 * the AIThinking row it replaces, so the word ("Reading", "Thinking"…) turns into "Writing" where it already is
 * instead of dropping below. When the answer is done, "Writing" fades away and `header` (a source line or title)
 * fades in where it was.
 */
export function AIResponse({
  text: raw,
  style,
  animate = true,
  header,
  leads = false,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  animate?: boolean;
  /** Show the answer's short first sentence large, when it has one. */
  leads?: boolean;
  header?: ReactNode;
}) {
  const text = readable_ai_text(raw);
  const { reduceMotion } = useAccessibilityPreferences();
  const lead = useAnswerLead(text, leads);
  const [frame, setFrame] = useState<TextRevealFrame>({
    text,
    visible: "",
    highlightStart: 0,
    complete: false,
  });
  const [skippedText, setSkippedText] = useState<string | null>(null);
  const skipped = skippedText === text;
  const complete = reduceMotion || !animate || skipped || (frame.text === text && frame.complete);
  useEffect(() => {
    if (reduceMotion || !animate || skipped) return;
    return lay_down_text(text, { on_frame: setFrame, on_complete: () => {} });
  }, [text, reduceMotion, animate, skipped]);
  const instant = reduceMotion || !animate || skipped;
  return (
    <View style={s.response}>
      <AnswerStatus
        complete={complete}
        skipped={instant}
        header={header}
        holds={leads}
        on_skip={() => setSkippedText(text)}
      />
      {reduceMotion || !animate || skipped ? (
        <Text selectable accessibilityLabel={text} style={style}>
          {lead ? <LeadText text={text} lead={lead} /> : text}
        </Text>
      ) : (
        <RevealingText
          frame={frame.text === text ? frame : { text, visible: "", highlightStart: 0, complete: false }}
          style={style}
          lead={lead}
        />
      )}
    </View>
  );
}
function useAnswerLead(text: string, leads: boolean): TextLead | undefined {
  const { width, fontScale } = useWindowDimensions();
  const { textSize } = useAccessibilityPreferences();
  const length = leads ? answer_lead_length(text) : 0;
  if (!length) return undefined;
  const style = answer_lead_type(text.slice(0, length), textSize, {
    width: width - ANSWER_MARGINS,
    fontScale,
  });
  // Its line break belongs to it, so its last line keeps the height of large text on Android.
  return { length: length + 1, style };
}
/** The slot above the answer: "Writing" while it's written, a short fade when it's done, then the source line. */
function AnswerStatus({
  complete,
  skipped,
  header,
  holds,
  on_skip,
}: {
  complete: boolean;
  /** No fade: Less motion, a saved answer, or Show all. */
  skipped: boolean;
  header?: ReactNode;
  /** Keep the row's space even without a header. */
  holds: boolean;
  on_skip: () => void;
}) {
  const { theme } = useVoticTheme();
  const [phase, setPhase] = useState<"writing" | "leaving" | "done">(complete ? "done" : "writing");
  if (!complete && phase !== "writing") setPhase("writing");
  if (complete && phase === "writing") setPhase(skipped ? "done" : "leaving");
  const [faded, setFaded] = useState(false);
  const [wrote] = useState(phase === "writing");
  // The header, or an empty space, takes the exact height of the row it replaces, so the answer below never moves.
  const slot = header || (holds && wrote) ? s.statusSlot : undefined;
  if (phase === "done")
    return faded ? <FadeIn style={slot}>{header}</FadeIn> : <View style={wrote && slot}>{header}</View>;
  return (
    <View style={[s.statusRow, s.statusRowHeight]}>
      <ShimmerStatusLabel
        label="Writing"
        visible={phase === "writing"}
        on_hidden={() => {
          setFaded(true);
          setPhase("done");
        }}
      />
      {phase === "writing" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show full response"
          onPress={on_skip}
          style={s.skip}
        >
          <Text style={[s.status, { color: theme.accentText }]}>Show all</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function AIThinking({
  summary = false,
  question = "",
  grounded = false,
}: {
  summary?: boolean;
  question?: string;
  grounded?: boolean;
}) {
  // Same row shape as the answer's "Writing" row, so the word changes in place when the answer arrives.
  return (
    <View style={[s.statusRow, s.statusRowHeight]}>
      <ShimmerStatusLabel label={summary ? "Summarizing" : ask_status(question, grounded)} />
    </View>
  );
}

/** Fades content in where a status label just was. */
function FadeIn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const motion = Animated.timing(opacity, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    motion.start();
    return () => motion.stop();
  }, [opacity]);
  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}

const s = StyleSheet.create({
  response: { gap: 4 },
  statusRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  // A row: only its height is set, so the word stays at the left where the answer starts.
  statusRowHeight: { minHeight: 48 },
  // Matches the "Show all" button's height, so the label sits at the same height in the thinking and writing rows.
  statusSlot: { minHeight: 48, justifyContent: "center" },
  status: { fontSize: 13 },
  skip: { minHeight: 48, paddingHorizontal: 8, justifyContent: "center" },
});
