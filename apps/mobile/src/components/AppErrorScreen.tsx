import { findNodeHandle, AccessibilityInfo, Pressable, Text, ScrollView, useColorScheme } from "react-native";
import { remember_feedback_form } from "../feedback/feedbackNavigation";
import { useEffect, useRef } from "react";
import { record_screen_failure } from "../storage/diagnostics";

/** Generic copy intentionally avoids showing/logging error messages that may quote private content. */
export function AppErrorScreen({ retry }: { retry: () => Promise<void> }) {
  const heading = useRef<React.ComponentRef<typeof Text>>(null);
  useEffect(() => {
    const id = findNodeHandle(heading.current);
    if (id) AccessibilityInfo.setAccessibilityFocus(id);
  }, []);
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility("Votic could not open this screen. Try again.");
    void record_screen_failure();
  }, []);
  const dark = useColorScheme() === "dark";
  return (
    <ScrollView
      contentContainerStyle={{
        flexGrow: 1,
        padding: 28,
        justifyContent: "center",
        backgroundColor: dark ? "#111827" : "#fff",
        gap: 20,
      }}
    >
      <Text
        ref={heading}
        accessibilityRole="header"
        style={{ fontSize: 24, color: dark ? "#fff" : "#172333" }}
      >
        Votic could not open this screen
      </Text>
      <Text style={{ color: dark ? "#fff" : "#172333" }}>
        Try opening it again. If it keeps happening, restart Votic or contact support.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void retry().catch(() => {})}
        style={{ minHeight: 48, justifyContent: "center" }}
      >
        <Text style={{ color: dark ? "#bfdbfe" : "#124fa1" }}>Try again</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          remember_feedback_form("bug");
          void retry().catch(() => {});
        }}
        style={{ minHeight: 48, justifyContent: "center" }}
      >
        <Text style={{ color: dark ? "#bfdbfe" : "#124fa1" }}>Reopen and report a bug</Text>
      </Pressable>
    </ScrollView>
  );
}
