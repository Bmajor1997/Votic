import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ComponentProps, PropsWithChildren } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../design/Text";
import { Screen } from "../components/Screen";
import { card, radii, spacing, type } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";

export const SETTINGS_CATEGORIES = {
  appearance: "Appearance",
  reading: "Reading & Listening",
  accessibility: "Accessibility",
  personalization: "Personalization",
  account: "Account & Membership",
  help: "Help",
  library: "Library tools",
  storage: "Storage management",
  support: "Contact support",
  privacy: "Privacy & Legal",
} as const;
export type SettingsCategory = keyof typeof SETTINGS_CATEGORIES;

export function is_settings_category(value: unknown): value is SettingsCategory {
  return typeof value === "string" && Object.hasOwn(SETTINGS_CATEGORIES, value);
}

export function SettingsRow({
  label,
  detail,
  icon,
  on_press,
  hint,
  separated = false,
}: {
  label: string;
  detail: string;
  icon: ComponentProps<typeof Ionicons>["name"];
  on_press: () => void;
  hint: string;
  separated?: boolean;
}) {
  const { theme } = useVoticTheme();
  return (
    <Pressable
      testID="settings-row"
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={{ text: detail }}
      accessibilityHint={hint}
      onPress={on_press}
      style={({ pressed }) => [
        s.row,
        {
          backgroundColor: pressed ? theme.surfaceMuted : theme.surface,
          borderTopColor: theme.border,
          borderTopWidth: separated ? StyleSheet.hairlineWidth : 0,
        },
      ]}
    >
      <View style={[s.icon, { backgroundColor: theme.surfaceMuted }]}>
        <Ionicons name={icon} size={22} color={theme.text} accessible={false} />
      </View>
      <View style={s.copy}>
        <Text style={[s.rowTitle, { color: theme.text }]}>{label}</Text>
        <Text style={[s.detail, { color: theme.mutedText }]}>{detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={theme.mutedText} accessible={false} />
    </Pressable>
  );
}

export function SettingsGroup({ children, title }: PropsWithChildren<{ title?: string }>) {
  const { theme } = useVoticTheme();
  return (
    <View style={s.group}>
      {title ? (
        <Text accessibilityRole="header" style={[s.eyebrow, { color: theme.mutedText }]}>
          {title}
        </Text>
      ) : null}
      <View style={[s.card, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
        {children}
      </View>
    </View>
  );
}

export function SettingsPage({
  title,
  children,
  on_back,
  backLabel = "Back to Settings",
  backHint = "Returns to the Settings categories",
}: PropsWithChildren<{
  title: string;
  on_back?: () => void;
  backLabel?: string;
  backHint?: string;
}>) {
  return (
    <Screen
      title={title}
      variant="pushed"
      focusTitle
      backLabel={backLabel}
      backHint={backHint}
      on_back={on_back ?? (() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/settings")))}
    >
      {children}
    </Screen>
  );
}

const s = StyleSheet.create({
  group: { gap: spacing.sm },
  eyebrow: { ...type.eyebrow, paddingHorizontal: spacing.xs },
  card: { borderWidth: card.borderWidth, borderRadius: card.borderRadius, overflow: "hidden" },
  row: { minHeight: 72, padding: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.md },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radii.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, gap: 2 },
  rowTitle: { ...type.label, fontSize: 16 },
  detail: { ...type.meta, fontSize: 14, lineHeight: 20, fontWeight: "400" },
});
