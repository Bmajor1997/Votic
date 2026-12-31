import { can_submit_question } from "../src/voice/questionSubmission";
import { UsageLimitNotice } from "../src/subscription/UsageLimitNotice";
import { Ionicons } from "@expo/vector-icons";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text, TextInput, TextInputNode } from "../src/design/Text";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { DOCUMENT_INK, document_color } from "../src/design/documentColors";
import { controlSizes, spacing, typography } from "../src/design/tokens";
import { useDocumentLibrary } from "../src/documents/DocumentLibraryProvider";
import { readable_title } from "../src/documents/documentDisplay";
import { ThemeColors, useVoticTheme } from "../src/theme/ThemeProvider";
import { RevealingText } from "../src/components/RevealingText";
import { useWebAutoGrow } from "../src/components/useWebAutoGrow";
import type { TextRevealFrame } from "../src/components/textReveal";
import { VoiceRecordingArea } from "../src/components/VoiceRecordingArea";
import {
  KeyboardDictationButton,
  NO_SPEECH_MESSAGE,
  type DictationControls,
  type VoiceInputPhase,
} from "../src/components/KeyboardDictationButton";
import { voice_error_text } from "../src/voice/voiceErrorText";
import { AIResponse, AIThinking } from "../src/components/AIResponse";
import { useAccessibilityPreferences } from "../src/accessibility/AccessibilityProvider";
import { AskVoticEmptyAnimation } from "../src/components/EmptyStateIllustrations";
import { FadingScrollView } from "../src/components/FadingScrollView";
import {
  answered_from_context,
  answer_link,
  answer_note_for_source,
  AskAnswerSource,
  ask_votic_context_key,
  AskVoticContext,
  AskVoticParams,
  initial_question_from_params,
  MISSING_NOTES_MESSAGE,
  prepare_ask_request,
  resolve_ask_votic_context,
} from "../src/ask/askVoticContext";
import { AskLink } from "../src/ask/documentSections";
import { useAnswerListening } from "../src/ask/useAnswerListening";
import { AskAnswerFooter } from "../src/ask/AskAnswerFooter";
import { AnswerSourceLine } from "../src/ask/AnswerSourceLine";
import { AskDocumentSheet } from "../src/ask/AskDocumentSheet";
import { AskHeader } from "../src/ask/AskHeader";
import { HearInDocumentCard } from "../src/ask/HearInDocumentCard";
import { documents_to_ask, useAskDocument } from "../src/ask/useAskDocument";
import { LARGE_TEXT } from "../src/reader/components/ReaderPanel";
import { document_page_colors } from "../src/reader/listenLook";
import { AskFailureCard } from "../src/ask/AskFailureCard";
import { ask_text } from "../src/ask/askText";
import { conversation_turns } from "../src/ask/conversationTurns";
import { ConversationTurns, NewAnswerButton } from "../src/ask/ConversationTurns";
import { useConversationScroll } from "../src/ask/useConversationScroll";
import { summary_failure, useAskOnce } from "../src/ask/useAskOnce";
import { answer_passage } from "../src/ask/answerPassage";
import { useActivity } from "../src/activity/ActivityProvider";
import { ask_event_for } from "../src/activity/askCategories";
import { useOnboarding } from "../src/onboarding/OnboardingProvider";
import { useVoticPurpose } from "../src/personalization/PurposeProvider";
import { ask_suggestions, HELP_SUGGESTIONS, notes_suggestions } from "../src/personalization/suggestions";
import { usePersonalization } from "../src/personalization/usePersonalization";
import { AskConversationMenu } from "../src/ask/AskConversationMenu";
import { conversation_summary_request, CONVERSATION_SUMMARY_PROMPT } from "../src/ask/conversationSummary";
import { useQuickNoteEditor } from "../src/notes/useQuickNoteEditor";

type Message = {
  role: "user" | "votic";
  text: string;
  saved?: boolean;
  source?: AskAnswerSource;
  link?: AskLink;
  /** The heading of the linked passage's part of the document, shown with its number. */
  sectionTitle?: string;
  /** A notice (such as a daily limit) rather than an answer: not saved to Notes or sent as history. */
  fallback?: boolean;
  summary?: boolean;
};
type PromptFlight = { label: string; x: number; y: number; dx: number; dy: number };
/** Timestamp and unique id for a note saved from an answer (called only from the Save button). */
function answer_note_stamp() {
  const now = Date.now();
  return { now, id: "votic-note-" + now + "-" + Math.random().toString(36).slice(2, 7) };
}
/** How high a suggestion jumps on its way into the question box. */
const JUMP_HEIGHT = 72;

function suggestions_for(kind: AskVoticContext["kind"], documentPrompts: string[]) {
  if (kind === "notes") return notes_suggestions(documentPrompts);
  return kind === "general" ? HELP_SUGGESTIONS : documentPrompts;
}
function welcome_text(kind: AskVoticContext["kind"], emptyLibrary: boolean) {
  if (kind === "notes")
    return "Ask about these notes, connect ideas across them, or turn them into a summary.";
  if (kind === "document") return "Ask about this document, clarify a passage, or find an idea you heard.";
  return emptyLibrary
    ? "Add a document, and you can ask anything about it. Until then, ask me how to use Votic."
    : "Ask how to use Votic, or choose a document to ask about.";
}
/** What the header says Ask Votic is asking about. */
function asking_about(context: AskVoticContext) {
  if (context.kind === "document") return readable_title(context.title);
  return context.kind === "general" ? "Using Votic" : context.label;
}
/** Wide enough for a colored header above the conversation; otherwise the header scrolls away with it. */
function keeps_header(window: { height: number; fontScale: number }) {
  return window.height >= 560 && window.fontScale <= LARGE_TEXT;
}

export function AskVotic({ embedded = false }: { embedded?: boolean }) {
  const quickNote = useQuickNoteEditor();
  const { theme } = useVoticTheme();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // The tabs stay mounted, so this screen sets the status bar only while it is the one showing.
  const focused = useIsFocused();
  const { explanationStyle } = useVoticPurpose();
  const personalization = usePersonalization();
  const onboarding = useOnboarding();
  const { record_ask } = useActivity();
  const { documents, loaded, save_passage, open_document, add_quick_note } = useDocumentLibrary();
  const params = useLocalSearchParams<AskVoticParams>();
  const { document: askDocument, choose: choose_document } = useAskDocument(documents);
  const [choosing, setChoosing] = useState(false);
  const context = resolve_ask_votic_context(documents, askDocument, params);
  const contextKey = ask_votic_context_key(askDocument?.id, params);
  const initialQuestion = initial_question_from_params(params);
  const notesScopeLabel = context.kind === "notes" || context.kind === "notes-missing" ? context.label : "";
  const { reduceMotion, handsFreeSend, textSize } = useAccessibilityPreferences();
  // Chosen from the person's personalization answers, or the purpose chosen in earlier versions.
  // Asked about notes, or for help with Votic, the suggestions are about that instead of "this document".
  const suggestedPrompts = suggestions_for(
    context.kind,
    ask_suggestions(personalization.answers, personalization.purpose),
  );
  const [question, setQuestion] = useState(initialQuestion);
  const [voiceReveal, setVoiceReveal] = useState<TextRevealFrame | null>(null);
  const [voicePhase, setVoicePhase] = useState<VoiceInputPhase>("idle");
  const [voiceLevel, setVoiceLevel] = useState({ value: 0, at: 0 });
  const [voiceError, setVoiceError] = useState("");
  const voiceBusy = !["idle", "error"].includes(voicePhase);
  const [voiceCounting, setVoiceCounting] = useState(false);
  const dictation = useRef<DictationControls | null>(null);
  const answerListening = useAnswerListening(contextKey, !voiceBusy, askDocument?.playbackRate);
  const showRecording = voiceBusy && voicePhase !== "reviewing";
  const [messages, setMessages] = useState<Message[]>([]);
  const [sending, setSending] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState("");
  const [attachConversation, conversation] = useConversationScroll(
    messages.filter((message) => message.role === "votic").length,
  );
  const text = ask_text(textSize);
  const inputRef = useRef<TextInputNode>(null);
  useWebAutoGrow(inputRef, question, INPUT_MIN_HEIGHT, INPUT_MAX_HEIGHT);
  const lastQuestion = useRef("");
  const { summaryFailed, setSummaryFailed, ask_once } = useAskOnce();
  const [flight, setFlight] = useState<PromptFlight | null>(null);
  const rootRef = useRef<View>(null);
  const composerTargetRef = useRef<View>(null);
  const promptRefs = useRef<Record<string, View | null>>({});
  const promptEntry = useState(() => new Animated.Value(1))[0];
  const sendBounce = useState(() => new Animated.Value(0))[0];
  const flightProgress = useState(() => new Animated.Value(0))[0];
  // The Ask tab stays mounted, so start a fresh conversation whenever its document or notes context changes.
  const contextKeyRef = useRef(contextKey);
  const generation = useRef(0);
  useEffect(() => {
    if (contextKeyRef.current === contextKey) return;
    contextKeyRef.current = contextKey;
    generation.current += 1;
    lastQuestion.current = "";
    setMessages([]);
    setQuestion(initialQuestion);
    setVoicePhase("idle");
    setVoiceReveal(null);
    setVoiceError("");
    setError("");
    setSending(false);
    setSummarizing(false);
    setRetrying(false);
    setLaunching(false);
    setFlight(null);
  }, [contextKey, initialQuestion]);
  function settle_prompt(label: string) {
    setQuestion(label);
    promptEntry.setValue(0);
    sendBounce.setValue(0);
    Animated.parallel([
      Animated.timing(promptEntry, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(sendBounce, {
          toValue: 8,
          duration: 120,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(sendBounce, {
          toValue: 0,
          damping: 7,
          stiffness: 210,
          mass: 0.65,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }
  function choose_prompt(label: string) {
    if (reduceMotion) {
      setQuestion(label);
      return;
    }
    const source = promptRefs.current[label];
    const target = composerTargetRef.current;
    const root = rootRef.current;
    if (!source || !target || !root) {
      settle_prompt(label);
      return;
    }
    root.measureInWindow((rootX, rootY) =>
      source.measureInWindow((sourceX, sourceY, _sourceWidth, sourceHeight) =>
        target.measureInWindow((targetX, targetY) => {
          const x = sourceX - rootX + 16;
          const y = sourceY - rootY + sourceHeight / 2 - 10;
          setFlight({ label, x, y, dx: targetX - rootX + 16 - x, dy: targetY - rootY + 12 - y });
          flightProgress.setValue(0);
          requestAnimationFrame(() =>
            Animated.timing(flightProgress, {
              toValue: 1,
              duration: 620,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }).start(() => {
              setFlight(null);
              settle_prompt(label);
            }),
          );
        }),
      ),
    );
  }
  // Android can deliver Return twice before React re-renders, so a ref (not state) blocks a second send at once.
  const sendLock = useRef(false);
  /** Sends the typed question, a retry of `retryQuestion`, or `spoken`: the words a voice question just put in the box. */
  async function send(retryQuestion?: string, spoken?: string) {
    if (sendLock.current) return;
    sendLock.current = true;
    try {
      await submit_question(retryQuestion, spoken);
    } finally {
      sendLock.current = false;
    }
  }
  async function submit_question(retryQuestion?: string, spoken?: string) {
    const retry = typeof retryQuestion === "string";
    const clean = (retryQuestion ?? spoken ?? question).trim();
    // A spoken question arrives as the microphone finishes, before its "done" has reached this screen.
    if (!can_submit_question(clean, sending || launching, voiceBusy, spoken)) return;
    Keyboard.dismiss();
    const askContext = context;
    const askGeneration = generation.current;
    const current = () => askGeneration === generation.current;
    setSummaryFailed(null);
    if (retry) setRetrying(true);
    else {
      // The send arrow lifts away on its own (SendArrow) as the question goes.
      setLaunching(false);
      setQuestion("");
      setMessages((v) => [...v, { role: "user", text: clean }]);
      lastQuestion.current = clean;
      // Retries resend the same question, so only first attempts are counted.
      record_ask(
        ask_event_for(clean, {
          newConversation: messages.length === 0,
          builtInPrompts: [...suggestedPrompts, initialQuestion].filter(Boolean),
        }),
      );
    }
    if (askContext.kind === "notes-missing") {
      setRetrying(false);
      setError(MISSING_NOTES_MESSAGE);
      return;
    }
    if (!retry) setError("");
    setSending(true);
    try {
      const { request, answer } = await ask_once(
        clean,
        Boolean(retry),
        () => prepare_ask_request(askContext, clean, messages),
        explanationStyle,
      );
      const grounded = answered_from_context(request, answer);
      const { link, sectionTitle } = answer_passage(
        answer_link(request, answer.sectionIndex),
        answer.quote,
        documents,
        answer.answer,
      );
      // Only a real answer counts toward "Ask Votic a question"; a notice (such as a limit) doesn't.
      if (grounded && answer.mode !== "built-in") onboarding.record_asked_votic();
      if (!current()) return;
      setError("");
      setMessages((v) => [
        ...v,
        grounded
          ? {
              role: "votic",
              text: answer.answer,
              source: askContext.kind === "general" ? undefined : (askContext.saveSource ?? undefined),
              link,
              sectionTitle,
            }
          : { role: "votic", text: answer.answer, fallback: true },
      ]);
    } catch (e) {
      if (current()) setError(e instanceof Error ? e.message : "Votic could not answer right now.");
    } finally {
      if (current()) {
        setSending(false);
        setRetrying(false);
      }
    }
  }
  async function summarize_conversation() {
    // After a failure the same request goes out again, so a summary that got lost on the way is not charged twice.
    const again = summaryFailed !== null;
    if (
      sendLock.current ||
      sending ||
      launching ||
      voiceBusy ||
      !messages.some((message) => message.role === "votic" && !message.fallback)
    )
      return;
    sendLock.current = true;
    const askGeneration = generation.current;
    // Its turn is the one that failed, so nothing else would bring it back into view.
    if (again) conversation.show_latest();
    setSending(true);
    setSummarizing(true);
    setSummaryFailed(null);
    setError("");
    try {
      const { request, answer } = await ask_once(
        CONVERSATION_SUMMARY_PROMPT,
        again,
        () => conversation_summary_request(messages, explanationStyle),
        explanationStyle,
        "summary",
      );
      if (askGeneration !== generation.current) return;
      if (!answered_from_context(request, answer)) {
        setSummaryFailed("final");
        setError(answer.answer);
        return;
      }
      setMessages((current) => [
        ...current,
        {
          role: "votic",
          text: answer.answer,
          summary: true,
          source:
            context.kind === "document" || context.kind === "notes"
              ? (context.saveSource ?? undefined)
              : undefined,
        },
      ]);
    } catch (error) {
      if (askGeneration === generation.current) {
        setSummaryFailed(summary_failure(error));
        setError(error instanceof Error ? error.message : "Votic could not summarize this conversation.");
      }
    } finally {
      sendLock.current = false;
      if (askGeneration === generation.current) {
        setSending(false);
        setSummarizing(false);
      }
    }
  }
  function open_answer_link(link: AskLink) {
    if (!documents.some((document) => document.id === link.documentId)) return;
    void answerListening.stop();
    open_document(link.documentId, link.sentenceIndex);
    router.push({
      pathname: "/reader",
      params: { mode: "listen", autoplay: "1", passage: String(link.sentenceIndex) },
    });
  }
  function can_save_answer(message: Message) {
    return Boolean(
      message.summary ||
      (message.source && documents.some((document) => document.id === message.source?.documentId)),
    );
  }
  function save_answer_to_notes(index: number) {
    const message = messages[index];
    if (!message || message.role !== "votic" || message.saved) return;
    const { now, id } = answer_note_stamp();
    if (message.summary && !message.source) {
      if (
        !add_quick_note({
          id,
          sentenceIndex: 0,
          text: "",
          note: message.text,
          title: "Ask Votic conversation summary",
          noteType: "key-point",
          tags: ["votic", "summary"],
          createdAt: now,
          updatedAt: now,
        })
      )
        return;
      setMessages((current) => current.map((item, i) => (i === index ? { ...item, saved: true } : item)));
      return;
    }
    if (!message.source) return;
    const note = answer_note_for_source(documents, message.source, message.text, now, id);
    if (!note) return;
    if (!save_passage(note.documentId, note.passage)) return;
    setMessages((current) => current.map((item, i) => (i === index ? { ...item, saved: true } : item)));
  }
  function change_document(id: string | null) {
    setChoosing(false);
    choose_document(id);
    // Notes to ask about came with the address of this screen.
    if (context.kind === "notes" || context.kind === "notes-missing")
      router.setParams({
        notesDocumentId: undefined,
        notesPassageId: undefined,
        notesPassageIds: undefined,
        initialQuestion: undefined,
      });
  }
  /** The passage an answer rests on, as long as its document is still in the library. */
  function source_card(message: Message) {
    const link = message.link;
    if (!link || !documents.some((document) => document.id === link.documentId)) return null;
    return (
      <HearInDocumentCard
        passage={link.sentenceIndex + 1}
        section={message.sectionTitle}
        on_press={() => open_answer_link(link)}
      />
    );
  }
  /** What the line above an answer says. An answer with a passage has the card below it instead. */
  function source_line(message: Message) {
    if (message.summary)
      return <Text style={[text.words, { color: theme.text, fontWeight: "700" }]}>Conversation summary</Text>;
    if (message.link) return undefined;
    if (message.fallback || context.kind === "general") return <AnswerSourceLine kind="help" />;
    return context.kind === "document" ? <AnswerSourceLine kind="document" /> : undefined;
  }
  function message_view(m: Message, i: number) {
    return (
      <View
        key={i}
        style={[
          s.message,
          m.role === "user" ? s.userMessage : s.voticMessage,
          m.role === "user" && { backgroundColor: theme.accent },
        ]}
      >
        {m.role === "votic" ? (
          <>
            {/* The source line or title goes under the status row, so "Thinking" turns into "Writing" in place
                instead of dropping below it. */}
            <AIResponse
              text={m.text}
              animate={!m.fallback}
              leads={!m.fallback && !m.summary}
              style={[text.words, { color: theme.text }]}
              header={source_line(m)}
            />
            {source_card(m)}
          </>
        ) : (
          <Text style={[text.words, { color: theme.onAccent }]}>{m.text}</Text>
        )}
        {m.role === "votic" ? (
          <AskAnswerFooter
            reportText={!m.fallback ? m.text : undefined}
            listen={{
              playing: answerListening.playingKey === String(i),
              failed: answerListening.errorKey === String(i),
              disabled: voiceBusy,
              on_press: () => void answerListening.toggle(String(i), m.text),
            }}
            save={
              can_save_answer(m) ? { saved: Boolean(m.saved), on_press: () => save_answer_to_notes(i) } : null
            }
          />
        ) : null}
      </View>
    );
  }
  function ask_again() {
    if (summaryFailed) void summarize_conversation();
    else void send(lastQuestion.current);
  }
  /** What sits under the last message: the status word while Votic works, or why there is no answer. */
  function pending_views() {
    const views = [];
    if (sending)
      views.push(
        // Same frame as an answer, so its status word sits exactly where the answer's "Writing" will.
        <View key="thinking" style={[s.message, s.voticMessage]}>
          <AIThinking
            summary={summarizing}
            question={messages.filter((message) => message.role === "user").at(-1)?.text}
            grounded={context.kind === "document" || context.kind === "notes"}
          />
        </View>,
      );
    if (error || retrying)
      views.push(
        <AskFailureCard
          key="failure"
          message={error}
          retrying={retrying}
          disabled={sending}
          on_retry={summaryFailed === "final" ? undefined : ask_again}
          summary={summaryFailed !== null}
        />,
      );
    return views;
  }
  function conversation_views() {
    // A summary has no question above it, so its status, its text and its failure make a turn of their own.
    const alone = summarizing || (Boolean(error) && summaryFailed !== null);
    return conversation_turns([
      ...messages.map((message, index) => ({
        starts: message.role === "user" || Boolean(message.summary),
        id: `${message.summary ? "summary" : "message"}-${index}`,
        view: message_view(message, index),
      })),
      ...pending_views().map((view, index) => ({
        starts: alone && index === 0,
        id: `summary-${messages.length}`,
        view,
      })),
    ]);
  }
  const conversationActions = [
    {
      label: "Quick notes",
      icon: "create-outline" as const,
      opens_sheet: true,
      on_press: quickNote.open_quick_note,
    },
    {
      label: "Summarize",
      icon: "sparkles-outline" as const,
      disabled:
        sending ||
        launching ||
        voiceBusy ||
        !messages.some((message) => message.role === "votic" && !message.fallback),
      on_press: () => void summarize_conversation(),
    },
  ];
  const emptyLibrary = loaded && !documents_to_ask(documents).length;
  const color = context.kind === "document" ? document_color(context.documentId) : null;
  const headerStays = keeps_header(window);
  const header = (
    <ThemeColors colors={color && document_page_colors(color)}>
      <AskHeader
        eyebrow={emptyLibrary && context.kind === "general" ? "Ask Votic about" : "Asking about"}
        title={asking_about(context)}
        color={color}
        on_close={embedded ? undefined : () => router.back()}
        action={
          emptyLibrary
            ? {
                label: "Add a document",
                hint: "Opens Documents, where you can add one",
                icon: "add",
                on_press: () => router.navigate("/documents"),
              }
            : {
                label: "Change document",
                hint: "Shows your documents, and help with Votic",
                icon: "swap-horizontal",
                on_press: () => setChoosing(true),
              }
        }
        menu={
          // Its menu keeps the screen's own colors.
          <ThemeColors colors={theme}>
            <AskConversationMenu ink={color ? DOCUMENT_INK : undefined} actions={conversationActions} />
          </ThemeColors>
        }
      />
    </ThemeColors>
  );
  return (
    <SafeAreaView
      edges={embedded ? ["left", "right"] : ["bottom", "left", "right"]}
      style={[s.safe, { backgroundColor: theme.background }]}
    >
      {color && focused ? <StatusBar barStyle="dark-content" /> : null}
      <View style={{ height: insets.top, backgroundColor: color?.main ?? theme.surface }} />
      {/* Not "height": on Android the tab bar hides as the keyboard opens, and the two resized each other forever. */}
      <KeyboardAvoidingView testID="ask-keyboard-space" style={s.safe} behavior="padding">
        <View ref={rootRef} style={s.safe}>
          {headerStays ? header : null}
          <View style={s.safe}>
            <FadingScrollView
              ref={attachConversation}
              testID="ask-conversation"
              contentContainerStyle={s.messages}
              keyboardShouldPersistTaps="handled"
              onLayout={conversation.measure}
              on_offset={conversation.track_offset}
              onScrollBeginDrag={conversation.take_over}
            >
              {headerStays ? null : <View style={s.headerInside}>{header}</View>}
              {messages.length === 0 ? (
                <View style={s.welcome}>
                  <AskVoticEmptyAnimation />
                  <Text style={[s.welcomeTitle, { color: theme.text }]}>What can I help you with?</Text>
                  <Text style={[s.body, s.welcomeBody, { color: theme.mutedText }]}>
                    {welcome_text(context.kind, emptyLibrary)}
                  </Text>
                  <View style={s.prompts}>
                    {suggestedPrompts.map((label, i) => (
                      <Pressable
                        ref={(node) => {
                          promptRefs.current[label] = node;
                        }}
                        key={label}
                        accessibilityRole="button"
                        accessibilityLabel={label}
                        accessibilityHint="Puts this in the question box"
                        onPress={() => choose_prompt(label)}
                        style={({ pressed }) => [
                          s.prompt,
                          { backgroundColor: theme.surfaceMuted, opacity: pressed ? 0.68 : 1 },
                        ]}
                      >
                        <Ionicons
                          name={
                            i === 0
                              ? "sparkles-outline"
                              : i === 1
                                ? "bulb-outline"
                                : i === 2
                                  ? "school-outline"
                                  : "search-outline"
                          }
                          size={17}
                          color={theme.accentText}
                        />
                        <Text style={[s.promptText, { color: theme.accentText }]}>{label}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : (
                <ConversationTurns turns={conversation_views()} scroll={conversation} style={s.turn} />
              )}
              {messages.length === 0 ? pending_views() : null}
              <UsageLimitNotice />
            </FadingScrollView>
            <NewAnswerButton scroll={conversation} />
          </View>
          <View>
            {voiceError && voiceError !== NO_SPEECH_MESSAGE ? (
              <Text
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                style={[s.voiceError, { color: theme.text }]}
              >
                {voice_error_text(voiceError, voicePhase)}
              </Text>
            ) : null}
            <View
              testID="voice-composer"
              style={[
                s.composer,
                embedded && s.composerAboveTabs,
                voicePhase === "error" && s.recordingComposer,
                { borderTopColor: theme.border, backgroundColor: theme.background },
              ]}
            >
              <View
                ref={composerTargetRef}
                style={[s.inputMotion, voicePhase === "error" && s.recordingInput]}
              >
                <Animated.View
                  style={{
                    opacity: promptEntry,
                    transform: [
                      { translateY: promptEntry.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) },
                    ],
                  }}
                >
                  {showRecording ? (
                    // Recording takes the question box's place, at the same size.
                    <View style={[s.input, s.recording, { backgroundColor: theme.surfaceMuted }]}>
                      <VoiceRecordingArea
                        phase={voicePhase}
                        level={voiceLevel.value}
                        sampleTime={voiceLevel.at}
                        counting={voiceCounting}
                        on_cancel={() =>
                          voiceCounting ? dictation.current?.stop_countdown() : dictation.current?.cancel()
                        }
                      />
                    </View>
                  ) : voiceReveal && voicePhase === "reviewing" ? (
                    // One line while your words appear; the box grows to fit once they're all there.
                    <RevealingText
                      frame={voiceReveal}
                      singleLine
                      style={[s.input, { color: theme.text, backgroundColor: theme.surfaceMuted }]}
                    />
                  ) : (
                    <TextInput
                      ref={inputRef}
                      accessibilityLabel="Ask Votic a question"
                      value={question}
                      editable={!voiceBusy}
                      onChangeText={setQuestion}
                      placeholder={
                        voiceError === NO_SPEECH_MESSAGE
                          ? NO_SPEECH_MESSAGE
                          : notesScopeLabel
                            ? "Ask about these notes"
                            : askDocument
                              ? "Ask about this document"
                              : "Ask how to use Votic"
                      }
                      placeholderTextColor={theme.mutedText}
                      multiline
                      maxLength={1000}
                      style={[s.input, { color: theme.text, backgroundColor: theme.surfaceMuted }]}
                      onSubmitEditing={() => void send()}
                    />
                  )}
                </Animated.View>
              </View>
              <Animated.View style={{ transform: [{ translateY: sendBounce }] }}>
                <KeyboardDictationButton
                  key={contextKey}
                  value={question}
                  controls={dictation}
                  hands_free={handsFreeSend}
                  on_countdown_change={setVoiceCounting}
                  on_phase_change={(phase) => {
                    if (phase === "starting") void answerListening.stop();
                    setVoicePhase(phase);
                  }}
                  on_level_change={(value) => setVoiceLevel({ value, at: Date.now() })}
                  on_error_change={setVoiceError}
                  on_reveal_change={setVoiceReveal}
                  onChangeText={setQuestion}
                  onFocus={() => inputRef.current?.focus()}
                  disabled={sending || launching}
                  sending={sending || launching}
                  on_send={(spoken) => void send(undefined, spoken)}
                />
              </Animated.View>
            </View>
          </View>
          {flight ? (
            <Animated.View
              pointerEvents="none"
              style={[
                s.flyingWords,
                {
                  left: flight.x,
                  top: flight.y,
                  opacity: flightProgress.interpolate({
                    inputRange: [0, 0.92, 1],
                    outputRange: [1, 1, 0.4],
                  }),
                  // One jump: a quick crouch, an arc up and over, and a small landing squash in the box.
                  transform: [
                    {
                      translateX: flightProgress.interpolate({
                        inputRange: [0, 0.12, 1],
                        outputRange: [0, 0, flight.dx],
                      }),
                    },
                    {
                      translateY: flightProgress.interpolate({
                        inputRange: [0, 0.12, 0.34, 0.56, 0.78, 1],
                        outputRange: [
                          0,
                          4,
                          flight.dy * 0.25 - JUMP_HEIGHT * 0.75,
                          flight.dy * 0.5 - JUMP_HEIGHT,
                          flight.dy * 0.75 - JUMP_HEIGHT * 0.75,
                          flight.dy,
                        ],
                      }),
                    },
                    {
                      rotate: flightProgress.interpolate({
                        inputRange: [0, 0.12, 0.5, 1],
                        outputRange: ["0deg", "0deg", "-5deg", "0deg"],
                      }),
                    },
                    {
                      scaleY: flightProgress.interpolate({
                        inputRange: [0, 0.12, 0.3, 0.92, 1],
                        outputRange: [1, 0.85, 1.06, 1, 0.88],
                      }),
                    },
                    {
                      scaleX: flightProgress.interpolate({
                        inputRange: [0, 0.12, 0.3, 0.92, 1],
                        outputRange: [1, 1.08, 0.96, 1, 1.06],
                      }),
                    },
                  ],
                },
              ]}
            >
              <Text numberOfLines={1} style={[s.flightText, { color: theme.accentText }]}>
                {flight.label}
              </Text>
            </Animated.View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
      <AskDocumentSheet
        visible={choosing}
        documents={documents_to_ask(documents)}
        selected={
          context.kind === "document" ? context.documentId : context.kind === "general" ? null : undefined
        }
        on_choose={change_document}
        on_close={() => setChoosing(false)}
      />
      {quickNote.editor}
    </SafeAreaView>
  );
}
export default function Assistant() {
  return <AskVotic />;
}
/** The question box: one 24-point line to start, growing a line at a time up to six, then scrolling. */
const INPUT_LINE = 24;
const INPUT_PADDING = 12;
const INPUT_MIN_HEIGHT = INPUT_LINE + INPUT_PADDING * 2;
const INPUT_MAX_HEIGHT = INPUT_LINE * 6 + INPUT_PADDING * 2;

const s = StyleSheet.create({
  safe: { flex: 1 },
  // Reaches the edges of the page it scrolls with.
  headerInside: { marginHorizontal: -spacing.xl, marginTop: -spacing.xl },
  messages: { padding: spacing.xl, gap: spacing.lg, flexGrow: 1 },
  turn: { gap: spacing.lg },
  welcome: { marginTop: spacing.md, gap: spacing.sm, alignItems: "center" },
  searchMascot: { width: 150, height: 126, marginBottom: spacing.sm },
  welcomeTitle: { ...typography.screenTitle, fontSize: 26, textAlign: "center" },
  welcomeBody: { textAlign: "center" },
  prompts: { width: "100%", gap: 8, marginTop: 12 },
  prompt: {
    minHeight: controlSizes.minimumTouch,
    borderRadius: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  promptText: { fontSize: 15, fontWeight: "600" },
  body: { ...typography.body },
  message: { paddingVertical: spacing.sm },
  userMessage: {
    maxWidth: "92%",
    alignSelf: "flex-end",
    borderRadius: 16,
    paddingHorizontal: spacing.md,
  },
  // Its status row is tall enough to tap, so it moves up a little towards the question.
  voticMessage: { marginTop: -spacing.md, gap: spacing.md },
  status: { fontSize: 14 },
  composer: {
    borderTopWidth: 1,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
  },
  // Clear of the round Ask button, which rises above the bar.
  composerAboveTabs: { paddingBottom: spacing.xl },
  inputMotion: { flex: 1, minWidth: 0 },
  recordingInput: { flexBasis: "100%", flexGrow: 0 },
  recordingComposer: { flexWrap: "wrap", justifyContent: "flex-end" },
  voiceError: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, fontSize: 13, lineHeight: 19 },
  // Grows with each line of the question, up to six lines, then scrolls (as in the Reader).
  input: {
    width: "100%",
    minHeight: INPUT_MIN_HEIGHT,
    maxHeight: INPUT_MAX_HEIGHT,
    borderRadius: 18,
    paddingHorizontal: spacing.lg,
    paddingTop: INPUT_PADDING,
    paddingBottom: INPUT_PADDING,
    lineHeight: INPUT_LINE,
    fontSize: 16,
  },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  recording: { flexDirection: "row", alignItems: "center", paddingVertical: 0 },
  flyingWords: { position: "absolute", zIndex: 20, maxWidth: 230 },
  flightText: { fontSize: 14, fontWeight: "700", maxWidth: 220 },
});
