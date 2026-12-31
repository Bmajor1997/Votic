import { FeedbackRow } from "../../src/feedback/FeedbackRow";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ComponentProps } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../src/design/Text";
import { useAccessibilityPreferences } from "../../src/accessibility/AccessibilityProvider";
import { useAuth } from "../../src/auth/AuthProvider";
import { Screen } from "../../src/components/Screen";
import { controlSizes, radii, spacing, type } from "../../src/design/tokens";
import { EXPLANATION_STYLES, useVoticPurpose } from "../../src/personalization/PurposeProvider";
import { ProfileHeader } from "../../src/settings/ProfileHeader";
import { app_version_label } from "../../src/settings/appVersion";
import {
  SETTINGS_CATEGORIES,
  SettingsCategory,
  SettingsGroup,
  SettingsRow,
} from "../../src/settings/SettingsNavigation";
import { useVoticTheme } from "../../src/theme/ThemeProvider";
import { useWalkthroughTarget, useWalkthroughTrigger } from "../../src/walkthrough/WalkthroughProvider";

const TEXT_SIZES = { default: "Default", large: "Large", "extra-large": "Extra large" } as const;

function capitalized(value: string) {
  return value[0].toUpperCase() + value.slice(1);
}

export default function Settings() {
  const { theme, appearanceMode, accentName } = useVoticTheme();
  const preferences = useAccessibilityPreferences();
  const personalization = useVoticPurpose();
  const auth = useAuth();
  const preferencesTarget = useWalkthroughTarget("settings.preferences");
  const helpTarget = useWalkthroughTarget("settings.help");
  useWalkthroughTrigger([{ id: "settings" }]);
  // Short enough to keep the row's subtitle on one line: "Adaptive answers", "Quick answers"…
  const explanation =
    personalization.explanationStyle === "adaptive"
      ? "Adaptive"
      : EXPLANATION_STYLES.find((item) => item.value === personalization.explanationStyle)?.label;
  function category(
    key: SettingsCategory,
    detail: string,
    icon: ComponentProps<typeof Ionicons>["name"],
    separated = false,
  ) {
    return (
      <SettingsRow
        label={SETTINGS_CATEGORIES[key]}
        detail={detail}
        icon={icon}
        separated={separated}
        hint={`Opens ${SETTINGS_CATEGORIES[key]} settings`}
        on_press={() => router.push({ pathname: "/settings/[category]", params: { category: key } })}
      />
    );
  }
  function confirm_sign_out() {
    Alert.alert("Sign out?", "Documents and notes saved on this device won’t be deleted.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: () =>
          void auth
            .sign_out()
            .catch(() => Alert.alert("Couldn’t sign out", "Check your connection and try again.")),
      },
    ]);
  }
  const accessibilityDetail =
    [preferences.highContrast ? "High contrast" : null, preferences.reduceMotion ? "Reduce motion" : null]
      .filter(Boolean)
      .join(" · ") || "Contrast and motion";
  return (
    <Screen title="Settings">
      <ProfileHeader />
      <View ref={preferencesTarget} collapsable={false}>
        <SettingsGroup title="YOUR PREFERENCES">
          {category(
            "appearance",
            `${capitalized(appearanceMode)} · ${capitalized(accentName)} accent`,
            "color-palette-outline",
          )}
          {category(
            "reading",
            `${TEXT_SIZES[preferences.textSize as keyof typeof TEXT_SIZES] ?? "Default"} text · Voice, highlights`,
            "book-outline",
            true,
          )}
          {category("accessibility", accessibilityDetail, "accessibility-outline", true)}
          {category("personalization", `${explanation ?? "Your"} answers`, "options-outline", true)}
        </SettingsGroup>
      </View>
      <SettingsGroup title="LIBRARY & STORAGE">
        {category("library", "Backups, deleted items, drafts", "folder-open-outline")}
        {category("storage", "Space used on this device", "server-outline", true)}
      </SettingsGroup>
      <SettingsGroup title="HELP & FEEDBACK">
        <View ref={helpTarget} collapsable={false}>
          {category("help", "Walkthroughs, tips, statistics", "help-circle-outline")}
        </View>
        {category("support", "Email the Votic team", "mail-outline", true)}
        <FeedbackRow separated />
        {category("privacy", "Policies and AI sharing", "shield-checkmark-outline", true)}
      </SettingsGroup>
      <View style={s.footer}>
        {auth.user ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            accessibilityHint="Asks first. Doesn't delete your account, documents, or notes"
            onPress={confirm_sign_out}
            style={({ pressed }) => [
              s.signOut,
              {
                borderColor: theme.cardBorder,
                backgroundColor: pressed ? theme.surfaceMuted : theme.surface,
              },
            ]}
          >
            <Ionicons name="log-out-outline" size={20} color={theme.text} accessible={false} />
            <Text style={[s.signOutText, { color: theme.text }]}>Sign out</Text>
          </Pressable>
        ) : null}
        <Text testID="settings-version" style={[s.version, { color: theme.mutedText }]}>
          {app_version_label()}
        </Text>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  footer: { gap: spacing.md, alignItems: "stretch" },
  signOut: {
    minHeight: controlSizes.minimumTouch + 4,
    borderWidth: 1,
    borderRadius: radii.card,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  signOutText: { ...type.label, fontSize: 16 },
  version: { ...type.meta, textAlign: "center" },
});
