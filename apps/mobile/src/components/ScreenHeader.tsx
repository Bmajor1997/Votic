import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ReactNode, forwardRef } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text, TextNode } from "../design/Text";
import { title_growth } from "../design/titleGrowth";
import { controlSizes, spacing, type } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";

export type ScreenHeaderVariant = "home" | "tab" | "pushed";

/**
 * The one header pattern used across Votic.
 * - `home`: the small Votic logo (passed as `brand`) at the top left, the only branding on the main screens.
 * - `tab`: Documents, Notes, Settings: a large bold title, with that page's actions on the same row.
 * - `pushed`: Statistics, settings pages and other pushed screens: a plain back arrow, then the title.
 */
export const ScreenHeader = forwardRef<
  TextNode,
  {
    variant: ScreenHeaderVariant;
    title: string;
    brand?: ReactNode;
    actions?: ReactNode;
    on_back?: () => void;
    backLabel?: string;
    backHint?: string;
  }
>(function ScreenHeader({ variant, title, brand, actions, on_back, backLabel = "Back", backHint }, titleRef) {
  const { theme } = useVoticTheme();
  const { width } = useWindowDimensions();
  const room = width - 2 * spacing.screen;
  if (variant === "home")
    return (
      <View testID="screen-header-home" style={s.homeRow}>
        {/* The logo stands in for the title; screen readers still hear which page this is. */}
        <View accessible accessibilityRole="header" accessibilityLabel={`Votic, ${title}`}>
          {brand}
        </View>
        {actions ? <View style={s.actions}>{actions}</View> : null}
      </View>
    );
  if (variant === "pushed")
    return (
      <View testID="screen-header-pushed" style={s.pushedRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          accessibilityHint={backHint}
          onPress={on_back ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))}
          hitSlop={4}
          style={({ pressed }) => [s.back, { opacity: pressed ? 0.55 : 1 }]}
        >
          <Ionicons name="arrow-back" size={24} color={theme.text} accessible={false} />
        </Pressable>
        <Text
          ref={titleRef}
          accessibilityRole="header"
          maxFontSizeMultiplier={title_growth(title, type.pushedTitle.fontSize, room - BACK_ROOM)}
          style={[s.pushedTitle, { color: theme.text }]}
        >
          {title}
        </Text>
        {actions ? <View style={s.actions}>{actions}</View> : null}
      </View>
    );
  return (
    <View testID="screen-header-tab" style={s.tabRow}>
      <Text
        ref={titleRef}
        accessibilityRole="header"
        maxFontSizeMultiplier={title_growth(title, type.pageTitle.fontSize, room)}
        style={[s.tabTitle, { color: theme.text }]}
      >
        {title}
      </Text>
      {actions ? <View style={s.actions}>{actions}</View> : null}
    </View>
  );
});

/** What the back arrow takes from a pushed title's row; part of it sits in the screen margin. */
const BACK_ROOM = controlSizes.minimumTouch + spacing.xs - spacing.md;

const s = StyleSheet.create({
  homeRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  tabRow: {
    minHeight: 56,
    paddingTop: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  tabTitle: { ...type.pageTitle, flexShrink: 1 },
  // The back arrow sits in the screen margin, so the title lines up with the content below it.
  pushedRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginLeft: -spacing.md,
  },
  back: {
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  pushedTitle: { ...type.pushedTitle, flex: 1 },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.xs, flexShrink: 0 },
});
