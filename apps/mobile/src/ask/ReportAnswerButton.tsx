import { Ionicons } from "@expo/vector-icons";
import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { report_ai_answer } from "../api/voticApi";
import { ScreenHeader } from "../components/ScreenHeader";
import { controlSizes, radii, spacing, type } from "../design/tokens";
import { OptionRow, PrimaryButton, SecondaryButton } from "../onboarding/components";
import { useVoticTheme } from "../theme/ThemeProvider";

const REASONS = [
  ["harmful", "Unsafe advice"],
  ["offensive", "Offensive or harmful"],
  ["inaccurate", "Wrong or misleading"],
  ["other", "Something else"],
] as const;

export function ReportAnswerButton({ answer }: { answer: string }) {
  const { theme } = useVoticTheme();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, set_note] = useState("");
  const reference = useRef("");
  const heading = useRef<React.ComponentRef<typeof Text>>(null);
  const pending = useRef(false);
  function close() {
    if (!pending.current) setOpen(false);
  }
  async function submit() {
    if (!consent || !reason || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      reference.current ||= randomUUID();
      await report_ai_answer(answer, reason, { note, requestId: reference.current });
      AccessibilityInfo.announceForAccessibility("Thank you. Report received.");
      setSent(true);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "Could not send report. Please try again.";
      AccessibilityInfo.announceForAccessibility(message);
      setError(message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const color = { color: theme.text };
  // Any changed answer is a new report, so it needs a new reference; an unchanged retry keeps the old one.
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
        style={({ pressed }) => [s.action, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Ionicons
          name={sent ? "checkmark" : "flag-outline"}
          size={18}
          color={theme.mutedText}
          accessible={false}
        />
        <Text style={[s.actionText, { color: theme.mutedText }]}>{sent ? "Reported" : "Report this"}</Text>
      </Pressable>
      <Modal
        onShow={() => {
          const id = findNodeHandle(heading.current);
          if (id) AccessibilityInfo.setAccessibilityFocus(id);
          else AccessibilityInfo.announceForAccessibility("Report this answer. Choose a reason.");
        }}
        visible={open}
        onRequestClose={close}
        animationType="none"
      >
        <SafeAreaView accessibilityViewIsModal style={[s.fill, { backgroundColor: theme.background }]}>
          <ScrollView
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.content}
          >
            <ScreenHeader
              ref={heading}
              variant="pushed"
              title={sent ? "Report received" : "Report this answer"}
              backLabel="Close report"
              on_back={close}
            />
            {sent ? (
              <>
                <Text accessibilityLiveRegion="polite" style={[s.body, color]}>
                  Thank you. Your report is in Votic&apos;s private review queue.
                </Text>
                <PrimaryButton label="Done" on_press={close} />
              </>
            ) : (
              <>
                <View accessibilityRole="radiogroup" accessibilityLabel="Reason" style={s.options}>
                  <Text style={[s.label, color]}>What&apos;s wrong with it?</Text>
                  {REASONS.map(([value, label]) => (
                    <OptionRow
                      key={value}
                      label={label}
                      selected={reason === value}
                      disabled={busy}
                      on_press={() => change(() => setReason(value))}
                    />
                  ))}
                </View>
                <TextInput
                  accessibilityLabel="Optional note"
                  placeholder="Add a note (optional)"
                  placeholderTextColor={theme.mutedText}
                  editable={!busy}
                  multiline
                  textAlignVertical="top"
                  value={note}
                  maxLength={1000}
                  onChangeText={(text) => change(() => set_note(text))}
                  style={[s.input, color, { borderColor: theme.border, backgroundColor: theme.surface }]}
                />
                <Text style={[s.body, { color: theme.mutedText }]}>
                  Sending shares up to 8,000 characters of this answer, your note, the app version, the time
                  and your account ID with Votic. Your question and document are not attached, but the answer
                  may quote your document.
                </Text>
                <OptionRow
                  label="I consent to share this answer for review"
                  multiple
                  selected={consent}
                  disabled={busy}
                  on_press={() => setConsent(!consent)}
                />
                {error ? (
                  <Text accessibilityRole="alert" style={[s.body, color]}>
                    {error}
                  </Text>
                ) : null}
                {/* The button says what is missing, so a disabled Send never leaves anyone guessing. */}
                {!reason || !consent ? (
                  <Text style={[s.body, { color: theme.mutedText }]}>
                    {!reason ? "Choose a reason to continue." : "Tick the consent box to send."}
                  </Text>
                ) : null}
                <PrimaryButton
                  label="Send report"
                  busy={busy}
                  disabled={!consent || !reason}
                  on_press={() => void submit()}
                />
                <SecondaryButton label="Cancel" disabled={busy} on_press={close} />
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
const s = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xxl, gap: spacing.lg },
  options: { gap: spacing.sm },
  label: { ...type.label, fontSize: 16 },
  body: { ...type.body },
  input: {
    minHeight: 96,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
    fontSize: 16,
    lineHeight: 23,
  },
  action: {
    minWidth: 44,
    minHeight: controlSizes.minimumTouch,
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: spacing.xs,
  },
  actionText: { ...type.meta },
});
