import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, Ref } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { AnimatedText, TextNode } from "../../design/Text";
import { spacing } from "../../design/tokens";
import { FeedbackPop } from "../../motion/FeedbackPop";
import { useVoticTheme } from "../../theme/ThemeProvider";
import { useWalkthroughTarget } from "../../walkthrough/WalkthroughProvider";
import { sheetStyles } from "./sheetStyles";

/** How the title is set here and while it travels from the document's card (see ReaderTitleBridge). */
export const readerTitle = {
  style: { fontSize: 19, lineHeight: 24, fontWeight: "800", textAlign: "center" },
  numberOfLines: 2,
  maxFontSizeMultiplier: 1.5,
} as const;

/** The Reader's top row: close, the document's title, and the bookmark. */
export function ReaderHeader({
  title,
  titleNode,
  titleOpacity,
  on_close,
  saved,
  on_bookmark,
  bookmarkTrigger,
  on_height,
}: {
  title: string;
  titleNode: Ref<TextNode>;
  titleOpacity: Animated.WithAnimatedValue<number>;
  on_close: () => void;
  /** This passage is in Notes already. */
  saved: boolean;
  on_bookmark: () => void;
  bookmarkTrigger: ComponentProps<typeof FeedbackPop>["trigger"];
  on_height: (height: number) => void;
}) {
  const { theme } = useVoticTheme();
  const closeTarget = useWalkthroughTarget("reader.close");
  const bookmarkTarget = useWalkthroughTarget("reader.bookmark");
  return (
    <View style={s.row} onLayout={(event) => on_height(event.nativeEvent.layout.height)}>
      <Pressable
        ref={closeTarget}
        accessibilityRole="button"
        accessibilityLabel="Close reader"
        onPress={on_close}
        style={({ pressed }) => [sheetStyles.iconButton, { opacity: pressed ? 0.55 : 1 }]}
      >
        <Ionicons name="chevron-down" size={27} color={theme.text} />
      </Pressable>
      <AnimatedText
        ref={titleNode}
        accessibilityRole="header"
        // The size is limited here, so a long title leaves room for the document. Screen readers say all of it.
        numberOfLines={readerTitle.numberOfLines}
        maxFontSizeMultiplier={readerTitle.maxFontSizeMultiplier}
        style={[readerTitle.style, s.title, { color: theme.text, opacity: titleOpacity }]}
      >
        {title}
      </AnimatedText>
      <Pressable
        ref={bookmarkTarget}
        accessibilityRole="button"
        accessibilityLabel={saved ? "Edit saved passage" : "Save current passage"}
        accessibilityState={{ selected: saved }}
        onPress={on_bookmark}
        style={({ pressed }) => [sheetStyles.iconButton, { opacity: pressed ? 0.55 : 1 }]}
      >
        <FeedbackPop trigger={bookmarkTrigger}>
          <Ionicons name={saved ? "bookmark" : "bookmark-outline"} size={24} color={theme.text} />
        </FeedbackPop>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  row: { minHeight: 56, paddingVertical: spacing.xs, flexDirection: "row", alignItems: "center", gap: 4 },
  title: { flex: 1 },
});
