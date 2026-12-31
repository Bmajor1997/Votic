import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  AppState,
  findNodeHandle,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "./design/Text";
import { usePathname } from "expo-router";
import { nativeBuildVersion } from "expo-application";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fetch_offer, next_offer, reminder_due, type update_offer } from "./buildPolicy";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { VoticLogo } from "./components/VoticLogo";
import { spacing, type } from "./design/tokens";
import { PrimaryButton, SecondaryButton } from "./onboarding/components";
import { useVoticTheme } from "./theme/ThemeProvider";
import { votic_api_url } from "./api/voticApi";

/** Required updates cover the app; optional ones are a weekly reminder on the Settings tab. See docs/MOBILE_BUILDS.md. */
export function UpdateNotice() {
  const colors = useVoticTheme().theme;
  const path = usePathname();
  const heading = useRef<React.ComponentRef<typeof Text>>(null);
  const [offer, set_offer] = useState<ReturnType<typeof update_offer>>(null);
  const [failed, set_failed] = useState(false);
  const [remind, set_remind] = useState(false);
  useEffect(() => {
    let generation = 0;
    let pending: AbortController | undefined;
    async function check() {
      const current = ++generation;
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const base = votic_api_url();
        if (!base) return;
        const next = await fetch_offer(base, Platform.OS, nativeBuildVersion, controller.signal);
        if (current === generation) {
          set_failed(false);
          set_offer((shown) => next_offer(shown, next));
        }
      } catch {
        if (current === generation) set_offer(null);
      } finally {
        clearTimeout(timeout);
      }
    }
    void check();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void check();
    });
    return () => {
      generation++;
      pending?.abort();
      listener.remove();
    };
  }, []);
  const optional_version = offer && !offer.required ? offer.version : null;
  useEffect(() => {
    let live = true;
    // Only offer a nonmodal reminder on a settings landing page, never in an editor.
    if (optional_version !== null && path === "/settings") {
      const key = "update-reminder:" + Platform.OS + ":" + optional_version;
      void AsyncStorage.getItem(key)
        .then(async (last) => {
          if (!live) return;
          if (!reminder_due(last, Date.now())) {
            set_remind(false);
            return;
          }
          await AsyncStorage.setItem(key, String(Date.now()));
          if (live) set_remind(true);
        })
        .catch(() => set_remind(false));
    }
    return () => {
      live = false;
      if (optional_version !== null) set_remind(false);
    };
  }, [optional_version, path]);
  if (!offer || (!offer.required && (!remind || path !== "/settings"))) return null;
  function focus_heading() {
    const id = findNodeHandle(heading.current);
    if (id) AccessibilityInfo.setAccessibilityFocus(id);
  }
  function open_store(store: string) {
    set_failed(false);
    void Linking.openURL(store).catch(() => {
      set_failed(true);
      AccessibilityInfo.announceForAccessibility("Could not open the store. Please try again.");
    });
  }
  const color = { color: colors.text };
  const problem = failed ? (
    <Text accessibilityRole="alert" style={[s.body, color]}>
      Could not open the store. Please try again.
    </Text>
  ) : null;
  if (offer.required)
    return (
      <Modal visible animationType="none" onShow={focus_heading} onRequestClose={focus_heading}>
        <SafeAreaView accessibilityViewIsModal style={[s.fill, { backgroundColor: colors.background }]}>
          <ScrollView contentContainerStyle={s.page}>
            <View style={s.message}>
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={s.markBox}
              >
                <View style={s.mark}>
                  <VoticLogo markOnly animate={false} />
                </View>
              </View>
              <Text ref={heading} accessibilityRole="header" style={[s.title, color]}>
                Time for an update
              </Text>
              <Text style={[s.body, s.centered, { color: colors.mutedText }]}>
                This version of Votic is no longer supported. Update to keep reading, listening and asking.
              </Text>
              {problem}
            </View>
            <PrimaryButton
              label="Update Votic"
              accessibilityHint="Opens Votic in the app store"
              on_press={() => open_store(offer.store)}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    );
  return (
    <View style={[s.reminder, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
      <ReminderContent>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[s.reminderTitle, color]}>
          An update is available
        </Text>
        <Text style={[s.body, { color: colors.mutedText }]}>
          You can update now or keep using this version.
        </Text>
        {problem}
        <PrimaryButton
          label="Update Votic"
          accessibilityHint="Opens Votic in the app store"
          on_press={() => open_store(offer.store)}
        />
        <SecondaryButton label="Later" on_press={() => set_remind(false)} />
      </ReminderContent>
    </View>
  );
}

/** The reminder sits at the very bottom of the screen, so it stays clear of the phone's own buttons. */
function ReminderContent({ children }: { children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={[s.reminderContent, { paddingBottom: spacing.screen + bottom }]}>
      {children}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexGrow: 1, padding: spacing.screen, gap: spacing.xl },
  message: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md },
  markBox: { width: 100, height: 100, alignItems: "center", justifyContent: "center" },
  mark: { transform: [{ scale: 2.6 }] },
  title: { ...type.pageTitle, textAlign: "center" },
  body: { ...type.body },
  centered: { textAlign: "center" },
  reminder: { maxHeight: "50%", borderTopWidth: 1 },
  reminderContent: { padding: spacing.screen, gap: spacing.md },
  reminderTitle: { ...type.sectionTitle },
});
