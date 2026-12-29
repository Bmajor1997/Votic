import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { radii, spacing, type, typography } from "../design/tokens";
import { remember_feedback_form } from "../feedback/feedbackNavigation";
import { record_screen_failure } from "../storage/diagnostics";
import { accentColors } from "../theme/ThemeProvider";

// The failure may be in a provider, so this screen uses none: it repeats the app's own colors and follows the phone.
const LOOKS = {
  light: { background: "#FFFFFF", text: "#17243D", muted: "#5D6574", border: "#E5E7EB" },
  dark: { background: "#000000", text: "#F2F6FF", muted: "#B4C3DA", border: "#424242" },
};

/** Generic copy intentionally avoids showing/logging error messages that may quote private content. */
export function AppErrorScreen({ retry }: { retry: () => Promise<void> }) {
  const heading = useRef<React.ComponentRef<typeof Text>>(null);
  const dark = useColorScheme() === "dark";
  const look = dark ? LOOKS.dark : LOOKS.light;
  useEffect(() => {
    const id = findNodeHandle(heading.current);
    if (id) AccessibilityInfo.setAccessibilityFocus(id);
    else AccessibilityInfo.announceForAccessibility("Votic could not open this screen. Try again.");
    void record_screen_failure();
  }, []);
  const color = { color: look.text };
  return (
    <ScrollView style={{ backgroundColor: look.background }} contentContainerStyle={s.page}>
      <View style={s.message}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.mark}>
          <Image
            source={require("../../assets/votic-mark.png")}
            resizeMode="contain"
            tintColor={dark ? "#FFFFFF" : undefined}
            style={s.mark}
          />
          <Image
            source={require("../../assets/votic-wings-mask.png")}
            resizeMode="contain"
            tintColor={accentColors.blue}
            style={[s.mark, s.wings]}
          />
        </View>
        <Text ref={heading} accessibilityRole="header" style={[s.title, color]}>
          Votic could not open this screen
        </Text>
        <Text style={[s.body, { color: look.muted }]}>
          Try opening it again. If it keeps happening, restart Votic or contact support.
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => void retry().catch(() => {})}
        style={({ pressed }) => [
          s.button,
          { backgroundColor: accentColors.blue, borderColor: accentColors.blue },
          pressed && s.pressed,
        ]}
      >
        <Text style={[s.buttonText, { color: "#FFFFFF" }]}>Try again</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          remember_feedback_form("bug");
          void retry().catch(() => {});
        }}
        style={({ pressed }) => [s.button, { borderColor: look.border }, pressed && s.pressed]}
      >
        <Text style={[s.buttonText, color]}>Reopen and report a bug</Text>
      </Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: {
    flexGrow: 1,
    paddingHorizontal: spacing.screen,
    paddingTop: 64,
    paddingBottom: 40,
    gap: spacing.md,
  },
  message: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md },
  mark: { width: 96, height: 96 },
  wings: { position: "absolute" },
  title: { ...type.pageTitle, textAlign: "center" },
  body: { ...type.body, textAlign: "center" },
  button: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { ...typography.control, fontSize: 17 },
  pressed: { opacity: 0.85 },
});
