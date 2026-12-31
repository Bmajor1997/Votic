import { Ionicons } from "@expo/vector-icons";
import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text, TextInput } from "../design/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccessibilityPreferences } from "../accessibility/AccessibilityProvider";
import { report_ai_answer } from "../api/voticApi";
import { AppSwitch } from "../components/AppSwitch";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { PrimaryButton } from "../onboarding/components";
import { sheetStyles } from "../reader/components/sheetStyles";
import { useVoticTheme } from "../theme/ThemeProvider";

const TITLE = "What went wrong?";
const UNSAFE = "This answer could be unsafe";

/** The flag at the end of an answer's row. Nothing about reporting shows until it is pressed. */
export function ReportAnswerButton({ answer }: { answer: string }) {
  const { theme } = useVoticTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const [open, setOpen] = useState(false);
  const [note, set_note] = useState("");
  const [unsafe, set_unsafe] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reference = useRef("");
  const heading = useRef<React.ComponentRef<typeof Text>>(null);
  const pending = useRef(false);
  function close() {
    if (!pending.current) setOpen(false);
  }
  async function submit() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      reference.current ||= randomUUID();
      // The server ranks "harmful" reports first; everything else is told apart by the note.
      await report_ai_answer(answer, unsafe ? "harmful" : "other", { note, requestId: reference.current });
      AccessibilityInfo.announceForAccessibility("Thank you. Report received.");
      setSent(true);
      setOpen(false);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "Could not send report. Please try again.";
      AccessibilityInfo.announceForAccessibility(message);
      setError(message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  // Any changed report is a new one, so it needs a new reference; an unchanged retry keeps the old one.
  function change(update: () => void) {
    reference.current = "";
    setError(null);
    update();
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sent ? "Answer reported" : "Report this answer"}
        accessibilityState={{ disabled: sent }}
        disabled={sent}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [s.flag, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Ionicons
          accessible={false}
          name={sent ? "checkmark" : "flag-outline"}
          size={20}
          color={theme.mutedText}
        />
        {sent ? <Text style={[s.reported, { color: theme.mutedText }]}>Reported</Text> : null}
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType={reduceMotion ? "none" : "slide"}
        onRequestClose={close}
        onShow={() => {
          const id = findNodeHandle(heading.current);
          if (id) AccessibilityInfo.setAccessibilityFocus(id);
          else AccessibilityInfo.announceForAccessibility(TITLE);
        }}
      >
        <ReportSheet
          heading={heading}
          note={note}
          unsafe={unsafe}
          busy={busy}
          error={error}
          on_note={(text) => change(() => set_note(text))}
          on_unsafe={(next) => change(() => set_unsafe(next))}
          on_send={() => void submit()}
          on_close={close}
        />
      </Modal>
    </>
  );
}

function ReportSheet({
  heading,
  note,
  unsafe,
  busy,
  error,
  on_note,
  on_unsafe,
  on_send,
  on_close,
}: {
  heading: React.RefObject<React.ComponentRef<typeof Text> | null>;
  note: string;
  unsafe: boolean;
  busy: boolean;
  error: string | null;
  on_note: (text: string) => void;
  on_unsafe: (next: boolean) => void;
  on_send: () => void;
  on_close: () => void;
}) {
  const { theme } = useVoticTheme();
  const { bottom } = useSafeAreaInsets();
  const [details, set_details] = useState(false);
  return (
    <KeyboardAvoidingView
      style={sheetStyles.modalBackdrop}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <Pressable
        accessible={false}
        importantForAccessibility="no"
        onPress={on_close}
        style={StyleSheet.absoluteFill}
      />
      <View
        accessibilityViewIsModal
        style={[
          sheetStyles.sheet,
          s.sheet,
          { backgroundColor: theme.surface, paddingBottom: spacing.xl + bottom },
        ]}
      >
        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <View style={s.header}>
            <Text
              ref={heading}
              accessibilityRole="header"
              style={[sheetStyles.sheetTitle, s.grow, { color: theme.text }]}
            >
              {TITLE}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close report"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={on_close}
              style={sheetStyles.iconButton}
            >
              <Ionicons accessible={false} name="close" size={24} color={theme.text} />
            </Pressable>
          </View>
          <TextInput
            accessibilityLabel="What went wrong? Optional"
            placeholder="Tell us in a few words (optional)"
            placeholderTextColor={theme.mutedText}
            editable={!busy}
            multiline
            textAlignVertical="top"
            value={note}
            maxLength={1000}
            onChangeText={on_note}
            style={[
              s.note,
              { color: theme.text, borderColor: theme.controlBorder, backgroundColor: theme.background },
            ]}
          />
          <View style={s.unsafe}>
            {/* The switch says these words itself, so a screen reader hears them once. */}
            <Text
              accessibilityElementsHidden
              importantForAccessibility="no"
              style={[s.body, s.grow, { color: theme.text }]}
            >
              {UNSAFE}
            </Text>
            <AppSwitch accessibilityLabel={UNSAFE} value={unsafe} disabled={busy} onValueChange={on_unsafe} />
          </View>
          <Text style={[s.body, { color: theme.mutedText }]}>
            Sending shares this answer and your note with Votic.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Details about what is shared"
            accessibilityState={{ expanded: details }}
            onPress={() => set_details(!details)}
            style={s.details}
          >
            <Text style={[s.label, { color: theme.linkText }]}>{details ? "Hide details" : "Details"}</Text>
          </Pressable>
          {details ? (
            <Text accessibilityLiveRegion="polite" style={[s.body, { color: theme.mutedText }]}>
              A report holds up to 8,000 characters of this answer, your note, the app version, the time and
              your account ID. Your question and document are not attached, but the answer may quote your
              document. Reported answers are deleted after 30 days.
            </Text>
          ) : null}
          {error ? (
            <View accessible accessibilityRole="alert" style={[s.error, { borderColor: PROBLEM }]}>
              <Ionicons accessible={false} name="alert-circle-outline" size={22} color={PROBLEM} />
              <Text style={[s.body, s.grow, { color: theme.text }]}>{error}</Text>
            </View>
          ) : null}
        </ScrollView>
        {/* Outside the scrolling part, so Send is always in view. */}
        <PrimaryButton label={error ? "Try again" : "Send report"} busy={busy} on_press={on_send} />
      </View>
    </KeyboardAvoidingView>
  );
}
const PROBLEM = "#DC2626";

const s = StyleSheet.create({
  flag: {
    marginLeft: "auto",
    minWidth: controlSizes.minimumTouch,
    minHeight: controlSizes.minimumTouch,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
  },
  reported: { ...type.label },
  // Taller than the Reader's own sheets, so large text and the keyboard both leave room for the note.
  sheet: { maxHeight: "85%", gap: spacing.md },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: spacing.sm },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  grow: { flex: 1 },
  note: {
    minHeight: 88,
    maxHeight: 160,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
    fontSize: 17,
    lineHeight: 24,
  },
  unsafe: {
    minHeight: controlSizes.minimumTouch,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  body: { ...type.body },
  label: { ...type.label },
  details: { minHeight: controlSizes.minimumTouch, alignSelf: "flex-start", justifyContent: "center" },
  error: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
});
