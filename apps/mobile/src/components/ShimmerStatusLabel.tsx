import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Text } from "../design/Text";
import { useAccessibilityPreferences } from "../accessibility/AccessibilityProvider";
import { mix, useVoticTheme } from "../theme/ThemeProvider";

/** One left-to-right pass of the light, eased in and out. */
export const SWEEP_MS = 1700;
/** A short pause between passes, so the sweep reads as a gentle pulse rather than a scroll. */
const SWEEP_REST_MS = 250;
const FRAME_MS = 40;
/** How many characters on each side of the band's center catch some light. */
const BAND = 3;
/** Every word stays on screen at least this long, so quick steps never flicker past unread. */
export const MIN_WORD_MS = 500;
/** How long a word takes to slide in, or out when a new one replaces it. */
export const SWAP_MS = 220;
/** How long the label takes to fade away once the answer is finished. */
export const EXIT_MS = 200;

/** The sentence a screen reader hears for a status word, once per step. */
export function status_sentence(word: string) {
  const clean = status_word(word);
  if (clean === "Reading") return "Votic is reading your document";
  if (clean === "Writing") return "Votic is writing an answer";
  if (clean === "Transcribing") return "Votic is transcribing your question";
  if (!clean) return "Votic is working";
  return `Votic is ${clean.charAt(0).toLowerCase()}${clean.slice(1)}`;
}

/** "Thinking…" and "Thinking..." are both shown as "Thinking"; the ellipsis comes back only with Less motion. */
export function status_word(label: string) {
  return label.replace(/(?:…|\.\.\.)$/, "").trim();
}

/**
 * Where the band's center sits for a moment in the loop, in characters: off the left edge at the start of a pass,
 * off the right edge at its end, eased so it starts and lands softly. Between passes it rests off screen.
 */
export function sweep_center(elapsed: number, length: number) {
  const t = (elapsed % (SWEEP_MS + SWEEP_REST_MS)) / SWEEP_MS;
  if (t >= 1) return length + BAND;
  const eased = Easing.inOut(Easing.cubic)(t);
  return -BAND + eased * (length + BAND * 2);
}

/**
 * The last status word shown, kept briefly when its row closes. The "Thinking" row and the answer's "Writing" row
 * are separate views, so this is how "Writing" knows to slide in where "Thinking" was rather than just appear.
 */
let lastWord: { text: string; at: number } | null = null;
const HANDOFF_MS = 1200;

/** Called while a word shows (no time: still on screen) and when its row closes (with the time). */
export function remember_status_word(text: string, closedAt: number = Number.POSITIVE_INFINITY) {
  lastWord = { text, at: closedAt };
}

/** Forgets the last word, e.g. between tests. */
export function forget_status_word() {
  lastWord = null;
}

/** The word that was just showing, if a different one closed a moment ago; it's used once. */
export function take_previous_status_word(next: string, now = Date.now()) {
  const previous = lastWord;
  lastWord = null;
  return previous &&
    previous.text !== next &&
    (previous.at === Number.POSITIVE_INFINITY || now - previous.at <= HANDOFF_MS)
    ? previous.text
    : null;
}

/**
 * A status label for Votic's work ("Reading", "Thinking", "Writing", "Transcribing"…): a neutral gray word with a
 * soft band of light sweeping left to right. When the step changes, the old word slides up and fades while the
 * new one rises into the same place; every word shows for at least half a second. With `visible` false the label
 * fades away and then calls `on_hidden`. Screen readers hear each step once as a short sentence. Less motion
 * shows still text with an ellipsis ("Thinking…") and swaps words without movement.
 */
export function ShimmerStatusLabel({
  label,
  visible = true,
  on_hidden,
  compact = false,
  style,
}: {
  label: string;
  visible?: boolean;
  on_hidden?: () => void;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { reduceMotion } = useAccessibilityPreferences();
  const word = status_word(label);
  // A word handed over from the row this one replaced slides out as this one slides in.
  const [initialLeaving] = useState(() => (compact ? null : take_previous_status_word(word)));
  const [shown, setShown] = useState(() => ({ word, since: Date.now() }));
  const [leaving, setLeaving] = useState<string | null>(initialLeaving);
  const [swap] = useState(() => new Animated.Value(initialLeaving && !reduceMotion ? 0 : 1));
  const [exit] = useState(() => new Animated.Value(1));

  // Hold each word for the minimum time, then move on to the latest one.
  useEffect(() => {
    if (word === shown.word) return;
    const wait = Math.max(0, MIN_WORD_MS - (Date.now() - shown.since));
    const timer = setTimeout(() => {
      setLeaving(shown.word);
      setShown({ word, since: Date.now() });
    }, wait);
    return () => clearTimeout(timer);
  }, [word, shown]);

  // Slide the new word in (and the old one out) each time the shown word changes.
  useEffect(() => {
    // With Less motion the old word is never drawn, so there's nothing to clear.
    if (reduceMotion) {
      swap.setValue(1);
      return;
    }
    swap.setValue(0);
    const motion = Animated.timing(swap, {
      toValue: 1,
      duration: SWAP_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });
    motion.start(({ finished }) => {
      if (finished) setLeaving(null);
    });
    return () => motion.stop();
  }, [shown.word, reduceMotion, swap]);

  // Remember the word so a row that replaces this one can take over smoothly.
  useEffect(() => {
    if (compact) return;
    remember_status_word(shown.word);
    return () => remember_status_word(shown.word, Date.now());
  }, [shown.word, compact]);

  // iOS has no live regions, so the step is announced; Android's live region below reads it instead.
  const sentence = status_sentence(shown.word);
  useEffect(() => {
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(sentence);
  }, [sentence]);

  // Fade away when the work is done.
  const hiddenRef = useRef(on_hidden);
  useEffect(() => {
    hiddenRef.current = on_hidden;
  }, [on_hidden]);
  useEffect(() => {
    if (visible) {
      exit.setValue(1);
      return;
    }
    if (reduceMotion) {
      exit.setValue(0);
      hiddenRef.current?.();
      return;
    }
    const motion = Animated.timing(exit, {
      toValue: 0,
      duration: EXIT_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
      isInteraction: false,
    });
    motion.start(({ finished }) => {
      if (finished) hiddenRef.current?.();
    });
    return () => motion.stop();
  }, [visible, reduceMotion, exit]);

  const rise = swap.interpolate({ inputRange: [0, 1], outputRange: [6, 0] });
  const lift = swap.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });
  const fadeOut = swap.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  return (
    <Animated.View
      testID="shimmer-status-label"
      style={[s.row, compact && s.compact, style, { opacity: exit }]}
    >
      <View style={s.stage}>
        {leaving && !reduceMotion ? (
          <Animated.View
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            style={[s.leaving, { opacity: fadeOut, transform: [{ translateY: lift }] }]}
          >
            <StatusText word={leaving} still />
          </Animated.View>
        ) : null}
        <Animated.View style={{ opacity: swap, transform: [{ translateY: rise }] }}>
          <StatusText word={shown.word} still={reduceMotion} sentence={sentence} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

/** The word itself, lit by the sweep; `still` shows it without the light (and, for announcements, an ellipsis). */
function StatusText({ word, still, sentence }: { word: string; still: boolean; sentence?: string }) {
  const { theme } = useVoticTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const characters = Array.from(word);
  const [center, setCenter] = useState(-BAND);
  const animate = !still;
  useEffect(() => {
    if (!animate) return;
    const started = Date.now();
    const timer = setInterval(
      () => setCenter(sweep_center(Date.now() - started, characters.length)),
      FRAME_MS,
    );
    return () => clearInterval(timer);
  }, [word, characters.length, animate]);
  const { base, light } = status_colors(theme);
  const announce = sentence
    ? {
        accessibilityLabel: sentence,
        accessibilityLiveRegion: "polite" as const,
        accessibilityRole: "text" as const,
      }
    : { accessible: false };
  let children: ReactNode = reduceMotion ? `${word}…` : word;
  if (animate)
    children = characters.map((character, index) => {
      const glow = Math.max(0, 1 - Math.abs(index - center) / BAND);
      return (
        <Text key={index} style={glow > 0 ? { color: mix(base, light, glow * glow) } : undefined}>
          {character}
        </Text>
      );
    });
  return (
    <Text {...announce} style={[s.word, { color: base }]} numberOfLines={1}>
      {children}
    </Text>
  );
}

/**
 * Neutral gray at rest (readable on its own) and the page's strongest text color at the band's center, so the
 * light is clearly visible in light mode and stays soft, never glaring, in dark mode.
 */
export function status_colors(theme: { mode: string; mutedText: string; text: string; background: string }) {
  const base = theme.mode === "dark" ? mix(theme.mutedText, theme.background, 0.28) : theme.mutedText;
  return { base, light: theme.text };
}

/** A row that holds a status label at a steady height, for content that will replace it in place. */
export function StatusSlot({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.slot, style]}>{children}</View>;
}

export const statusTextStyle: TextStyle = {
  fontSize: 15,
  lineHeight: 20,
  fontWeight: "600",
  letterSpacing: 0.1,
};

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", minHeight: 44, flexShrink: 1 },
  compact: { minHeight: 20 },
  stage: { position: "relative", flexShrink: 1 },
  leaving: { position: "absolute", left: 0, top: 0 },
  word: statusTextStyle,
  slot: { minHeight: 48, justifyContent: "center" },
});
