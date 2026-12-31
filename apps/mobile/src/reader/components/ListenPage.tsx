import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, TextStyle, useWindowDimensions, View } from "react-native";
import { useAccessibilityPreferences } from "../../accessibility/AccessibilityProvider";
import { Text } from "../../design/Text";
import { radii, spacing, typography } from "../../design/tokens";
import { useVoticTheme } from "../../theme/ThemeProvider";
import { useWalkthroughTarget } from "../../walkthrough/WalkthroughProvider";
import { spoken_sentence_type, spoken_word_block } from "../listenLook";
import { passage_tokens, spoken_word_size } from "../readerText";
import type { useListenScroll } from "../useListenScroll";
import { FindHighlight } from "./FindHighlight";

const AROUND_SCALE = 1.1;

/** The document while Votic reads it aloud: the spoken sentence very large, the ones around it smaller and softer. */
export function ListenPage({
  passages,
  index,
  wordIndex,
  readingType,
  findQuery,
  scroll,
  on_touch,
  on_sentence,
  on_pronounce,
}: {
  passages: string[];
  index: number;
  wordIndex: number;
  /** The person's own text size, font and spacing for documents. */
  readingType: TextStyle;
  /** What Find looks for, or null while it is closed. */
  findQuery: string | null;
  scroll: ReturnType<typeof useListenScroll>;
  on_touch: () => void;
  on_sentence: (index: number) => void;
  on_pronounce: (word: string) => void;
}) {
  const { theme } = useVoticTheme();
  const { highlightMode, wordEmphasis } = useAccessibilityPreferences();
  const { fontScale } = useWindowDimensions();
  const documentTarget = useWalkthroughTarget("reader.document");
  const sentenceHighlight = highlightMode === "sentence" || highlightMode === "both";
  const wordHighlight = highlightMode === "word" || highlightMode === "both";
  const { fontSize = 18, lineHeight = 30, letterSpacing = 0 } = readingType;
  const { width, height } = scroll.page;
  const spoken = passages[index] || "";
  const spokenType = useMemo(
    () => spoken_sentence_type(spoken, { fontSize, lineHeight, letterSpacing }, { width, height, fontScale }),
    [spoken, fontSize, lineHeight, letterSpacing, width, height, fontScale],
  );
  const aroundType = {
    fontSize: Math.round(fontSize * AROUND_SCALE),
    lineHeight: Math.round(lineHeight * AROUND_SCALE),
    color: sentenceHighlight ? theme.mutedText : theme.text,
  };
  const { scrollRef } = scroll;
  function spoken_sentence() {
    const tokens = passage_tokens(spoken);
    return (
      <Text
        phoneFont
        key={index}
        onLayout={(event) => scroll.measure_sentence(index, event)}
        accessibilityActions={[{ name: "fix_pronunciation", label: "Fix how the current word is said" }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === "fix_pronunciation")
            on_pronounce(tokens.find((token) => token.word === wordIndex)?.text ?? "");
        }}
        style={[
          s.spoken,
          readingType,
          spokenType,
          { color: theme.text, fontWeight: sentenceHighlight ? "700" : "400" },
        ]}
      >
        {tokens.map((token, at) =>
          token.word === null ? (
            token.text
          ) : (
            <Text
              key={at}
              onLongPress={() => on_pronounce(token.text)}
              style={
                token.word === wordIndex && wordHighlight
                  ? {
                      ...spoken_word_block(theme.isDark),
                      ...(wordEmphasis && {
                        fontWeight: "900",
                        fontSize: spoken_word_size(spokenType.fontSize),
                      }),
                    }
                  : undefined
              }
            >
              {token.text}
            </Text>
          ),
        )}
      </Text>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={(node) => {
          scrollRef.current = node;
          documentTarget(node);
        }}
        testID="reader-scroll"
        style={s.page}
        // Room for the first and last sentences to stand in the middle too.
        contentContainerStyle={{ paddingBottom: height * 0.6 }}
        scrollEventThrottle={16}
        onLayout={scroll.measure_page}
        onTouchStart={on_touch}
        {...scroll.scroll_events}
      >
        {/* The room above is inside this box, so a sentence's place in it is also its place in the scrolled page. */}
        <View testID="reader-document" style={{ paddingTop: height * 0.12 }}>
          {passages.map((passage, at) =>
            at === index && findQuery === null ? (
              spoken_sentence()
            ) : (
              <Text
                phoneFont
                key={at}
                onLayout={(event) => scroll.measure_sentence(at, event)}
                onPress={at === index ? undefined : () => on_sentence(at)}
                accessibilityHint={at === index ? undefined : "Moves listening to this sentence"}
                style={[s.around, readingType, aroundType]}
              >
                {findQuery === null ? passage : <FindHighlight text={passage} query={findQuery} />}
              </Text>
            ),
          )}
        </View>
      </ScrollView>
      {scroll.away && findQuery === null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to the spoken sentence"
          onPress={scroll.return_to_sentence}
          style={({ pressed }) => [
            s.back,
            { backgroundColor: theme.text, borderColor: theme.background, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Ionicons name="locate-outline" size={19} color={theme.background} />
          <Text style={[s.backText, { color: theme.background }]}>Back to the spoken sentence</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, marginTop: spacing.xs },
  spoken: { marginVertical: spacing.lg, paddingHorizontal: 2 },
  around: { marginVertical: spacing.sm, paddingHorizontal: 2 },
  back: {
    position: "absolute",
    bottom: spacing.sm,
    alignSelf: "center",
    maxWidth: "100%",
    minHeight: 48,
    borderRadius: radii.pill,
    borderWidth: 2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  backText: { ...typography.control, flexShrink: 1 },
});
