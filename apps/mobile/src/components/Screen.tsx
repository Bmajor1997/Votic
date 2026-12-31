import { spacing } from "../design/tokens";
import { UsageLimitNotice } from "../subscription/UsageLimitNotice";
import { MotionFeedbackNotice } from "../motion/MotionFeedback";
import { PropsWithChildren, ReactNode, useCallback, useEffect, useRef } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  AccessibilityInfo,
  Animated,
  findNodeHandle,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text, TextNode } from "../design/Text";
import { useFocusEffect } from "expo-router";
import { useOptionalWalkthrough } from "../walkthrough/WalkthroughProvider";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVoticTheme } from "../theme/ThemeProvider";
import { FadingScrollView } from "./FadingScrollView";
import { ScreenHeader, ScreenHeaderVariant } from "./ScreenHeader";
import { useSettingsSaveFailed } from "../storage/settingsSaves";
import { useDocumentLibrary } from "../documents/DocumentLibraryProvider";
import { useDocumentTransition } from "../navigation/DocumentTransitionProvider";

export function Screen({
  title,
  children,
  variant = "tab",
  hideTitle = false,
  titleAction,
  brand,
  floatingAction,
  on_back,
  backLabel,
  backHint,
  focusTitle = false,
}: PropsWithChildren<{
  title: string;
  /** Which header: Home's logo, a main tab's large title, or a pushed screen's back arrow and title. */
  variant?: ScreenHeaderVariant;
  /** No header at all, for screens that draw their own. */
  hideTitle?: boolean;
  /** The page's actions, on the same row as its title. */
  titleAction?: ReactNode;
  /** Home's logo. */
  brand?: ReactNode;
  floatingAction?: ReactNode;
  on_back?: () => void;
  backLabel?: string;
  backHint?: string;
  /** Moves screen-reader focus to the title when the page opens (settings pages). */
  focusTitle?: boolean;
}>) {
  const { theme } = useVoticTheme();
  const { persistenceError: libraryError } = useDocumentLibrary();
  const settingsFailed = useSettingsSaveFailed();
  const persistenceError =
    libraryError ??
    (settingsFailed
      ? "Votic could not save your latest settings. They work until you close Votic. Free device storage and change the setting again."
      : null);
  const transition = useDocumentTransition();
  const scrollRef = useRef<ScrollView>(null);
  const offset = useRef(0);
  const heading = useRef<TextNode>(null);
  useEffect(() => {
    // findNodeHandle isn't supported on web, where the browser keeps focus on its own.
    if (!focusTitle || Platform.OS === "web") return;
    const frame = requestAnimationFrame(() => {
      const handle = heading.current ? findNodeHandle(heading.current) : null;
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    });
    return () => cancelAnimationFrame(frame);
  }, [title, focusTitle]);
  // While this screen is showing, the walkthrough can scroll it to bring a control below the fold into view.
  const register_scroller = useOptionalWalkthrough()?.register_scroller;
  useFocusEffect(
    useCallback(() => {
      if (!register_scroller) return;
      register_scroller((by) =>
        scrollRef.current?.scrollTo({ y: Math.max(0, offset.current + by), animated: false }),
      );
      return () => register_scroller(null);
    }, [register_scroller]),
  );
  const screenOpacity = transition.progress.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [1, 0.88, 0.04],
    extrapolate: "clamp",
  });
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={[s.safe, { backgroundColor: theme.background }]}>
      <Animated.View style={[s.safe, { opacity: transition.transitioning ? screenOpacity : 1 }]}>
        <FadingScrollView
          ref={scrollRef}
          on_offset={(y) => {
            offset.current = y;
          }}
          contentContainerStyle={[s.content, floatingAction ? s.contentWithFloatingAction : null]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {!hideTitle ? (
            <ScreenHeader
              ref={heading}
              variant={variant}
              title={title}
              brand={brand}
              actions={titleAction}
              on_back={on_back}
              backLabel={backLabel}
              backHint={backHint}
            />
          ) : null}
          {persistenceError ? (
            <View
              accessible
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[s.warning, { borderColor: theme.cardBorder, backgroundColor: theme.surfaceMuted }]}
            >
              <Ionicons name="warning-outline" size={20} color={theme.accentText} />
              <Text style={[s.warningText, { color: theme.text }]}>{persistenceError}</Text>
            </View>
          ) : null}
          {children}
          <UsageLimitNotice />
        </FadingScrollView>
        {floatingAction}
      </Animated.View>
      <MotionFeedbackNotice />
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1 },
  // Room for the last row to scroll fully clear of a floating button (56 tall, 20 from the bottom).
  contentWithFloatingAction: { paddingBottom: 120 },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    paddingBottom: spacing.section,
    gap: spacing.sectionGap,
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
  },
  warning: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  warningText: { flex: 1, fontSize: 13, lineHeight: 19, fontWeight: "600" },
});
