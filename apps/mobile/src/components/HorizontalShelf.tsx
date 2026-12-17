import { ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { spacing } from "../design/tokens";

/** A horizontal row that runs to the screen edges, so the next card peeks in and shows there's more. */
export function HorizontalShelf({
  children,
  testID = "home-horizontal-shelf",
}: {
  children: ReactNode;
  testID?: string;
}) {
  return (
    <ScrollView
      testID={testID}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.shelf}
      contentContainerStyle={s.content}
    >
      {children}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  shelf: { marginHorizontal: -spacing.screen },
  content: { paddingHorizontal: spacing.screen, paddingVertical: spacing.xs, gap: spacing.md },
});
