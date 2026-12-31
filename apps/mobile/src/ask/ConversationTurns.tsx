import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "../design/Text";
import { controlSizes, radii, spacing, typography } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";
import type { Turn } from "./conversationTurns";
import type { ConversationScroll } from "./useConversationScroll";

/**
 * A conversation in turns. The latest turn is at least as tall as the space it is shown in, so its question can sit
 * at the top while the answer is still short, and nothing has to move as the answer grows.
 */
export function ConversationTurns({
  turns,
  scroll,
  style,
}: {
  turns: Turn<ReactNode>[];
  scroll: ConversationScroll;
  style?: StyleProp<ViewStyle>;
}) {
  return turns.map(({ id, views }, index) => {
    const latest = index === turns.length - 1;
    return (
      <View
        // Not its position: a summary moves down when it is made again, and the turns it passes must not start over.
        key={id}
        testID={latest ? "latest-turn" : undefined}
        // Android would otherwise leave this view out, and its position could not be read.
        collapsable={false}
        onLayout={
          latest ? (event) => scroll.place_turn(id, index === 0 ? 0 : event.nativeEvent.layout.y) : undefined
        }
        style={[style, latest && index > 0 && { minHeight: scroll.height }]}
      >
        {views}
      </View>
    );
  });
}

/** Offers the newest answer to someone who is reading an earlier one, instead of pulling them away from it. */
export function NewAnswerButton({ scroll }: { scroll: ConversationScroll }) {
  const { theme } = useVoticTheme();
  if (!scroll.new_answer) return null;
  return (
    <View pointerEvents="box-none" accessibilityLiveRegion="polite" style={s.place}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New answer"
        accessibilityHint="Goes to the latest answer"
        onPress={scroll.show_latest}
        style={({ pressed }) => [s.button, { backgroundColor: theme.accent, opacity: pressed ? 0.8 : 1 }]}
      >
        <Ionicons accessible={false} name="arrow-down" size={18} color={theme.onAccent} />
        <Text style={[s.label, { color: theme.onAccent }]}>New answer</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  place: { position: "absolute", left: 0, right: 0, bottom: spacing.sm, alignItems: "center" },
  button: {
    minHeight: controlSizes.minimumTouch,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  label: { ...typography.control },
});
