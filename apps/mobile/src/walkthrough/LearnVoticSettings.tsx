import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ComponentProps, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../design/Text";
import { useDocumentLibrary } from "../documents/DocumentLibraryProvider";
import { useOnboarding } from "../onboarding/OnboardingProvider";
import { spacing, typography } from "../design/tokens";
import { useVoticTheme } from "../theme/ThemeProvider";
import { SECTION_LABELS, SECTIONS, SectionId } from "./walkthroughFlows";
import { useWalkthrough } from "./WalkthroughProvider";

const ROUTES: Record<Exclude<SectionId, "reader">, "/" | "/documents" | "/notes" | "/settings"> = {
  home: "/",
  documents: "/documents",
  notes: "/notes",
  settings: "/settings",
};
const ICONS: Record<SectionId, ComponentProps<typeof Ionicons>["name"]> = {
  home: "home-outline",
  documents: "documents-outline",
  notes: "create-outline",
  reader: "book-outline",
  settings: "settings-outline",
};

/** Settings → Help → Learn Votic: replays one walkthrough by taking the person to that part of Votic. */
export function LearnVoticSettings() {
  const { theme } = useVoticTheme();
  const { reset } = useWalkthrough();
  const { show_tips_again } = useOnboarding();
  const { documents, open_document } = useDocumentLibrary();
  const [message, setMessage] = useState("");

  function replay(section: SectionId) {
    reset(section);
    setMessage("");
    if (section !== "reader") return router.push(ROUTES[section]);
    const latest = [...documents].sort(
      (a, b) => (b.lastOpenedAt || b.updatedAt) - (a.lastOpenedAt || a.updatedAt),
    )[0];
    if (!latest) return setMessage("Add a document, and the Reader walkthrough will start when it opens.");
    open_document(latest.id);
    router.push("/reader");
  }

  return (
    <View style={s.group}>
      <Text style={[s.label, { color: theme.mutedText }]}>LEARN VOTIC</Text>
      {SECTIONS.map((section) => (
        <Pressable
          key={section}
          accessibilityRole="button"
          accessibilityLabel={`Replay the ${SECTION_LABELS[section]} walkthrough`}
          onPress={() => replay(section)}
          style={({ pressed }) => [
            s.row,
            { borderColor: theme.cardBorder, backgroundColor: pressed ? theme.surfaceMuted : theme.surface },
          ]}
        >
          <Ionicons name={ICONS[section]} size={21} color={theme.accentText} />
          <Text style={[s.rowText, { color: theme.text }]}>{SECTION_LABELS[section]}</Text>
          <Ionicons name="play-circle-outline" size={20} color={theme.mutedText} />
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Show all walkthroughs and tips again"
        onPress={() => {
          reset("all");
          show_tips_again();
          setMessage("Walkthroughs and tips will appear again as you use Votic.");
        }}
        style={s.resetAll}
      >
        <Text style={[s.resetText, { color: theme.accentText }]}>Show all walkthroughs and tips again</Text>
      </Pressable>
      {message ? (
        <Text accessibilityLiveRegion="polite" style={[s.message, { color: theme.mutedText }]}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  group: { gap: spacing.sm },
  label: { ...typography.eyebrow, marginTop: spacing.xs },
  row: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  rowText: { flex: 1, fontSize: 16, fontWeight: "700" },
  resetAll: { minHeight: 48, justifyContent: "center" },
  resetText: { fontSize: 15, fontWeight: "700" },
  message: { fontSize: 13, lineHeight: 18 },
});
