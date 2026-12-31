import { AppSwitch } from "../components/AppSwitch";
import { LibraryToolsSettings } from "./LibraryToolsSettings";
import { PrivacySettings } from "./PrivacySettings";
import { StorageSettings } from "./StorageSettings";
import { SupportSettings } from "./SupportSettings";
import { current_voice_name, useDeviceVoices } from "../voices/useDeviceVoices";
import { FreeDocumentLimitError, useDocumentLibrary } from "../documents/DocumentLibraryProvider";
import { clean_local_document_text } from "../documents/importDocument";
import { open_from } from "../documents/useDocumentImport";
import { useDocumentTransition } from "../navigation/DocumentTransitionProvider";
import { VOTIC_GUIDE_SOURCE_NAME, VOTIC_GUIDE_TEXT } from "../onboarding/voticGuide";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { PropsWithChildren, useState, useRef } from "react";
import { AccessibilityInfo, Alert, Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../design/Text";
import {
  useAccessibilityPreferences,
  ReadingSpacing,
  TextSize,
} from "../accessibility/AccessibilityProvider";
import { card, controlSizes, radii, spacing, type, typography } from "../design/tokens";
import { reader_type } from "../reader/readerText";
import { useOnboarding } from "../onboarding/OnboardingProvider";
import { PersonalizationQuestions } from "../onboarding/PersonalizationQuestions";
import { EXPLANATION_STYLES, useVoticPurpose } from "../personalization/PurposeProvider";
import { accentColors, AccentName, AppearanceMode, useVoticTheme } from "../theme/ThemeProvider";
import { LearnVoticSettings } from "../walkthrough/LearnVoticSettings";
import { AccountSettings } from "./AccountSettings";
import {
  SETTINGS_CATEGORIES,
  SettingsCategory,
  SettingsGroup,
  SettingsPage,
  SettingsRow,
} from "./SettingsNavigation";

function Section({ title, detail, children }: PropsWithChildren<{ title: string; detail?: string }>) {
  const { theme } = useVoticTheme();
  return (
    <View style={s.section}>
      <Text accessibilityRole="header" style={[s.heading, { color: theme.text }]}>
        {title}
      </Text>
      {detail ? <Text style={[s.detail, { color: theme.mutedText }]}>{detail}</Text> : null}
      {children}
    </View>
  );
}

function Choices<T extends string>({
  title,
  options,
  selected,
  on_select,
}: {
  title: string;
  options: { value: T; label: string; accessibleLabel?: string; detail?: string }[];
  selected: T;
  on_select: (value: T) => void;
}) {
  const { theme } = useVoticTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={title}
      style={[s.choices, { borderColor: theme.cardBorder }]}
    >
      {options.map((item, index) => (
        <Pressable
          key={item.value}
          accessibilityRole="radio"
          accessibilityLabel={item.accessibleLabel ?? item.label}
          accessibilityHint={item.detail}
          accessibilityState={{ checked: selected === item.value }}
          onPress={() => {
            on_select(item.value);
            AccessibilityInfo.announceForAccessibility(`${item.label} selected for ${title.toLowerCase()}.`);
          }}
          style={({ pressed }) => [
            s.choice,
            {
              backgroundColor:
                selected === item.value ? theme.brandTint : pressed ? theme.surfaceMuted : theme.surface,
              borderTopColor: theme.border,
              borderTopWidth: index ? StyleSheet.hairlineWidth : 0,
            },
          ]}
        >
          <View style={s.copy}>
            <Text style={[s.controlLabel, { color: theme.text }]}>{item.label}</Text>
            {item.detail ? (
              <Text style={[s.optionDetail, { color: theme.mutedText }]}>{item.detail}</Text>
            ) : null}
          </View>
          <Ionicons
            name={selected === item.value ? "checkmark-circle" : "ellipse-outline"}
            size={23}
            color={selected === item.value ? theme.accentText : theme.mutedText}
            accessible={false}
          />
        </Pressable>
      ))}
    </View>
  );
}

function Toggle({
  label,
  detail,
  value,
  on_change,
  disabled = false,
}: {
  label: string;
  detail: string;
  value: boolean;
  on_change: (value: boolean) => void;
  disabled?: boolean;
}) {
  const { theme } = useVoticTheme();
  return (
    <View style={[s.toggle, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
      <View style={s.copy}>
        <Text style={[s.controlLabel, { color: theme.text }]}>{label}</Text>
        <Text style={[s.optionDetail, { color: theme.mutedText }]}>{detail}</Text>
      </View>
      <AppSwitch
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={detail}
        accessibilityState={{ checked: value, disabled }}
        disabled={disabled}
        value={value}
        onValueChange={(next) => {
          on_change(next);
          AccessibilityInfo.announceForAccessibility(`${label} ${next ? "on" : "off"}.`);
        }}
        style={s.switch}
      />
    </View>
  );
}

function AppearanceSettings() {
  const { theme, accentName, setAccentName, appearanceMode, setAppearanceMode } = useVoticTheme();
  // Blue is Votic's default, so it comes first.
  const colors: AccentName[] = ["blue", "purple", "pink", "orange", "green", "graphite"];
  return (
    <>
      <Section
        title="App appearance"
        detail="Choose how Votic looks. Reader page colors, including Sepia, are set inside the Reader."
      >
        <Choices<AppearanceMode>
          title="App appearance"
          selected={appearanceMode}
          on_select={setAppearanceMode}
          options={[
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
            { value: "system", label: "System" },
          ]}
        />
      </Section>
      <Section title="Accent color" detail="Used for active controls, progress, and reading highlights.">
        <View accessibilityRole="radiogroup" accessibilityLabel="Accent color" style={s.swatches}>
          {colors.map((color) => (
            <Pressable
              key={color}
              accessibilityRole="radio"
              accessibilityLabel={`${color} accent color`}
              accessibilityState={{ checked: accentName === color }}
              onPress={() => {
                setAccentName(color);
                AccessibilityInfo.announceForAccessibility(`${color} accent color selected.`);
              }}
              style={({ pressed }) => [
                s.swatchTouch,
                {
                  backgroundColor: pressed ? theme.surfaceMuted : theme.surface,
                  borderColor: accentName === color ? theme.accentText : theme.controlBorder,
                },
              ]}
            >
              <View style={[s.swatch, { backgroundColor: accentColors[color] }]}>
                {accentName === color ? (
                  <Ionicons name="checkmark" size={19} color="#FFFFFF" accessible={false} />
                ) : null}
              </View>
              {/* One line: on narrow phones or with large text the name shrinks a little instead of breaking. */}
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[s.colorName, { color: theme.text }]}
              >
                {color[0].toUpperCase() + color.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>
      </Section>
    </>
  );
}

/** A short sample in the Reader's own type, so text size and spacing changes show as they're made. */
function ReadingPreview() {
  const a = useAccessibilityPreferences();
  const { theme } = useVoticTheme();
  const style = reader_type(a.textSize, a.readingSpacing, a.readerFont, a.textSpacing);
  return (
    <View
      testID="reading-preview"
      accessible
      accessibilityLabel={`Preview: ${TEXT_SIZE_LABELS[a.textSize]} text, ${SPACING_LABELS[a.readingSpacing]} spacing`}
      accessibilityLiveRegion="polite"
      style={[s.preview, { borderColor: theme.cardBorder, backgroundColor: theme.surface }]}
    >
      <Text style={[s.previewLabel, { color: theme.mutedText }]}>PREVIEW</Text>
      <Text phoneFont style={[style, { color: theme.text }]}>
        The library was quiet that morning. She opened the old notebook and began to read, one careful line at
        a time.
      </Text>
    </View>
  );
}

function ReadingSettings() {
  const a = useAccessibilityPreferences();
  const { names: voiceNames } = useDeviceVoices();
  return (
    <>
      <ReadingPreview />
      <Section title="Text size" detail="Set a comfortable size for reading.">
        <Choices<TextSize>
          title="Text size"
          selected={a.textSize}
          on_select={a.set_text_size}
          options={[
            { value: "default", label: "Default", accessibleLabel: "Default text size" },
            { value: "large", label: "Large", accessibleLabel: "Large text size" },
            { value: "extra-large", label: "Extra large", accessibleLabel: "Extra large text size" },
          ]}
        />
      </Section>
      <Section title="Reading spacing" detail="Give passages more room or keep them compact.">
        <Choices<ReadingSpacing>
          title="Reading spacing"
          selected={a.readingSpacing}
          on_select={a.set_reading_spacing}
          options={[
            { value: "compact", label: "Compact" },
            { value: "default", label: "Default", accessibleLabel: "Default reading spacing" },
            { value: "extra", label: "Extra" },
          ]}
        />
      </Section>
      <Section title="Voice">
        <SettingsGroup>
          <SettingsRow
            label="Voice"
            detail={current_voice_name(voiceNames, a.voiceIdentifier)}
            hint="Opens the list of voices on this device, where you can preview and choose one"
            icon="person-circle-outline"
            on_press={() => router.push("/voices")}
          />
          <SettingsRow
            separated
            label="Pronunciation dictionary"
            detail="Names, acronyms, and terms"
            hint="Teach Votic how to pronounce words and names"
            icon="language-outline"
            on_press={() => router.push("/pronunciations")}
          />
        </SettingsGroup>
      </Section>
      <Section title="Highlight while listening" detail="Choose what lights up as Votic reads aloud.">
        <Choices
          title="Highlight while listening"
          selected={a.highlightMode}
          on_select={a.set_highlight_mode}
          options={[
            { value: "off", label: "Off", detail: "No highlight. Just listen." },
            { value: "sentence", label: "Sentence", detail: "The sentence being read is highlighted." },
            { value: "word", label: "Word", detail: "Each word lights up as it's spoken." },
            { value: "both", label: "Both", detail: "The sentence, with the current word inside it." },
          ]}
        />
        <Toggle
          label="Emphasize current word"
          detail="Make the spoken word larger and bolder."
          value={a.wordEmphasis}
          on_change={a.set_word_emphasis}
        />
        <Toggle
          label="Sentence flow"
          detail="Scroll to follow the narration."
          value={a.sentenceFlow}
          on_change={a.set_sentence_flow}
        />
      </Section>
      <Section title="Voice questions">
        <Toggle
          label="Hands-free sending"
          detail="Send your spoken question after a short pause."
          value={a.handsFreeSend}
          on_change={a.set_hands_free_send}
        />
      </Section>
    </>
  );
}

const TEXT_SIZE_LABELS: Record<TextSize, string> = {
  default: "Default",
  large: "Large",
  "extra-large": "Extra large",
};
const SPACING_LABELS: Record<ReadingSpacing, string> = {
  compact: "Compact",
  default: "Default",
  extra: "Extra",
};

/**
 * Accessibility gathers the settings that help people see, read, and move through Votic. Reader text size and
 * spacing stay owned by Reading & Listening; this page links to them instead of keeping a second copy, and High
 * contrast is the same setting as the Reader's Color panel.
 */
function AccessibilitySettings() {
  const a = useAccessibilityPreferences();
  const { theme } = useVoticTheme();
  return (
    <>
      <Section title="Vision" detail="Make text easier to see and read.">
        <Toggle
          label="High contrast reading"
          detail="Darker text and clearer borders in the Reader, in Light, Dark, or Sepia."
          value={a.highContrast}
          on_change={a.set_high_contrast}
        />
        <SettingsGroup>
          <SettingsRow
            label="Text size and spacing"
            detail={`${TEXT_SIZE_LABELS[a.textSize]} text · ${SPACING_LABELS[a.readingSpacing]} spacing`}
            hint="Opens Reading and Listening, where Reader text size and spacing are set"
            icon="text-outline"
            on_press={() =>
              router.push({ pathname: "/settings/[category]", params: { category: "reading" } })
            }
          />
        </SettingsGroup>
        <Text style={[s.detail, { color: theme.mutedText }]}>
          Votic also follows your device&apos;s font size setting.
        </Text>
      </Section>
      <Section title="Motion" detail="Keep navigation and reading comfortable.">
        <Toggle
          label="Reduce motion"
          detail={
            a.systemReduceMotion
              ? "On because your device's Reduce Motion setting is on. Change it in your device settings."
              : "Minimize Reader, sheet, and AI status animations."
          }
          value={a.reduceMotion}
          disabled={a.systemReduceMotion}
          on_change={a.set_reduce_motion}
        />
      </Section>
    </>
  );
}

function PersonalizationSettings() {
  const personalization = useVoticPurpose();
  const { reduceMotion } = useAccessibilityPreferences();
  const [editing, setEditing] = useState(false);
  return (
    <>
      <SettingsGroup>
        <SettingsRow
          label="Your answers"
          detail="Change what Votic suggests and how it helps you."
          hint="Change your answers about what Votic should help you with"
          icon="options-outline"
          on_press={() => setEditing(true)}
        />
      </SettingsGroup>
      <Modal
        visible={editing}
        animationType={reduceMotion ? "none" : "slide"}
        onRequestClose={() => setEditing(false)}
      >
        {editing ? <PersonalizationQuestions mode="edit" on_close={() => setEditing(false)} /> : null}
      </Modal>
      <Section title="Explanations">
        <Choices
          title="Explanation style"
          selected={personalization.explanationStyle}
          on_select={personalization.set_explanation_style}
          options={EXPLANATION_STYLES.map((item) => ({
            value: item.value,
            label: item.value === "adaptive" ? "Adapt" : item.label,
          }))}
        />
      </Section>
    </>
  );
}

function HelpSettings() {
  const guideRef = useRef<View>(null);
  const library = useDocumentLibrary();
  const transition = useDocumentTransition();
  const { defaultPlaybackRate } = useVoticPurpose();
  const onboarding = useOnboarding();
  const [tipsReset, setTipsReset] = useState(false);
  return (
    <>
      <SettingsGroup>
        <View ref={guideRef} collapsable={false}>
          <SettingsRow
            label="Votic walkthrough"
            detail="Try reading, voice questions, Notes, and the new Settings."
            hint="Opens the updated walkthrough as a document with listening controls"
            icon="book-outline"
            on_press={() => {
              if (!library.loaded || transition.transitioning) return;
              const existing = library.documents.find(
                (document) =>
                  document.sourceName === VOTIC_GUIDE_SOURCE_NAME &&
                  document.plainText === clean_local_document_text(VOTIC_GUIDE_TEXT),
              );
              try {
                if (existing) library.open_document(existing.id);
                else
                  library.add_text_document(
                    VOTIC_GUIDE_SOURCE_NAME,
                    clean_local_document_text(VOTIC_GUIDE_TEXT),
                    {
                      playbackRate: defaultPlaybackRate,
                      origin: "guide",
                    },
                  );
              } catch (error) {
                if (!(error instanceof FreeDocumentLimitError))
                  Alert.alert(
                    "Cannot open walkthrough",
                    error instanceof Error ? error.message : "Please restart Votic and try again.",
                  );
                return;
              }
              open_from(guideRef, transition, { mode: "listen" });
            }}
          />
        </View>
        <SettingsRow
          separated
          label="Show tips again"
          detail={
            tipsReset
              ? "Done. Reading tips will appear again as you use Votic."
              : "Show reading tips again as you use Votic."
          }
          hint="Resets the reading tips you have already seen"
          icon="bulb-outline"
          on_press={() => {
            onboarding.show_tips_again();
            setTipsReset(true);
            AccessibilityInfo.announceForAccessibility(
              "Done. Reading tips will appear again as you use Votic.",
            );
          }}
        />
        {/* The web has no Home Screen widgets. */}
        {Platform.OS !== "web" ? (
          <SettingsRow
            label="Home Screen widgets"
            detail="See what you're reading and continue from your Home Screen."
            hint="Shows how to add a Votic widget"
            icon="apps-outline"
            separated
            on_press={() => router.push("/home-screen-widgets")}
          />
        ) : null}
        <SettingsRow
          label="Statistics"
          detail="Reading and listening time, activity, and insights."
          hint="Reading and listening time, activity, and insights"
          icon="stats-chart-outline"
          separated
          on_press={() => router.push("/statistics")}
        />
      </SettingsGroup>
      {/* Replays one walkthrough at a time: Home, Documents, Notes, or the Reader. */}
      <LearnVoticSettings />
    </>
  );
}

export function SettingsDetailScreen({ category }: { category: SettingsCategory | null }) {
  const { theme } = useVoticTheme();
  return (
    <SettingsPage title={category ? SETTINGS_CATEGORIES[category] : "Settings"}>
      {category === "appearance" ? (
        <AppearanceSettings />
      ) : category === "reading" ? (
        <ReadingSettings />
      ) : category === "accessibility" ? (
        <AccessibilitySettings />
      ) : category === "personalization" ? (
        <PersonalizationSettings />
      ) : category === "account" ? (
        <AccountSettings />
      ) : category === "library" ? (
        <LibraryToolsSettings />
      ) : category === "storage" ? (
        <StorageSettings />
      ) : category === "support" ? (
        <SupportSettings />
      ) : category === "privacy" ? (
        <PrivacySettings />
      ) : category === "help" ? (
        <HelpSettings />
      ) : (
        <Text style={[s.detail, { color: theme.mutedText }]}>
          This settings category is unavailable. Return to Settings to choose another category.
        </Text>
      )}
    </SettingsPage>
  );
}

const s = StyleSheet.create({
  section: { gap: spacing.md },
  heading: { ...type.sectionTitle },
  detail: { ...type.body, fontSize: 14, lineHeight: 20, marginTop: -spacing.sm },
  choices: { borderWidth: 1, borderRadius: radii.card, overflow: "hidden" },
  preview: { ...card, gap: spacing.sm },
  previewLabel: { ...type.eyebrow },
  choice: { minHeight: 56, padding: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.md },
  control: { ...typography.control, flex: 1 },
  controlLabel: { ...typography.control },
  // A line under an option or switch; unlike a section's detail, it sits right under its own label.
  optionDetail: { ...type.body, fontSize: 14, lineHeight: 20 },
  toggle: {
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  copy: { flex: 1, gap: spacing.xs },
  switch: { minWidth: controlSizes.minimumTouch, minHeight: controlSizes.minimumTouch },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  swatchTouch: {
    minWidth: 86,
    minHeight: 80,
    flexGrow: 1,
    flexBasis: "28%",
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderWidth: 2,
    borderRadius: radii.card,
    alignItems: "center",
    gap: spacing.sm,
  },
  swatch: { width: 28, height: 28, borderRadius: radii.pill, alignItems: "center", justifyContent: "center" },
  colorName: { alignSelf: "stretch", textAlign: "center", fontSize: 14, fontWeight: "600" },
});
