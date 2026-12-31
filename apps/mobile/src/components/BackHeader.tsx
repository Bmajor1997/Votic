import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Text } from "../design/Text";
import { spacing, type } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";
import { ScreenHeader } from "./ScreenHeader";

/**
 * The top bar of a pushed screen that scrolls its own content: the shared pushed header (a plain back arrow and
 * the title), with an optional one-line subtitle under it.
 */
export function BackHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const { theme } = useVoticTheme();
  return (
    <View style={s.header}>
      <ScreenHeader variant="pushed" title={title} on_back={() => router.back()} />
      {subtitle ? <Text style={[s.subtitle, { color: theme.mutedText }]}>{subtitle}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  header: { paddingHorizontal: spacing.screen, paddingTop: spacing.sm, paddingBottom: spacing.xs },
  subtitle: { ...type.meta, marginTop: -spacing.xs },
});
