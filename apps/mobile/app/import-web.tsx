import { useMotionFeedback } from "../src/motion/MotionFeedback";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../src/design/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { import_web_page } from "../src/api/voticApi";
import { FreeDocumentLimitError, useDocumentLibrary } from "../src/documents/DocumentLibraryProvider";
import { useVoticPurpose } from "../src/personalization/PurposeProvider";
import { useVoticTheme } from "../src/theme/ThemeProvider";
import { useImportSession } from "../src/documents/useImportSession";
import { AppCard } from "../src/components/AppCard";
import { BackHeader } from "../src/components/BackHeader";
import { controlSizes, radii, spacing, type } from "../src/design/tokens";
import { PrimaryButton } from "../src/onboarding/components";

export default function ImportWebScreen() {
  const { theme } = useVoticTheme();
  const { add_text_document_durably, ensure_can_add_document } = useDocumentLibrary();
  const session = useImportSession();
  const { show } = useMotionFeedback();
  const { defaultPlaybackRate } = useVoticPurpose();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (busy) return;
    const job = session.start();
    if (!job) return;
    setBusy(true);
    try {
      ensure_can_add_document();
      const page = await import_web_page(url, job.signal);
      if (!job.current()) return;
      const saved = await add_text_document_durably(page.title + ".txt", page.text, {
        playbackRate: defaultPlaybackRate,
        origin: "webpage",
        sourceUrl: page.url,
      });
      if (job.current()) {
        show("import", saved.title);
        router.replace("/reader");
      }
    } catch (error) {
      if (!job.current()) return;
      if (!(error instanceof FreeDocumentLimitError))
        Alert.alert("Could not import webpage", error instanceof Error ? error.message : "Try another link.");
    } finally {
      job.finish();
      setBusy(false);
    }
  }
  return (
    <SafeAreaView style={[s.safe, { backgroundColor: theme.background }]}>
      <BackHeader title="Import webpage" />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <AppCard>
          <Ionicons name="link-outline" size={30} color={theme.accentText} />
          <Text style={[s.heroTitle, { color: theme.text }]}>Turn a webpage into a clean Votic document</Text>
          <Text style={[s.copy, { color: theme.mutedText }]}>
            Paste a public article or webpage link. Votic removes navigation, scripts, repeated clutter, and
            common page chrome before saving the readable text.
          </Text>
        </AppCard>
        <View style={[s.field, { borderColor: theme.controlBorder, backgroundColor: theme.surface }]}>
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            accessibilityLabel="Webpage address"
            value={url}
            onChangeText={setUrl}
            placeholder="https://example.com/article"
            placeholderTextColor={theme.mutedText}
            style={[s.input, { color: theme.text }]}
          />
          {/* Pasting into a box that still holds an old link adds to it, so emptying it takes one tap. */}
          {url ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear webpage address"
              disabled={busy}
              onPress={() => setUrl("")}
              hitSlop={8}
              style={s.clear}
            >
              <Ionicons name="close-circle" size={22} color={theme.mutedText} />
            </Pressable>
          ) : null}
        </View>
        <PrimaryButton
          label="Import and clean"
          icon="download-outline"
          disabled={!url.trim()}
          busy={busy}
          on_press={() => void submit()}
        />
        <Text style={[s.note, { color: theme.mutedText }]}>
          Only public HTTP/HTTPS pages are allowed. Private-network and local addresses are blocked by the
          Votic server.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: spacing.screen, gap: spacing.lg },
  heroTitle: { ...type.cardTitle, fontSize: 20, lineHeight: 27 },
  copy: { ...type.body },
  field: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: radii.md,
    flexDirection: "row",
    alignItems: "center",
  },
  input: { flex: 1, minHeight: 52, paddingHorizontal: 14, fontSize: 16 },
  clear: {
    minWidth: controlSizes.minimumTouch,
    minHeight: controlSizes.minimumTouch,
    alignItems: "center",
    justifyContent: "center",
  },
  note: { ...type.meta, fontSize: 14, lineHeight: 20 },
});
