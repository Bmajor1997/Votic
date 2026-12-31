import { can_submit_question } from "../src/voice/questionSubmission";
import { DocumentCover } from "../src/components/DocumentCover";
import { UsageLimitNoticeCard, useUsageLimitNotice } from "../src/subscription/UsageLimitNotice";
import { useReaderMotion } from "../src/motion/useReaderMotion";
import { useReaderDuration } from "../src/reader/useReaderDuration";
import { speech_start_guard } from "../src/reader/speechStartGuard";
import { PlaybackMorph } from "../src/motion/PlaybackMorph";
import { FeedbackPop } from "../src/motion/FeedbackPop";
import { ModeMotion } from "../src/motion/ModeMotion";
import { MotionFeedbackNotice } from "../src/motion/MotionFeedback";
import { ReaderTitleBridge } from "../src/motion/ReaderTitleBridge";
import { ReaderTools } from "../src/reader/components/ReaderTools";
import { FindHighlight } from "../src/reader/components/FindHighlight";
import { useReaderFind } from "../src/reader/useReaderFind";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as Speech from "expo-speech";
import { type ComponentProps, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useReaderPreparation } from "../src/reader/useReaderPreparation";
import {
  Alert,
  AppState,
  Animated,
  BackHandler,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAccessibilityPreferences } from "../src/accessibility/AccessibilityProvider";
import { useActivity } from "../src/activity/ActivityProvider";
import { ask_event_for } from "../src/activity/askCategories";
import { useAccountData } from "../src/storage/AccountDataProvider";
import {
  notification_player,
  notification_payload,
  valid_playback_state,
} from "../src/playback/notificationPlayback";
import { useReaderActivity } from "../src/activity/useReaderActivity";
import { ask_votic } from "../src/api/voticApi";
import {
  answered_from_context,
  answer_link,
  answer_note_for_source,
  AskAnswerSource,
  conversation_messages,
  prepare_ask_request,
  resolve_ask_votic_context,
} from "../src/ask/askVoticContext";
import { AskLink } from "../src/ask/documentSections";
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
import { useQuickNoteEditor } from "../src/notes/useQuickNoteEditor";
import { conversation_summary_request, CONVERSATION_SUMMARY_PROMPT } from "../src/ask/conversationSummary";
import { useAnswerListening } from "../src/ask/useAnswerListening";
import { AskAnswerFooter } from "../src/ask/AskAnswerFooter";
import { AskAnswerSourceChip } from "../src/ask/AskAnswerSourceChip";
import { AnswerTip } from "../src/ask/AnswerTip";
import { AskFailureCard } from "../src/ask/AskFailureCard";
import { ask_text } from "../src/ask/askText";
import { conversation_turns } from "../src/ask/conversationTurns";
import { ConversationTurns, NewAnswerButton } from "../src/ask/ConversationTurns";
import { useConversationScroll } from "../src/ask/useConversationScroll";
import { summary_failure, useAskOnce } from "../src/ask/useAskOnce";
import { answer_passage } from "../src/ask/answerPassage";
import { AskConversationMenu, type AskConversationAction } from "../src/ask/AskConversationMenu";
import { VoticLogo } from "../src/components/VoticLogo";
import { controlSizes, radii, spacing, typography } from "../src/design/tokens";
import { useDocumentLibrary } from "../src/documents/DocumentLibraryProvider";
import { document_time_spent } from "../src/documents/insights";
import { document_heading, readable_title } from "../src/documents/documentDisplay";
import { split_passages } from "../src/documents/passages";
import { create_throttled_saver } from "../src/documents/throttledSaver";
import { useDocumentTransition } from "../src/navigation/DocumentTransitionProvider";
import { useOnboarding } from "../src/onboarding/OnboardingProvider";
import { useVoticPurpose } from "../src/personalization/PurposeProvider";
import { reader_motion } from "../src/navigation/readerTransform";
import { clean_tags } from "../src/notes/noteMetadata";
import { format_playback_rate, normalize_playback_rate } from "../src/playback/rates";
import { CompletionModal, type FinishSummary } from "../src/reader/components/CompletionModal";
import { FINISH_SUMMARY_QUESTION, MIN_PASSAGES_TO_SUMMARIZE, next_up } from "../src/reader/finish";
import { ReadingPages } from "../src/reader/components/ReadingPages";
import { SeekableProgress, ToolButton } from "../src/reader/components/ReaderControls";
import { ReaderSettingsSheet, ReaderSheet } from "../src/reader/components/ReaderSettingsSheet";
import { PassageDraft, SavePassageSheet } from "../src/reader/components/SavePassageSheet";
import { sheetStyles } from "../src/reader/components/sheetStyles";
import {
  clock_label,
  location_at_scroll,
  location_for_progress,
  passage_tokens,
  progress_for_location,
  reader_type,
  spoken_word_size,
  speech_segment,
  word_at_speech_offset,
  word_matches,
  passages_left_label,
} from "../src/reader/readerText";
import { DeviceVoice, votic_voice_preview } from "../src/reader/voices";
import { current_voice_name, useDeviceVoices } from "../src/voices/useDeviceVoices";
import { pronounce } from "../src/reader/pronunciationDictionary";
import { PronunciationSheet, usePronunciationEditor } from "../src/reader/components/PronunciationSheet";
import { ReaderThemeProvider, useVoticTheme } from "../src/theme/ThemeProvider";
import { WalkthroughOverlay } from "../src/walkthrough/WalkthroughOverlay";
import {
  useWalkthrough,
  useWalkthroughTarget,
  useWalkthroughTrigger,
  useAnswerSourceTip,
} from "../src/walkthrough/WalkthroughProvider";
import { ACCESSIBLE_FONT_BOLD } from "../src/reader/readerFontNames";

/** Read: the document without audio controls. Listen: the document with narration controls. */
type ReaderMode = "read" | "listen";

const PROGRESS_SYNC_INTERVAL_MS = 2000;
// Ask Votic replaces the Reader dock with a compact composer and closes along the same curve.
const ASK_TRANSITION_MS = 320;
const ASK_OPEN_EASING = Easing.out(Easing.cubic);
const ASK_CLOSE_EASING = Easing.in(Easing.cubic);
const ASK_COMPOSER_HEIGHT = 72;
/** The question box: one 20-point line to start, growing a line at a time up to six, then scrolling. */
const ASK_INPUT_LINE = 20;
const ASK_INPUT_PADDING = 13;
const ASK_INPUT_MIN_HEIGHT = ASK_INPUT_LINE + ASK_INPUT_PADDING * 2;
const ASK_INPUT_MAX_HEIGHT = ASK_INPUT_LINE * 6 + ASK_INPUT_PADDING * 2;
// Ask Votic never covers more than half the Reader, so the document stays in view; answers scroll inside.
const ASK_CONVERSATION_MAX_HEIGHT = 460;
const ASK_CONVERSATION_MAX_SHARE = 0.5;
const READING_BOTTOM_PADDING = 190;

/** closed → opening → open → closing → closed; askProgress runs 0 (panel hidden) → 1 (panel up) and back. */
type AskPhase = "closed" | "opening" | "open" | "closing";

type ReaderAskMessage = {
  revealed?: boolean;
  role: "user" | "votic";
  text: string;
  saved?: boolean;
  source?: AskAnswerSource;
  link?: AskLink;
  /** The document heading the answer's passage sits under ("Job Description"), when there is one. */
  sectionTitle?: string;
  /** A notice (such as a daily limit) rather than an answer: not saved to Notes or sent as history. */
  fallback?: boolean;
  /** A Catch me up reminder, shown as its own "Where you left off" card so it isn't mistaken for a summary. */
  catchUp?: { percent: number; title: string };
};
// `after`: how many messages came before it, so later answers (such as Catch me up) appear below it, not hidden above.
type ConversationSummary = {
  /** Counts the summaries made of this conversation. A new one is a new turn, not the last one moved down. */
  turn: number;
  text: string;
  source?: AskAnswerSource;
  saved?: boolean;
  after: number;
};

export default function Reader() {
  return (
    <ReaderThemeProvider>
      <ReaderContent />
    </ReaderThemeProvider>
  );
}

function ReaderContent() {
  const usageLimitNotice = useUsageLimitNotice();
  const quickNote = useQuickNoteEditor();
  const { theme } = useVoticTheme();
  const { uid } = useAccountData();
  const [nativePlayer] = useState(notification_player);
  const accessibility = useAccessibilityPreferences();
  const transition = useDocumentTransition();
  const onboarding = useOnboarding();
  const { explanationStyle } = useVoticPurpose();
  const window = useWindowDimensions();
  const [availableHeight, setAvailableHeight] = useState<number | null>(null);
  const {
    activeDocument,
    flush,
    documents,
    open_document,
    save_passage,
    remove_passage,
    update_progress,
    complete_document,
    update_playback_rate,
  } = useDocumentLibrary();
  const {
    showSaved,
    titleNode,
    rootNode: readerRoot,
    titleOpacity,
    bookmarkTrigger,
    closing,
    startReaderTransition: start_reader_transition,
  } = useReaderMotion();
  const activeId = activeDocument?.id;
  const nextUp = useMemo(() => next_up(documents, activeId), [documents, activeId]);
  const passages = useMemo(
    () => split_passages(activeDocument?.plainText || ""),
    [activeDocument?.plainText],
  );
  const [index, setIndex] = useState(activeDocument?.sentenceIndex || 0);
  const [wordIndex, setWordIndex] = useState(activeDocument?.wordIndex || 0);
  const [rate, setRate] = useState(normalize_playback_rate(activeDocument?.playbackRate || 1));
  const [playing, setPlaying] = useState(false);
  const walkthrough = useWalkthrough();
  const documentTarget = useWalkthroughTarget("reader.document");
  const progressTarget = useWalkthroughTarget("reader.progress");
  const askTarget = useWalkthroughTarget("reader.ask");
  const playTarget = useWalkthroughTarget("reader.play");
  const moreTarget = useWalkthroughTarget("reader.more");
  const toolsTarget = useWalkthroughTarget("reader.tools");
  const closeTarget = useWalkthroughTarget("reader.close");
  const bookmarkTarget = useWalkthroughTarget("reader.bookmark");
  const askComposerTarget = useWalkthroughTarget("reader.askComposer");
  const [answerSourceRef, answerTipShown, finish_answer_tip] = useAnswerSourceTip();
  const [sheet, setSheet] = useState<ReaderSheet>(null);
  const [completionOpen, setCompletionOpen] = useState(false);
  const [finishSummary, setFinishSummary] = useState<FinishSummary>({ status: "idle" });
  const finishGeneration = useRef(0);
  const [saveOpen, setSaveOpen] = useState(false);
  const [listenExpanded, setListenExpanded] = useState(false);
  const [dockHeight, setDockHeight] = useState(ASK_COMPOSER_HEIGHT);
  const [askComposerHeight, setAskComposerHeight] = useState(50);
  const [askVoiceErrorHeight, setAskVoiceErrorHeight] = useState(76);
  const [askPhase, setAskPhase] = useState<AskPhase>("closed");
  const askOpen = askPhase !== "closed";
  const askClosing = askPhase === "closing";
  // Ask Votic replaces the listening dock while it is (or is becoming) open.
  const dockCovered = askPhase === "opening" || askPhase === "open";
  // 0 is the Reader alone, 1 is the panel fully up; opening and closing are the same animation reversed.
  const [askProgress] = useState(() => new Animated.Value(0));
  const [askQuestion, setAskQuestion] = useState("");
  const {
    askVoiceReveal,
    setAskVoiceReveal,
    askVoicePhase,
    setAskVoicePhase,
    askVoiceLevel,
    setAskVoiceLevel,
    askVoiceError,
    setAskVoiceError,
    askVoiceBusy,
    askVoiceCounting,
    setAskVoiceCounting,
  } = useAskVoicePresentation();
  const askDictation = useRef<DictationControls | null>(null);
  /** Whether narration should resume after the next voice question in this Ask session. */
  const pausedForVoice = useRef(false);
  const [voicePausedNote, setVoicePausedNote] = useState(false);
  const answerListening = useAnswerListening(
    activeId || "",
    askOpen && !askClosing && !askVoiceBusy,
    activeDocument?.playbackRate,
  );
  // The end card's summary has its own read-aloud, active only while the card is open.
  const summaryListening = useAnswerListening(activeId || "", completionOpen, activeDocument?.playbackRate);
  const showAskRecording = askVoiceBusy && askVoicePhase !== "reviewing";
  const [askMessages, setAskMessages] = useState<ReaderAskMessage[]>([]);
  const [askSending, setAskSending] = useState(false);
  const askInputRef = useRef<TextInput>(null);
  useWebAutoGrow(askInputRef, askQuestion, ASK_INPUT_MIN_HEIGHT, ASK_INPUT_MAX_HEIGHT);
  const [askError, setAskError] = useState("");
  const { unanswered, setUnanswered, summaryFailed, setSummaryFailed, ask_once } = useAskOnce();
  const [conversationSummary, setConversationSummary] = useState<ConversationSummary | null>(null);
  const { after: summaryAt, turn: summary_turn } = conversationSummary ?? { after: 0, turn: 0 };
  const [conversationSaved, setConversationSaved] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const { voices, names: voiceNames, loaded: voicesLoaded } = useDeviceVoices();
  // The saved pronunciations, and the word pressed and held in Listen mode while its sheet is open. Opening it pauses.
  const pronunciationEditor = usePronunciationEditor(uid, () => {
    if (playing) void stop();
  });
  const pronunciations = pronunciationEditor.entries;
  const [previewVoiceIdentifier, setPreviewVoiceIdentifier] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  // Every summary made counts: a second one replaces the first, so whether one exists would not change.
  const [attachConversation, conversation] = useConversationScroll(
    askMessages.filter((message) => message.role === "votic").length + summary_turn,
  );
  const askText = ask_text(accessibility.textSize);
  const speechSession = useRef(0);
  const speechUtterance = useRef(0);
  const seekWasPlaying = useRef(false);
  const sentenceLayout = useRef<Record<number, { y: number; height: number }>>({});
  const scrollOffset = useRef(0);
  const viewportHeight = useRef(0);
  const manuallyScrolling = useRef(false);
  const [readerReady, setReaderReady] = useState(false);
  const completedRef = useRef(activeDocument?.progress === 1);
  const askGeneration = useRef(0);
  const params = useLocalSearchParams<{ autoplay?: string; mode?: ReaderMode }>();
  // How someone opened the document decides the controls: Read has no audio controls, Listen does.
  // An explicit Read request takes precedence over a stale autoplay parameter.
  const listening = params.mode !== "read" && (params.mode === "listen" || params.autoplay === "1");
  const contentHeight = useRef(0);
  const { readerPrepared, listenScrollPending } = useReaderPreparation(listening);
  // Set when the position jumps (seek, prev/next) so Read mode scrolls there once.
  const scrollToPosition = useRef(false);
  // Reading counts only while someone is engaged with the page; listening counts while narration plays.
  const engaged = useReaderActivity(activeId, playing);
  const find = useReaderFind(
    passages,
    stop,
    (at) => {
      const y = sentenceLayout.current[at]?.y;
      if (y !== undefined) scrollRef.current?.scrollTo({ y, animated: false });
    },
    index,
  );
  const { record_ask } = useActivity();
  const hasAskConversation =
    askMessages.length > 0 || askSending || Boolean(askError) || Boolean(conversationSummary) || summarizing;
  // Answers drawn from the document (not notices such as a daily limit) can be saved and summarized.
  const documentAnswers = askMessages.filter(
    (message) => message.role === "votic" && !message.fallback,
  ).length;
  // What applies to the whole conversation sits in the header's menu rather than under the answers.
  // Summaries cover both sides of the conversation; Quick notes opens the Notes editor.
  const conversationActions: AskConversationAction[] = [
    { label: "Quick notes", icon: "create-outline", opens_sheet: true, on_press: quickNote.open_quick_note },
    {
      label: "Summarize",
      icon: "sparkles-outline",
      disabled: !documentAnswers || summarizing || askSending,
      on_press: () => void summarize_conversation(),
    },
    ...(documentAnswers
      ? [
          {
            label: conversationSaved ? "Conversation saved to Notes" : "Save conversation to Notes",
            icon: "bookmark-outline" as const,
            done: conversationSaved,
            on_press: save_conversation_to_notes,
          },
        ]
      : []),
  ];
  // Keep the empty composer compact; recording happens inside the same one-line bar.
  const minimumAskHeight = askComposerHeight + 22 + (askVoiceError ? askVoiceErrorHeight : 0);
  const askPanelHeight = hasAskConversation
    ? Math.max(
        minimumAskHeight + 48,
        Math.min(
          ASK_CONVERSATION_MAX_HEIGHT,
          Math.floor((availableHeight ?? window.height) * ASK_CONVERSATION_MAX_SHARE),
        ),
      )
    : Math.max(ASK_COMPOSER_HEIGHT, minimumAskHeight + 48);
  // Word-by-word progress stays local; the library (and storage) hears about it every couple of seconds and on pause/close.
  const [progressSync] = useState(() =>
    create_throttled_saver<{ id: string; progress: number; index: number; wordIndex: number }>((value) => {
      if (!completedRef.current) update_progress(value.id, value.progress, value.index, value.wordIndex);
    }, PROGRESS_SYNC_INTERVAL_MS),
  );
  const readingType = reader_type(
    accessibility.textSize,
    accessibility.readingSpacing,
    accessibility.readerFont,
    accessibility.textSpacing,
  );
  const progress = useMemo(
    () => progress_for_location(passages, index, wordIndex),
    [passages, index, wordIndex],
  );

  // Android's service keeps owning narration after this screen or the JS runtime is suspended.
  const nativeError = useRef<string | null>(null);
  const receive_native_playback = useEffectEvent(
    (state: ReturnType<NonNullable<typeof nativePlayer>["get_state"]>) => {
      if (!valid_playback_state(state, uid) || state.documentId !== activeId || !listening) return;
      setIndex(state.passageIndex);
      setWordIndex(state.wordIndex);
      setPlaying(state.playing);
      if (state.error && state.error !== nativeError.current) {
        nativeError.current = state.error;
        Alert.alert("Listening paused", state.error);
      } else if (!state.error) nativeError.current = null;
      if (state.completed) {
        completedRef.current = true;
        setCompletionOpen(true);
      }
    },
  );
  useEffect(() => {
    if (!nativePlayer) return;
    const frame = requestAnimationFrame(() => receive_native_playback(nativePlayer.get_state()));
    const listener = nativePlayer.addListener("state", (state) => receive_native_playback(state));
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") receive_native_playback(nativePlayer.get_state());
    });
    return () => {
      cancelAnimationFrame(frame);
      listener.remove();
      appState.remove();
    };
  }, [nativePlayer, activeId, listening]);

  // Effect events read the latest render's functions without restarting the effects that call them.
  const on_hardware_back = useEffectEvent(() => {
    // With Ask Votic open, Back closes it (the same way as its X) and the Reader stays open.
    if (find.open) find.close();
    else if (askOpen) close_ask_votic();
    else void close_reader();
    return true;
  });
  const on_ask_settled = useEffectEvent((opened: boolean) => {
    if (opened) setAskPhase("open");
    else finish_ask_close();
  });
  const on_ask_closed = useEffectEvent(() => finish_ask_close());
  // Listen mode keeps the spoken word in view. In Read mode the reader's own scrolling sets the
  // position, so the page only moves for an explicit jump such as a seek.
  const on_position_change = useEffectEvent(() => {
    if (scrollToPosition.current) {
      scrollToPosition.current = false;
      follow_active_word(true);
    } else if (listening && accessibility.sentenceFlow) follow_active_word();
  });

  useEffect(
    () => () => {
      speechSession.current += 1;
      void Speech.stop();
    },
    [],
  );
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => on_hardware_back());
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (
      !activeId ||
      !passages.length ||
      completedRef.current ||
      (activeDocument?.sentenceIndex === index && activeDocument.wordIndex === wordIndex)
    )
      return;
    progressSync.schedule({ id: activeId, progress, index, wordIndex });
  }, [
    activeId,
    activeDocument?.sentenceIndex,
    activeDocument?.wordIndex,
    passages.length,
    progress,
    index,
    wordIndex,
    progressSync,
  ]);
  useEffect(
    () => () => {
      void progressSync.flush();
    },
    [progressSync],
  );
  useEffect(() => {
    on_position_change();
  }, [index, wordIndex, accessibility.reduceMotion, accessibility.sentenceFlow]);
  // Read entry cancels queued utterances and voice previews without moving the saved position.
  const on_read_entry = useEffectEvent(() => {
    void progressSync.flush();
    setPlaying(false);
    setPreviewVoiceIdentifier(null);
    setListenExpanded(false);
    setSheet((current) => (current === "listen" ? null : current));
  });
  useEffect(() => {
    if (listening) return;
    speechSession.current += 1;
    void Speech.stop();
    void nativePlayer?.pause().catch(() => {});
    const frame = requestAnimationFrame(() => on_read_entry());
    return () => cancelAnimationFrame(frame);
  }, [listening, nativePlayer]);
  // Continue Listening from Home starts narration once it is ready.
  const autoplayed = useRef(false);
  const on_ready_to_autoplay = useEffectEvent(() => {
    const state = nativePlayer?.get_state();
    if (state && valid_playback_state(state, uid) && state.documentId === activeId && state.playing) return;
    speak();
  });
  useEffect(() => {
    if (!listening || !readerReady || autoplayed.current || params.autoplay !== "1" || !passages.length)
      return;
    autoplayed.current = true;
    on_ready_to_autoplay();
  }, [listening, readerReady, params.autoplay, passages.length]);
  useEffect(() => {
    askGeneration.current += 1;
    const frame = requestAnimationFrame(() => {
      on_ask_closed();
      setAskQuestion("");
      setAskMessages([]);
      setAskSending(false);
      setAskError("");
      setSummaryFailed(null);
      setConversationSummary(null);
      setConversationSaved(false);
      setSummarizing(false);
      finishGeneration.current += 1;
      setFinishSummary({ status: "idle" });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeId, setSummaryFailed]);
  // One animation for both directions: the panel slides up over the lower part of the Reader, and back down.
  // A reversal mid-way (Ask tapped while closing, or the X while opening) continues from wherever the
  // progress is. The panel unmounts only once closing has finished.
  useEffect(() => {
    if (askPhase !== "opening" && askPhase !== "closing") return;
    const opening = askPhase === "opening";
    const animation = Animated.timing(askProgress, {
      toValue: opening ? 1 : 0,
      duration: ASK_TRANSITION_MS,
      easing: opening ? ASK_OPEN_EASING : ASK_CLOSE_EASING,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) on_ask_settled(opening);
    });
    return () => animation.stop();
  }, [askPhase, askProgress]);

  function open_ask_votic() {
    if (askPhase === "opening" || askPhase === "open") return;
    onboarding.mark_tip_seen("reader-ask");
    pausedForVoice.current = playing;
    void stop();
    if (accessibility.reduceMotion) {
      askProgress.stopAnimation();
      askProgress.setValue(1);
      setAskPhase("open");
      return;
    }
    setAskPhase("opening");
  }
  /** The X, Android Back, and answer links all close Ask Votic here. Narration and position are left alone. */
  function close_ask_votic() {
    void answerListening.stop();
    setAskMessages((messages) => messages.map((message) => ({ ...message, revealed: true })));
    if (!askOpen || askClosing) return;
    Keyboard.dismiss();
    if (accessibility.reduceMotion) {
      finish_ask_close();
      return;
    }
    setAskPhase("closing");
  }
  function finish_ask_close() {
    pausedForVoice.current = false;
    setVoicePausedNote(false);
    askProgress.stopAnimation();
    askProgress.setValue(0);
    setAskPhase("closed");
    setAskVoicePhase("idle");
    setAskVoiceReveal(null);
    setAskVoiceError("");
  }

  // Android can deliver Return twice before React re-renders, so a ref (not state) blocks a second send at once.
  const askLock = useRef(false);
  /** Sends the typed question, a retry of `retry`, or `spoken`: the words a voice question just put in the box. */
  async function send_ask_votic(spoken?: string, retry?: string) {
    if (askLock.current) return;
    askLock.current = true;
    try {
      await submit_ask_question(spoken, retry);
    } finally {
      askLock.current = false;
    }
  }
  function show_unanswered(text: string, error: unknown) {
    setAskError(error instanceof Error ? error.message : "Votic could not answer right now.");
    setUnanswered(text);
  }
  /** Shows a new question and counts it. A retry's question is already the last message, and was counted. */
  function add_question(text: string) {
    record_ask(ask_event_for(text, { newConversation: askMessages.length === 0 }));
    setAskQuestion("");
    setAskMessages((current) => [...current, { role: "user", text }]);
    return askMessages;
  }
  async function submit_ask_question(spoken?: string, retry?: string) {
    const clean = (retry ?? spoken ?? askQuestion).trim();
    // A spoken question arrives as the microphone finishes, before its "done" has reached this screen.
    if (!can_submit_question(clean, askSending || summarizing, askVoiceBusy, spoken) || !activeDocument)
      return;
    Keyboard.dismiss();
    const generation = askGeneration.current;
    const context = resolve_ask_votic_context(documents, activeDocument, {});
    const history = retry ? askMessages.slice(0, -1) : add_question(clean);
    setAskError("");
    setUnanswered("");
    setSummaryFailed(null);
    setAskSending(true);
    try {
      const { request, answer } = await ask_once(
        clean,
        Boolean(retry),
        () => prepare_ask_request(context, clean, history),
        explanationStyle,
      );
      const grounded = answered_from_context(request, answer);
      // Point at the exact passage holding the sentence the answer rests on, not just the start of its section.
      const { link, sectionTitle } = answer_passage(
        answer_link(request, answer.sectionIndex),
        answer.quote,
        activeDocument ? [activeDocument] : [],
        answer.answer,
      );
      // Only a real answer counts toward "Ask Votic a question"; a notice (such as a limit) doesn't.
      if (grounded && answer.mode !== "built-in") onboarding.record_asked_votic();
      if (generation !== askGeneration.current) return;
      setAskMessages((current) => [
        ...current,
        grounded
          ? {
              role: "votic",
              text: answer.answer,
              source:
                context.kind === "document" || context.kind === "notes"
                  ? (context.saveSource ?? undefined)
                  : undefined,
              link,
              sectionTitle,
            }
          : { role: "votic", text: answer.answer, fallback: true },
      ]);
    } catch (error) {
      if (generation === askGeneration.current) show_unanswered(clean, error);
    } finally {
      if (generation === askGeneration.current) setAskSending(false);
    }
  }

  /** One Ask Votic message: the person's question, or Votic's answer with listen, passage and save controls. */
  function ask_message_view(message: (typeof askMessages)[number], messageIndex: number) {
    if (message.role === "votic" && message.catchUp)
      return (
        <View
          key={messageIndex}
          style={[s.catchUpCard, { backgroundColor: theme.surfaceMuted, borderLeftColor: theme.accent }]}
        >
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel="Where you left off"
            style={s.summaryTitleRow}
          >
            <Ionicons accessible={false} name="bookmark" size={17} color={theme.accent} />
            <Text style={[s.summaryTitle, { color: theme.text }]}>Where you left off</Text>
          </View>
          <Text style={[s.askAnswerSource, { color: theme.mutedText }]}>
            {message.catchUp.percent}% through {readable_title(message.catchUp.title)}
          </Text>
          <AIResponse
            text={message.text}
            animate={!message.revealed}
            style={[askText.words, { color: theme.text }]}
          />
          <AskAnswerFooter
            reportText={message.text}
            listen={{
              playing: answerListening.playingKey === String(messageIndex),
              failed: answerListening.errorKey === String(messageIndex),
              disabled: askVoiceBusy,
              on_press: () => void answerListening.toggle(String(messageIndex), message.text, stop),
            }}
          />
        </View>
      );
    return message.role === "user" ? (
      <View key={messageIndex} style={[s.askUserMessage, theme.isDark && { backgroundColor: theme.accent }]}>
        <Text style={[askText.words, s.askUserText]}>{message.text}</Text>
      </View>
    ) : (
      <View key={messageIndex} style={s.askAnswer}>
        {/* The chip goes under the status row, so "Reading" turns into "Writing" in place. */}
        <AIResponse
          text={message.text}
          animate={!message.fallback && !message.revealed}
          style={[askText.words, { color: theme.text }]}
          header={
            <View
              ref={messageIndex === askMessages.length - 1 && !message.fallback ? answerSourceRef : undefined}
              collapsable={false}
              style={s.askAnswerSourceInResponse}
            >
              <AskAnswerSourceChip
                kind={message.fallback ? "help" : message.link ? "passage" : "document"}
                passage={message.link ? message.link.sentenceIndex + 1 : undefined}
                section={message.sectionTitle}
                documentTitle={document_heading(activeDocument, "this document")}
                filename={activeDocument?.sourceName}
                on_press={message.link ? () => open_ask_answer_link(message.link!) : undefined}
              />
            </View>
          }
        />
        <AskAnswerFooter
          reportText={!message.fallback ? message.text : undefined}
          listen={{
            playing: answerListening.playingKey === String(messageIndex),
            failed: answerListening.errorKey === String(messageIndex),
            disabled: askVoiceBusy,
            on_press: () => void answerListening.toggle(String(messageIndex), message.text, stop),
          }}
          save={
            message.source
              ? {
                  saved: Boolean(message.saved),
                  on_press: () => save_ask_answer(messageIndex),
                }
              : null
          }
        />
      </View>
    );
  }

  function ask_conversation_turns() {
    const items = askMessages.map((message, index) => ({
      starts: message.role === "user" || Boolean(message.role === "votic" && message.catchUp),
      id: `message-${index}`,
      view: ask_message_view(message, index),
    }));
    if (conversationSummary)
      items.splice(summaryAt, 0, {
        starts: true,
        id: `summary-${summary_turn}`,
        view: (
          <ConversationSummaryCard
            key="conversation-summary"
            summary={conversationSummary}
            listen={{
              playing: answerListening.playingKey === "summary",
              failed: answerListening.errorKey === "summary",
              disabled: askVoiceBusy,
              on_press: () => void answerListening.toggle("summary", conversationSummary.text, stop),
            }}
            on_save={save_conversation_summary}
          />
        ),
      });
    // A summary has no question above it, so its status and its failure make a turn of their own.
    const alone = summarizing || (Boolean(askError) && summaryFailed !== null);
    return conversation_turns([
      ...items,
      ...ask_pending_views().map((view, index) => ({
        starts: alone && index === 0,
        id: `summary-${summary_turn + 1}`,
        view,
      })),
    ]);
  }
  /** What sits under the last message: the status word while Votic works, or why there is no answer. */
  function ask_pending_views() {
    const views = [];
    if (askSending || summarizing)
      views.push(
        // Same frame as an answer, so its status word sits where the answer's "Writing" will.
        <View key="thinking" style={s.askAnswer}>
          <AIThinking
            summary={summarizing}
            question={askMessages.filter((message) => message.role === "user").at(-1)?.text}
            grounded
          />
        </View>,
      );
    let retry: (() => void) | undefined;
    if (summaryFailed === "again") retry = () => void summarize_conversation();
    else if (!summaryFailed && unanswered) retry = () => void send_ask_votic(undefined, unanswered);
    if (askError)
      views.push(
        <AskFailureCard
          key="failure"
          message={askError}
          disabled={askSending || summarizing}
          on_retry={retry}
          summary={summaryFailed !== null}
        />,
      );
    if (answerTipShown && !views.length) views.push(<AnswerTip key="tip" on_done={finish_answer_tip} />);
    return views;
  }
  function save_ask_answer(messageIndex: number) {
    const message = askMessages[messageIndex];
    if (!message?.source || message.role !== "votic" || message.saved) return;
    const now = Date.now();
    const note = answer_note_for_source(
      documents,
      message.source,
      message.text,
      now,
      `votic-note-${now}-${Math.random().toString(36).slice(2, 7)}`,
    );
    if (!note) return;
    if (!save_passage(note.documentId, note.passage)) return;
    setAskMessages((current) =>
      current.map((item, index) => (index === messageIndex ? { ...item, saved: true } : item)),
    );
  }

  async function summarize_conversation() {
    // After a failure the same request goes out again, so a summary that got lost on the way is not charged twice.
    const again = summaryFailed !== null;
    if (
      !activeDocument ||
      summarizing ||
      askSending ||
      !askMessages.some((message) => message.role === "votic" && !message.fallback)
    )
      return;
    const generation = askGeneration.current;
    const context = resolve_ask_votic_context(documents, activeDocument, {});
    // Its turn is the one that failed, so nothing else would bring it back into view.
    if (again) conversation.show_latest();
    setSummarizing(true);
    setSummaryFailed(null);
    setAskError("");
    setUnanswered("");
    try {
      const { request, answer } = await ask_once(
        CONVERSATION_SUMMARY_PROMPT,
        again,
        () => conversation_summary_request(askMessages, explanationStyle),
        explanationStyle,
        "summary",
      );
      if (generation !== askGeneration.current) return;
      // A notice (such as a daily limit) is not a summary, so it is shown as an error instead of as notes.
      if (!answered_from_context(request, answer)) {
        setSummaryFailed("final");
        setAskError(answer.answer);
        return;
      }
      setConversationSummary({
        turn: summary_turn + 1,
        after: askMessages.length,
        text: answer.answer,
        source:
          context.kind === "document" || context.kind === "notes"
            ? (context.saveSource ?? undefined)
            : undefined,
      });
    } catch (error) {
      if (generation === askGeneration.current) {
        setSummaryFailed(summary_failure(error));
        setAskError(error instanceof Error ? error.message : "Votic could not summarize this conversation.");
      }
    } finally {
      if (generation === askGeneration.current) setSummarizing(false);
    }
  }

  function save_conversation_summary() {
    if (!conversationSummary?.source || conversationSummary.saved) return;
    const now = Date.now();
    const note = answer_note_for_source(
      documents,
      conversationSummary.source,
      conversationSummary.text,
      now,
      `votic-summary-${now}-${Math.random().toString(36).slice(2, 7)}`,
    );
    if (!note) return;
    if (
      !save_passage(note.documentId, {
        ...note.passage,
        title: "Ask Votic conversation summary",
        noteType: "key-point",
        tags: ["votic", "summary"],
      })
    )
      return;
    setConversationSummary((current) => (current ? { ...current, saved: true } : current));
  }

  function save_conversation_to_notes() {
    if (conversationSaved || !activeDocument) return;
    const messages = conversation_messages(askMessages);
    if (!messages.some((message) => message.role === "votic")) return;
    const context = resolve_ask_votic_context(documents, activeDocument, {});
    if ((context.kind !== "document" && context.kind !== "notes") || !context.saveSource) return;
    const now = Date.now();
    const transcript = messages
      .map((message) => `${message.role === "user" ? "You" : "Votic"}: ${message.text}`)
      .join("\n\n");
    const note = answer_note_for_source(
      documents,
      context.saveSource,
      transcript,
      now,
      `votic-conversation-${now}-${Math.random().toString(36).slice(2, 7)}`,
    );
    if (!note) return;
    if (
      !save_passage(note.documentId, {
        ...note.passage,
        title: "Ask Votic conversation",
        noteType: "note",
        tags: ["votic", "conversation"],
      })
    )
      return;
    setConversationSaved(true);
  }

  function open_ask_answer_link(link: AskLink) {
    if (!documents.some((document) => document.id === link.documentId)) return;
    open_document(link.documentId, link.sentenceIndex);
    // The Reader keeps its own position, so a link into the open document has to move it here too.
    if (link.documentId === activeId && passages[link.sentenceIndex] !== undefined) {
      setIndex(link.sentenceIndex);
      setWordIndex(0);
    }
    close_ask_votic();
  }

  function close_reader() {
    if (closing.current) return;
    closing.current = true;
    if (nativePlayer) {
      void progressSync.flush();
      void answerListening.stop();
      void Speech.stop().catch(() => {});
    } else {
      void answerListening.stop();
      void stop().catch(() => {});
    }
    // Cleanup starts immediately; a slow native speech promise must not hold navigation hostage.
    transition.close_reader(() => router.back());
  }
  function prepare_reader() {
    if (!viewportHeight.current) return;
    if (passages.length && sentenceLayout.current[index] === undefined) return;
    if (readerPrepared.current) {
      // Switching from Read to Listen mounts a new page, which opens at the saved sentence rather than the top.
      if (listenScrollPending.current) follow_active_word(true, false);
      listenScrollPending.current = false;
      return;
    }
    readerPrepared.current = true;
    follow_active_word(true, false);
    requestAnimationFrame(() => {
      setReaderReady(true);
      start_reader_transition();
    });
  }
  /** Keeps narration focused without changing the Reader's layout when its dock changes mode. */
  function follow_active_word(
    force = false,
    animated = !accessibility.reduceMotion,
    viewport = viewportHeight.current,
  ) {
    if (manuallyScrolling.current && !force) return;
    const layout = sentenceLayout.current[index];
    if (!layout || !viewport) return;
    const words = Math.max(1, word_matches(passages[index] || "").length);
    const wordFraction = Math.max(0, Math.min(1, wordIndex / words));
    const estimatedY = layout.y + layout.height * wordFraction;
    const top = scrollOffset.current + 24;
    const bottom = scrollOffset.current + viewport * 0.7;
    if (force || estimatedY < top || estimatedY > bottom)
      scrollRef.current?.scrollTo({ y: Math.max(0, estimatedY - viewport * 0.45), animated });
  }
  function measure_sentence(sentenceIndex: number, event: LayoutChangeEvent) {
    const { y, height } = event.nativeEvent.layout;
    sentenceLayout.current[sentenceIndex] = { y, height };
    if (sentenceIndex === index) prepare_reader();
  }
  function track_scroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    engaged();
    scrollOffset.current = event.nativeEvent.contentOffset.y;
    if (event.nativeEvent.contentSize?.height) contentHeight.current = event.nativeEvent.contentSize.height;
    // Only the reader's own scrolling moves the reading position, never the Reader's programmatic scrolls.
    if (manuallyScrolling.current) sync_reading_position();
  }
  /** Read mode: the document position follows the reading line as the person scrolls. */
  function sync_reading_position() {
    if (listening || completedRef.current) return;
    const location = location_at_scroll(passages, sentenceLayout.current, {
      offset: scrollOffset.current,
      viewport: viewportHeight.current,
      contentHeight: contentHeight.current,
    });
    if (!location) return;
    // React skips the render when the passage and word have not changed, so small scrolls stay quiet.
    setIndex(location.sentenceIndex);
    setWordIndex(location.wordIndex);
  }
  async function stop() {
    void progressSync.flush();
    speechSession.current += 1;
    setPlaying(false);
    setPreviewVoiceIdentifier(null);
    await Speech.stop();
    await nativePlayer?.pause().catch(() => {});
  }
  async function preview_voice(voice: DeviceVoice, name: string) {
    await answerListening.stop();
    if (!listening) return;
    const session = ++speechSession.current;
    setPlaying(false);
    await Speech.stop();
    await nativePlayer?.pause().catch(() => {});
    if (session !== speechSession.current) return;
    setPreviewVoiceIdentifier(voice.identifier);
    const clear_preview = () =>
      setPreviewVoiceIdentifier((current) => (current === voice.identifier ? null : current));
    Speech.speak(votic_voice_preview(name), {
      voice: voice.identifier,
      rate: 1,
      onDone: clear_preview,
      onStopped: clear_preview,
      onError: clear_preview,
    });
  }
  function speak(at = index, startWord = at === index ? wordIndex : 0) {
    void answerListening.stop();
    if (!listening) return;
    const session = speechSession.current + 1;
    speechSession.current = session;
    if (nativePlayer) void begin_native_speech(at, startWord, session);
    else void begin_speech(at, startWord, session, true);
  }
  async function begin_native_speech(at: number, startWord: number, session: number, playbackRate = rate) {
    if (!nativePlayer || !uid || !activeDocument || !passages[at]) return;
    try {
      await Speech.stop();
      if (session !== speechSession.current) return;
      const payload = notification_payload(
        uid,
        activeDocument,
        passages,
        pronunciations,
        at,
        startWord,
        playbackRate,
        accessibility.voiceIdentifier,
      );
      await nativePlayer.start(payload);
      if (session !== speechSession.current) return;
      completedRef.current = false;
      setIndex(at);
      setWordIndex(startWord);
      onboarding.mark_tip_seen("reader-listen");
      // The service's state event sets playing after TTS is ready, rather than pretending audio started.
    } catch {
      if (session !== speechSession.current) return;
      setPlaying(false);
      Alert.alert(
        "Could not start listening",
        "Votic could not start background listening. Check your device's reading voices and try again.",
      );
    }
  }
  async function begin_speech(
    at: number,
    startWord: number,
    session: number,
    clearQueue: boolean,
    playbackRate = rate,
  ) {
    if (!listening || !activeDocument || !passages[at] || session !== speechSession.current) return;
    if (clearQueue) await Speech.stop();
    if (session !== speechSession.current) return;
    const passage = passages[at];
    const segment = speech_segment(passage, startWord);
    const spoken = pronounce(segment.text, pronunciations);
    const spokenText = spoken.text;
    // Keep each passage continuous so the voice retains sentence rhythm and pronunciation.
    // Each utterance has its own token: late callbacks from a finished passage are stale.
    const utterance = ++speechUtterance.current;
    const is_current = () => session === speechSession.current && utterance === speechUtterance.current;
    setIndex(at);
    setWordIndex(segment.startWord);
    setPlaying(true);
    onboarding.mark_tip_seen("reader-listen");
    // The device's speech engine can fail without a callback (for example with no voices installed), so a passage that
    // never starts is reported instead of leaving Play silently doing nothing.
    const guard = speech_start_guard(() => {
      if (is_current()) speech_failed();
    });
    Speech.speak(spokenText, {
      rate: playbackRate,
      voice: accessibility.voiceIdentifier || undefined,
      onStart: () => {
        guard.started();
        if (!is_current()) return;
        setIndex(at);
        setWordIndex(segment.startWord);
      },
      onBoundary: (event: any) => {
        guard.started();
        if (!is_current() || (event?.name && event.name !== "word")) return;
        // Follow the native boundary directly: it fires as the word is spoken, so the highlight stays with the audio.
        const boundary = Number(event?.charIndex);
        const next =
          spokenText === segment.text
            ? word_at_speech_offset(segment, boundary)
            : Number.isFinite(boundary)
              ? segment.startWord + spoken.source_word_at(boundary)
              : null;
        if (next !== null) setWordIndex(next);
      },
      onDone: () => {
        guard.started();
        if (!is_current()) return;
        if (at < passages.length - 1) void begin_speech(at + 1, 0, session, false, playbackRate);
        else finish_document(false);
      },
      onStopped: () => {
        guard.started();
        if (is_current()) setPlaying(false);
      },
      onError: () => {
        guard.started();
        if (is_current()) speech_failed();
      },
    });
  }
  function speech_failed() {
    speechSession.current += 1;
    setPlaying(false);
    Alert.alert(
      "Could not start listening",
      "Votic couldn't start your device's reading voice. Check that a text-to-speech voice is installed, then try again.",
    );
  }
  function toggle() {
    if (playing) void stop();
    else speak();
  }
  async function jump(delta: number) {
    const resume = playing;
    const target = Math.max(0, Math.min(passages.length - 1, index + delta));
    await stop();
    scrollToPosition.current = true;
    setWordIndex(0);
    setIndex(target);
    if (resume && target !== index) speak(target, 0);
  }
  function begin_seek() {
    engaged();
    seekWasPlaying.current = playing;
    speechSession.current += 1;
    setPlaying(false);
    void Speech.stop();
    void nativePlayer?.pause().catch(() => {});
  }
  async function seek_to(value: number) {
    if (!activeDocument || !passages.length) return;
    const resume = seekWasPlaying.current;
    seekWasPlaying.current = false;
    const location = location_for_progress(passages, value);
    speechSession.current += 1;
    await Speech.stop();
    await nativePlayer?.pause().catch(() => {});
    scrollToPosition.current = true;
    setIndex(location.sentenceIndex);
    setWordIndex(location.wordIndex);
    completedRef.current = false;
    update_progress(activeDocument.id, value, location.sentenceIndex, location.wordIndex);
    if (resume) {
      const session = speechSession.current + 1;
      speechSession.current = session;
      if (nativePlayer) void begin_native_speech(location.sentenceIndex, location.wordIndex, session);
      else void begin_speech(location.sentenceIndex, location.wordIndex, session, false);
    }
  }
  async function change_rate(value: number) {
    const nextRate = normalize_playback_rate(value);
    const resume = playing;
    const resumeAt = { index, wordIndex };
    if (resume) await stop();
    setRate(nextRate);
    if (activeDocument) update_playback_rate(activeDocument.id, nextRate);
    if (resume) {
      const session = speechSession.current + 1;
      speechSession.current = session;
      if (nativePlayer) void begin_native_speech(resumeAt.index, resumeAt.wordIndex, session, nextRate);
      else void begin_speech(resumeAt.index, resumeAt.wordIndex, session, false, nextRate);
    }
  }
  function finish_document(stopSpeech = true) {
    if (!activeDocument || !passages.length) return;
    if (stopSpeech) {
      void stop();
      void nativePlayer?.stop().catch(() => {});
    }
    const finalIndex = passages.length - 1;
    const finalWord = Math.max(0, word_matches(passages[finalIndex]).length - 1);
    completedRef.current = true;
    setPlaying(false);
    setIndex(finalIndex);
    setWordIndex(finalWord);
    complete_document(activeDocument.id, finalIndex, finalWord);
    setCompletionOpen(true);
  }

  /** The end card's summary: the same request as Ask Votic's "Summarize this document" suggestion. */
  async function summarize_finished_document() {
    if (!activeDocument || finishSummary.status === "loading") return;
    const generation = ++finishGeneration.current;
    setFinishSummary({ status: "loading" });
    try {
      const context = resolve_ask_votic_context(documents, activeDocument, {});
      const request = prepare_ask_request(context, FINISH_SUMMARY_QUESTION, []);
      const answer = await ask_votic(
        FINISH_SUMMARY_QUESTION,
        request.document,
        request.history,
        explanationStyle,
        "summary",
      );
      if (generation !== finishGeneration.current) return;
      // A notice (such as a daily limit) is not a summary, so it is shown as a message with Try again.
      if (!answered_from_context(request, answer))
        setFinishSummary({ status: "error", message: answer.answer });
      else setFinishSummary({ status: "ready", text: answer.answer, saved: false });
    } catch (error) {
      if (generation === finishGeneration.current)
        setFinishSummary({
          status: "error",
          message:
            error instanceof Error ? error.message : "Votic could not summarize this document right now.",
        });
    }
  }

  function save_finish_summary() {
    if (!activeDocument || finishSummary.status !== "ready" || finishSummary.saved) return;
    const context = resolve_ask_votic_context(documents, activeDocument, {});
    const source = context.kind === "document" || context.kind === "notes" ? context.saveSource : null;
    if (!source) return;
    const now = Date.now();
    const note = answer_note_for_source(documents, source, finishSummary.text, now, `votic-summary-${now}`);
    if (!note) return;
    if (
      !save_passage(note.documentId, {
        ...note.passage,
        noteType: "key-point",
        tags: ["votic", "summary"],
        title: "Summary",
      })
    )
      return;
    setFinishSummary({ ...finishSummary, saved: true });
  }

  function close_completion() {
    void summaryListening.stop();
    setCompletionOpen(false);
  }

  function ask_follow_up() {
    close_completion();
    open_ask_votic();
  }

  function open_next_up(id: string) {
    close_completion();
    void stop();
    open_document(id);
    router.replace({ pathname: "/reader", params: { mode: listening ? "listen" : "read" } });
  }
  const { totalSeconds, elapsedSeconds } = useReaderDuration(activeDocument?.plainText, rate, progress);
  const sentenceHighlight =
    accessibility.highlightMode === "sentence" || accessibility.highlightMode === "both";
  const wordHighlight = accessibility.highlightMode === "word" || accessibility.highlightMode === "both";
  const passageId = "passage-" + index;
  const savedPassage = activeDocument?.savedPassages?.find((saved) => saved.id === passageId);
  function open_save_passage() {
    onboarding.mark_tip_seen("reader-bookmark");
    void stop();
    setSaveOpen(true);
  }
  // The Reader walkthrough waits until the document has finished opening.
  const flows = walkthrough.state.flows;
  const opened = readerReady && !transition.transitioning;
  useWalkthroughTrigger(
    [
      { id: "reader", when: opened },
      // "You're all set" waits until both Home and the Reader have been covered, whichever came first.
      { id: "allSet", when: opened && flows.reader?.status === "completed" && Boolean(flows.home) },
    ],
    { listening },
  );
  const { request: requestWalkthrough } = walkthrough;
  useEffect(() => {
    if (askPhase === "open") requestWalkthrough("reader.ask");
  }, [askPhase, requestWalkthrough]);

  function confirm_save_passage(draft: PassageDraft) {
    if (!activeDocument || !passages[index]) return;
    const now = Date.now();
    if (
      !save_passage(activeDocument.id, {
        id: passageId,
        sentenceIndex: index,
        text: passages[index],
        note: draft.note.trim(),
        title: draft.title.trim() || undefined,
        noteType: draft.noteType,
        tags: clean_tags(draft.tags),
        pinned: savedPassage?.pinned,
        createdAt: savedPassage?.createdAt || now,
        updatedAt: now,
      })
    )
      return;
    setSaveOpen(false);
    void flush()
      .then(() => showSaved("bookmark", activeDocument.title))
      .catch(() => {});
    // After the save sheet has closed, the first time a passage is saved from the Reader.
    if (!savedPassage) setTimeout(() => walkthrough.request("reader.saved"), 400);
  }
  function confirm_remove_passage() {
    if (!activeDocument || !savedPassage) return;
    remove_passage(activeDocument.id, savedPassage.id);
    setSaveOpen(false);
  }

  const {
    source: {
      scaleX: sourceScaleX,
      scaleY: sourceScaleY,
      translateX: sourceTranslateX,
      translateY: sourceTranslateY,
    },
    askPanelSlide,
    dockSlide,
    dockOpacity,
    readerOpacity,
  } = reader_motion({
    source: transition.sourceRect,
    window,
    transitionProgress: transition.progress,
    readerReady,
    askProgress,
    askPanelHeight,
    dockTravel: dockHeight + spacing.sm,
  });

  return (
    <View ref={readerRoot} testID="reader-surface" onLayout={start_reader_transition} style={s.safe}>
      <Animated.View
        style={[
          s.safe,
          {
            backgroundColor: theme.background,
            transform: [
              {
                translateX: transition.progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [sourceTranslateX, 0],
                }),
              },
              {
                translateY: transition.progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [sourceTranslateY, 0],
                }),
              },
              {
                scaleX: transition.progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [sourceScaleX, 1],
                }),
              },
              {
                scaleY: transition.progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [sourceScaleY, 1],
                }),
              },
            ],
          },
        ]}
      >
        <Animated.View onTouchStart={engaged} style={[s.safe, { opacity: readerOpacity }]}>
          <SafeAreaView edges={["top", "bottom", "left", "right"]} style={s.safe}>
            <KeyboardAvoidingView style={s.content} behavior={Platform.OS === "ios" ? "padding" : "height"}>
              <View
                testID="reader-available-space"
                style={{ flex: 1 }}
                onLayout={({ nativeEvent }) => setAvailableHeight(nativeEvent.layout.height)}
              >
                <View style={s.topBar}>
                  <Pressable
                    ref={closeTarget}
                    accessibilityRole="button"
                    accessibilityLabel="Close reader"
                    onPress={() => {
                      void close_reader();
                    }}
                    style={({ pressed }) => [sheetStyles.iconButton, { opacity: pressed ? 0.55 : 1 }]}
                  >
                    <Ionicons name="chevron-down" size={27} color={theme.text} />
                  </Pressable>
                  {listening ? (
                    <VoticLogo compact />
                  ) : (
                    <Text style={[s.progressText, { color: theme.mutedText, letterSpacing: 2 }]}>
                      READING
                    </Text>
                  )}
                  <View style={s.headerActions}>
                    <Pressable
                      ref={bookmarkTarget}
                      accessibilityRole="button"
                      accessibilityLabel={savedPassage ? "Edit saved passage" : "Save current passage"}
                      accessibilityState={{ selected: Boolean(savedPassage) }}
                      onPress={open_save_passage}
                      style={({ pressed }) => [sheetStyles.iconButton, { opacity: pressed ? 0.55 : 1 }]}
                    >
                      <FeedbackPop trigger={bookmarkTrigger}>
                        <Ionicons
                          name={savedPassage ? "bookmark" : "bookmark-outline"}
                          size={22}
                          color={savedPassage ? theme.accentText : theme.text}
                        />
                      </FeedbackPop>
                    </Pressable>
                  </View>
                </View>
                <ReaderTools
                  listening={listening}
                  stop={stop}
                  find={find}
                  voiceName={current_voice_name(voiceNames, accessibility.voiceIdentifier)}
                  on_voice={() => setSheet("voice")}
                />
                <View
                  ref={progressTarget}
                  collapsable={false}
                  style={[s.documentHeader, { borderBottomColor: theme.border }]}
                >
                  <View style={s.documentIdentity}>
                    {activeDocument ? <DocumentCover document={activeDocument} size="sm" /> : null}
                    <Animated.Text
                      ref={titleNode}
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.2}
                      style={[
                        s.title,
                        s.compactTitle,
                        {
                          color: theme.text,
                          opacity: titleOpacity,
                        },
                      ]}
                    >
                      {document_heading(activeDocument, "Document reader")}
                    </Animated.Text>
                  </View>
                  <View style={s.progressCopy}>
                    <Text maxFontSizeMultiplier={1.2} style={[s.progressText, { color: theme.mutedText }]}>
                      {Math.round(progress * 100)}% read
                    </Text>
                    <Text maxFontSizeMultiplier={1.2} style={[s.progressText, { color: theme.mutedText }]}>
                      {passages_left_label(Math.max(0, passages.length - index - 1))}
                    </Text>
                  </View>
                  <SeekableProgress
                    value={progress}
                    on_seek_start={begin_seek}
                    on_seek={(value) => void seek_to(value)}
                  />
                </View>
                {!listening ? (
                  <View ref={documentTarget} collapsable={false} style={s.textArea}>
                    <ReadingPages
                      passages={passages}
                      index={find.location?.index ?? index}
                      wordIndex={find.location?.word ?? wordIndex}
                      findQuery={find.open ? find.query.trim() : ""}
                      textStyle={readingType}
                      on_ready={() => {
                        if (!readerPrepared.current) {
                          readerPrepared.current = true;
                          setReaderReady(true);
                          start_reader_transition();
                        }
                      }}
                      on_location={(at, word) => {
                        if (find.open) return;
                        engaged();
                        setIndex(at);
                        setWordIndex(word);
                        if (activeId)
                          update_progress(activeId, progress_for_location(passages, at, word), at, word);
                      }}
                    />
                  </View>
                ) : (
                  <ScrollView
                    ref={(node) => {
                      scrollRef.current = node;
                      documentTarget(node);
                    }}
                    testID="reader-scroll"
                    style={s.textArea}
                    contentContainerStyle={s.readingContent}
                    scrollEventThrottle={16}
                    onLayout={(event) => {
                      viewportHeight.current = event.nativeEvent.layout.height;
                      prepare_reader();
                    }}
                    onScroll={track_scroll}
                    onContentSizeChange={(_width, height) => {
                      contentHeight.current = height;
                    }}
                    onScrollBeginDrag={() => {
                      manuallyScrolling.current = true;
                    }}
                    onMomentumScrollBegin={() => {
                      manuallyScrolling.current = true;
                    }}
                    onScrollEndDrag={() => {
                      sync_reading_position();
                      manuallyScrolling.current = false;
                    }}
                    onMomentumScrollEnd={() => {
                      sync_reading_position();
                      manuallyScrolling.current = false;
                    }}
                  >
                    <View testID="reader-document" style={s.passages}>
                      {passages.map((passage, passageIndex) => {
                        const current = passageIndex === index;
                        const tokens = current && listening ? passage_tokens(passage) : [];
                        return (
                          <Text
                            key={passageIndex}
                            onLayout={(event) => measure_sentence(passageIndex, event)}
                            {...(current &&
                              listening && {
                                accessibilityActions: [
                                  { name: "fix_pronunciation", label: "Fix how the current word is said" },
                                ],
                                onAccessibilityAction: (event: { nativeEvent: { actionName: string } }) => {
                                  if (event.nativeEvent.actionName === "fix_pronunciation")
                                    pronunciationEditor.open(
                                      tokens.find((token) => token.word === wordIndex)?.text,
                                    );
                                },
                              })}
                            style={[
                              s.sentence,
                              readingType,
                              { color: theme.text },
                              // Highlighting follows narration, so Read mode keeps the page plain.
                              listening &&
                                current &&
                                sentenceHighlight && { backgroundColor: theme.sentenceHighlight },
                            ]}
                          >
                            {find.open ? (
                              <FindHighlight text={passage} query={find.query.trim()} />
                            ) : current && listening ? (
                              tokens.map((token, tokenIndex) => {
                                if (token.word === null) return token.text;
                                const active = token.word === wordIndex;
                                return (
                                  <Text
                                    key={tokenIndex}
                                    onLongPress={() => pronunciationEditor.open(token.text)}
                                    style={
                                      active && wordHighlight
                                        ? {
                                            // The spoken word: its own highlight on top of the sentence's,
                                            // bold, and larger (the line height stays the same).
                                            backgroundColor: theme.wordHighlight,
                                            color: theme.text,
                                            ...(accessibility.wordEmphasis && {
                                              fontWeight: "900",
                                              fontSize: spoken_word_size(readingType.fontSize as number),
                                              ...(accessibility.readerFont === "accessible" && {
                                                fontFamily: ACCESSIBLE_FONT_BOLD,
                                              }),
                                            }),
                                          }
                                        : undefined
                                    }
                                  >
                                    {token.text}
                                  </Text>
                                );
                              })
                            ) : (
                              passage
                            )}
                          </Text>
                        );
                      })}
                    </View>
                  </ScrollView>
                )}
                <Animated.View
                  testID="reader-dock-container"
                  onLayout={(event) => {
                    const measured = Math.ceil(event.nativeEvent.layout.height);
                    if (measured > 0 && measured !== dockHeight) setDockHeight(measured);
                  }}
                  style={{ opacity: dockOpacity, transform: [{ translateY: dockSlide }] }}
                  pointerEvents={dockCovered ? "none" : "auto"}
                  accessibilityElementsHidden={dockCovered}
                  importantForAccessibility={dockCovered ? "no-hide-descendants" : "auto"}
                >
                  <View style={[s.dock, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                    <ModeMotion key={listening ? "listen" : "read"} listening={listening}>
                      <View style={s.compactDockActions}>
                        <Pressable
                          ref={askTarget}
                          accessibilityRole="button"
                          accessibilityLabel="Ask Votic about this page"
                          onPress={open_ask_votic}
                          style={({ pressed }) => [
                            s.readingAsk,
                            { backgroundColor: pressed ? theme.surfaceMuted : theme.surface },
                          ]}
                        >
                          <VoticLogo compact markOnly progress={progress} />
                          <Text numberOfLines={1} style={[s.readingAskText, { color: theme.text }]}>
                            Ask Votic
                          </Text>
                        </Pressable>
                        {listening && !listenExpanded ? (
                          <Pressable
                            ref={playTarget}
                            accessibilityRole="button"
                            accessibilityLabel={playing ? "Pause" : "Play"}
                            onPress={toggle}
                            style={({ pressed }) => [
                              s.compactPlay,
                              { backgroundColor: theme.playButton },
                              !accessibility.reduceMotion && { transform: [{ scale: pressed ? 0.95 : 1 }] },
                            ]}
                          >
                            <PlaybackMorph playing={playing} size={20} color={theme.playIcon} />
                          </Pressable>
                        ) : null}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            listening
                              ? listenExpanded
                                ? "Collapse listening controls"
                                : "Expand listening controls"
                              : listenExpanded
                                ? "Hide reading tools"
                                : "Show reading tools"
                          }
                          ref={moreTarget}
                          accessibilityState={{ expanded: listenExpanded }}
                          onPress={() => {
                            if (!listenExpanded) walkthrough.pressed("reader.more");
                            setListenExpanded((expanded) => !expanded);
                          }}
                          style={({ pressed }) => [s.expandButton, { opacity: pressed ? 0.62 : 1 }]}
                        >
                          <Text style={[s.expandLabel, { color: theme.mutedText }]}>
                            {listenExpanded ? "Less" : "More"}
                          </Text>
                          <Ionicons
                            name={listenExpanded ? "chevron-down" : "chevron-up"}
                            size={18}
                            color={theme.mutedText}
                          />
                        </Pressable>
                      </View>
                      {listening && listenExpanded ? (
                        <View style={[s.controls, s.compactControls]}>
                          <Pressable
                            disabled={index === 0}
                            accessibilityRole="button"
                            accessibilityLabel="Previous passage"
                            onPress={() => jump(-1)}
                            style={({ pressed }) => [
                              s.control,
                              { opacity: index === 0 ? 0.3 : pressed ? 0.55 : 1 },
                            ]}
                          >
                            <Ionicons
                              name="play-skip-back"
                              size={25}
                              color={index === 0 ? theme.mutedText : theme.text}
                            />
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={playing ? "Pause" : "Play"}
                            onPress={toggle}
                            style={({ pressed }) => [
                              s.play,
                              { backgroundColor: theme.playButton },
                              !accessibility.reduceMotion && { transform: [{ scale: pressed ? 0.96 : 1 }] },
                            ]}
                          >
                            <PlaybackMorph playing={playing} size={30} color={theme.playIcon} />
                          </Pressable>
                          <Pressable
                            disabled={!passages.length}
                            accessibilityRole="button"
                            accessibilityLabel={
                              index >= passages.length - 1 ? "Finish document" : "Next passage"
                            }
                            onPress={() => (index >= passages.length - 1 ? finish_document() : jump(1))}
                            style={({ pressed }) => [
                              s.control,
                              { opacity: !passages.length ? 0.3 : pressed ? 0.55 : 1 },
                            ]}
                          >
                            <Ionicons
                              name={index >= passages.length - 1 ? "checkmark" : "play-skip-forward"}
                              size={index >= passages.length - 1 ? 29 : 25}
                              color={theme.text}
                            />
                          </Pressable>
                        </View>
                      ) : null}
                      {listening && listenExpanded ? (
                        <View style={s.playbackMeta}>
                          <Text maxFontSizeMultiplier={1.15} style={[s.timeText, { color: theme.mutedText }]}>
                            {clock_label(elapsedSeconds)} / {clock_label(totalSeconds)}
                          </Text>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Voice: ${current_voice_name(voiceNames, accessibility.voiceIdentifier)}. Change voice`}
                            onPress={() => setSheet("voice")}
                            style={s.rateButton}
                          >
                            <Ionicons name="person-circle-outline" size={15} color={theme.mutedText} />
                            <Text
                              maxFontSizeMultiplier={1.15}
                              numberOfLines={1}
                              style={[s.rateText, { color: theme.mutedText }]}
                            >
                              {current_voice_name(voiceNames, accessibility.voiceIdentifier)}
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Playback speed ${format_playback_rate(rate)}`}
                            onPress={() => setSheet("listen")}
                            style={s.rateButton}
                          >
                            <Text
                              maxFontSizeMultiplier={1.15}
                              style={[s.rateText, { color: theme.mutedText }]}
                            >
                              {format_playback_rate(rate)}
                            </Text>
                            <Ionicons name="speedometer-outline" size={15} color={theme.mutedText} />
                          </Pressable>
                        </View>
                      ) : null}
                    </ModeMotion>
                    {/* Progress lives once, under the document title. */}
                    {listenExpanded ? (
                      <View
                        ref={toolsTarget}
                        collapsable={false}
                        style={[s.toolRow, { borderTopColor: theme.border }]}
                      >
                        <ToolButton
                          icon="text-outline"
                          label="Text"
                          active={sheet === "text"}
                          on_press={() => setSheet("text")}
                        />
                        <ToolButton
                          icon="color-palette-outline"
                          label="Color"
                          active={sheet === "color"}
                          on_press={() => setSheet("color")}
                        />
                        {listening ? (
                          <ToolButton
                            icon="headset-outline"
                            label="Listen"
                            active={sheet === "listen" || playing}
                            on_press={() => setSheet("listen")}
                          />
                        ) : null}
                        <ToolButton
                          icon={savedPassage ? "bookmark" : "bookmark-outline"}
                          label="Bookmark"
                          active={saveOpen}
                          on_press={open_save_passage}
                        />
                        {listening ? (
                          // Reading focus only adjusts the spoken-text highlight, so it belongs to Listen mode.
                          <ToolButton
                            icon="ellipsis-horizontal"
                            label="More"
                            active={sheet === "focus"}
                            on_press={() => setSheet("focus")}
                          />
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                </Animated.View>
                {askOpen ? (
                  <Animated.View
                    accessibilityLabel="Ask Votic conversation"
                    testID="ask-votic-panel"
                    pointerEvents={askClosing ? "none" : "auto"}
                    style={[
                      s.askPanel,
                      {
                        height: askPanelHeight,
                        borderColor: theme.border,
                        backgroundColor: theme.background,
                        transform: [{ translateY: askPanelSlide }],
                      },
                    ]}
                  >
                    <View style={s.askHeader}>
                      <View style={s.askBrand}>
                        <VoticLogo compact markOnly />
                        <Text style={[s.askTitle, { color: theme.text }]}>Ask Votic</Text>
                      </View>
                      <View style={s.askHeaderActions}>
                        <AskConversationMenu actions={conversationActions} />
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Close Ask Votic"
                          onPress={close_ask_votic}
                          style={({ pressed }) => [sheetStyles.iconButton, { opacity: pressed ? 0.55 : 1 }]}
                        >
                          <Ionicons name="close" size={24} color={theme.text} />
                        </Pressable>
                      </View>
                    </View>
                    {hasAskConversation ? (
                      <View style={s.askConversation}>
                        <ScrollView
                          ref={attachConversation}
                          testID="ask-conversation"
                          contentContainerStyle={s.askConversationContent}
                          keyboardShouldPersistTaps="handled"
                          scrollEventThrottle={16}
                          onLayout={conversation.measure}
                          onScroll={({ nativeEvent }) =>
                            conversation.track_offset(
                              nativeEvent.contentOffset.y,
                              nativeEvent.layoutMeasurement.height,
                            )
                          }
                          onScrollBeginDrag={conversation.take_over}
                        >
                          <ConversationTurns
                            turns={ask_conversation_turns()}
                            scroll={conversation}
                            style={s.askTurn}
                          />
                          <UsageLimitNoticeCard {...usageLimitNotice} />
                        </ScrollView>
                        <NewAnswerButton scroll={conversation} />
                      </View>
                    ) : null}
                    {askVoiceError && askVoiceError !== NO_SPEECH_MESSAGE ? (
                      <Text
                        accessibilityRole="alert"
                        accessibilityLiveRegion="polite"
                        onLayout={(event) => setAskVoiceErrorHeight(event.nativeEvent.layout.height)}
                        style={[
                          askText.support,
                          s.askError,
                          { color: theme.text, backgroundColor: theme.surfaceMuted },
                        ]}
                      >
                        {voice_error_text(askVoiceError, askVoicePhase)}
                      </Text>
                    ) : null}
                    <View
                      ref={askComposerTarget}
                      collapsable={false}
                      testID="voice-composer"
                      onLayout={(event) => setAskComposerHeight(event.nativeEvent.layout.height)}
                      style={[
                        s.askComposer,
                        // Recording stays in the one-line bar; only a failed transcription needs more room.
                        askVoicePhase === "error" && s.askRecordingComposer,
                        // Once the question wraps, the pill rounds into a box with the buttons along the bottom.
                        askComposerHeight > ASK_INPUT_MIN_HEIGHT + 12 && s.askComposerTall,
                        { borderColor: theme.accent, backgroundColor: theme.surface },
                      ]}
                    >
                      {showAskRecording ? (
                        <View style={s.askRecordingInput}>
                          <VoiceRecordingArea
                            phase={askVoicePhase}
                            level={askVoiceLevel.value}
                            sampleTime={askVoiceLevel.at}
                            counting={askVoiceCounting}
                            note={voicePausedNote ? "Paused while you speak" : undefined}
                            on_cancel={() =>
                              askVoiceCounting
                                ? askDictation.current?.stop_countdown()
                                : askDictation.current?.cancel()
                            }
                          />
                        </View>
                      ) : askVoiceReveal && askVoicePhase === "reviewing" ? (
                        <View style={{ flex: 1 }}>
                          {/* Before a conversation starts, the box stays one line while your words appear and
                              grows to fit them once they're all there. */}
                          <RevealingText
                            frame={askVoiceReveal}
                            singleLine={!hasAskConversation}
                            style={[s.askInput, { color: theme.text }]}
                          />
                        </View>
                      ) : (
                        <TextInput
                          ref={askInputRef}
                          accessibilityLabel="Ask Votic a question"
                          value={askQuestion}
                          editable={!askVoiceBusy}
                          onChangeText={setAskQuestion}
                          // Short enough to fit on one line beside the buttons before a conversation starts.
                          placeholder={
                            askVoiceError === NO_SPEECH_MESSAGE
                              ? NO_SPEECH_MESSAGE
                              : hasAskConversation
                                ? "Ask Votic about this document…"
                                : "Ask a question…"
                          }
                          placeholderTextColor={theme.mutedText}
                          multiline
                          // Before a conversation starts, Return still sends, as it did when the box was one line.
                          submitBehavior={hasAskConversation ? undefined : "submit"}
                          returnKeyType={hasAskConversation ? undefined : "send"}
                          maxLength={1000}
                          style={[
                            s.askInput,
                            askVoicePhase === "error" && s.askRecordingText,
                            { color: theme.text },
                          ]}
                          onSubmitEditing={() => void send_ask_votic()}
                        />
                      )}
                      <KeyboardDictationButton
                        key={activeId}
                        active={!askClosing}
                        value={askQuestion}
                        controls={askDictation}
                        hands_free={accessibility.handsFreeSend}
                        on_countdown_change={setAskVoiceCounting}
                        on_phase_change={(phase) => {
                          if (phase === "starting") {
                            // Reading pauses while the person speaks and resumes from the same spot afterwards.
                            pausedForVoice.current ||= playing;
                            setVoicePausedNote(pausedForVoice.current);
                            void answerListening.stop();
                            void stop();
                          }
                          if ((phase === "idle" || phase === "error") && pausedForVoice.current) {
                            pausedForVoice.current = false;
                            setVoicePausedNote(false);
                            speak();
                          }
                          setAskVoicePhase(phase);
                        }}
                        on_level_change={(value) => setAskVoiceLevel({ value, at: Date.now() })}
                        on_error_change={setAskVoiceError}
                        on_reveal_change={setAskVoiceReveal}
                        onChangeText={setAskQuestion}
                        onFocus={() => askInputRef.current?.focus()}
                        disabled={askSending || summarizing}
                        sending={askSending}
                        on_send={(spoken) => void send_ask_votic(spoken)}
                      />
                    </View>
                  </Animated.View>
                ) : null}
              </View>
            </KeyboardAvoidingView>

            <ReaderSettingsSheet
              sheet={sheet}
              on_close={() => setSheet(null)}
              rate={rate}
              on_rate_change={change_rate}
              voices={voices}
              voiceNames={voiceNames}
              voicesLoaded={voicesLoaded}
              previewVoiceIdentifier={previewVoiceIdentifier}
              on_preview_voice={(voice, name) => {
                if (previewVoiceIdentifier === voice.identifier) void stop();
                else void preview_voice(voice, name);
              }}
              on_select_voice={(voice) => {
                void stop();
                accessibility.set_voice_identifier(voice.identifier);
              }}
            />
            <CompletionModal
              visible={completionOpen}
              on_close={close_completion}
              title={document_heading(activeDocument, "")}
              timeSpentSeconds={document_time_spent(activeDocument)}
              passageCount={passages.length}
              canSummarize={passages.length >= MIN_PASSAGES_TO_SUMMARIZE}
              summary={finishSummary}
              on_summarize={() => void summarize_finished_document()}
              summaryListen={{
                playing: summaryListening.playingKey === "finish-summary",
                failed: summaryListening.errorKey === "finish-summary",
                on_press: () =>
                  finishSummary.status === "ready" &&
                  void summaryListening.toggle("finish-summary", finishSummary.text, stop),
              }}
              on_save_summary={save_finish_summary}
              on_ask_follow_up={ask_follow_up}
              nextUpTitle={nextUp ? document_heading(nextUp, "Next document") : null}
              on_next_up={() => nextUp && open_next_up(nextUp.id)}
              on_add_document={() => {
                close_completion();
                router.replace("/documents");
              }}
            />
            <SavePassageSheet
              visible={saveOpen}
              passageText={passages[index] || ""}
              savedPassage={savedPassage}
              on_close={() => setSaveOpen(false)}
              on_save={confirm_save_passage}
              on_remove={confirm_remove_passage}
            />
            <PronunciationSheet
              visible={pronunciationEditor.word !== null}
              word={pronunciationEditor.word ?? ""}
              uid={uid ?? ""}
              entries={pronunciations}
              playbackRate={rate}
              on_close={pronunciationEditor.close}
              on_saved={pronunciationEditor.set_entries}
            />
            {quickNote.editor}
          </SafeAreaView>
        </Animated.View>
      </Animated.View>
      <ReaderTitleBridge
        rootNode={readerRoot}
        titleNode={titleNode}
        title={document_heading(activeDocument, "Document reader")}
      />
      <MotionFeedbackNotice bottom={dockHeight + 20} />
      <WalkthroughOverlay host="reader" />
    </View>
  );
}

function ConversationSummaryCard({
  summary,
  listen,
  on_save,
}: {
  summary: ConversationSummary;
  listen: ComponentProps<typeof AskAnswerFooter>["listen"];
  on_save: () => void;
}) {
  const { theme } = useVoticTheme();
  const text = ask_text(useAccessibilityPreferences().textSize);
  return (
    <View
      accessibilityLabel="Conversation notes preview"
      style={[s.summaryCard, { borderColor: theme.border, backgroundColor: theme.surface }]}
    >
      <View style={s.summaryTitleRow}>
        <Ionicons accessible={false} name="sparkles" size={17} color={theme.accent} />
        <Text style={[s.summaryTitle, { color: theme.text }]}>Conversation summary</Text>
      </View>
      <AIResponse key={summary.text} text={summary.text} style={[text.words, { color: theme.text }]} />
      <AskAnswerFooter
        reportText={summary.text}
        listen={listen}
        save={
          summary.source
            ? {
                saved: Boolean(summary.saved),
                on_press: on_save,
                label: "Save conversation summary to Notes",
                savedLabel: "Conversation summary saved to Notes",
              }
            : null
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  content: { flex: 1, paddingHorizontal: spacing.lg, width: "100%", maxWidth: 840, alignSelf: "center" },
  topBar: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headerActions: { flexDirection: "row" },
  documentHeader: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  documentIdentity: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  title: { ...typography.screenTitle, fontSize: 25 },
  compactTitle: { fontSize: 19, lineHeight: 26, flex: 1 },
  progressCopy: { flexDirection: "row", justifyContent: "space-between" },
  progressText: { fontSize: 12, fontWeight: "600" },
  textArea: { flex: 1 },
  readingContent: { paddingBottom: READING_BOTTOM_PADDING },
  passages: { paddingTop: spacing.sm },
  sentence: { marginBottom: spacing.sm, paddingHorizontal: 2, borderRadius: 4 },
  readingAsk: {
    minHeight: 44,
    borderRadius: 999,
    paddingHorizontal: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  readingAskText: { ...typography.control, fontSize: 12 },
  // Occupies the dock's footprint until there is conversation content, then grows into a bounded tray.
  askPanel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    gap: spacing.xs,
    elevation: 8,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -2 },
  },
  askConversation: { flex: 1 },
  askTurn: { gap: spacing.md },
  askConversationContent: { gap: spacing.md, paddingBottom: spacing.sm },
  askHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  askHeaderActions: { flexDirection: "row", alignItems: "center" },
  askBrand: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  askTitle: { fontSize: 16, fontWeight: "800" },
  askUserMessage: {
    alignSelf: "flex-end",
    maxWidth: "88%",
    backgroundColor: "#2B211E",
    borderRadius: 13,
    borderTopRightRadius: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  askUserText: { color: "#FFF" },
  // Answers sit directly on the panel, without a box, like the questions opposite them.
  askAnswer: { paddingVertical: spacing.xs, gap: spacing.sm },
  askAnswerSource: { fontSize: 11 },
  // With the response's own spacing.xs gap, keeps the chip spacing.sm above the answer as before.
  askAnswerSourceInResponse: { marginBottom: spacing.xs },
  askThinking: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  askError: {
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  summaryCard: { borderWidth: 1, borderRadius: 16, padding: spacing.md, gap: spacing.md },
  catchUpCard: { borderLeftWidth: 4, borderRadius: 12, padding: spacing.md, gap: spacing.xs },
  summaryTitleRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  summaryTitle: { fontSize: 14, fontWeight: "800" },
  askComposer: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: 999,
    marginBottom: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  askRecordingComposer: {
    borderRadius: radii.lg,
    flexWrap: "wrap",
    justifyContent: "flex-end",
    padding: spacing.sm,
  },
  askRecordingText: { flexBasis: "100%" },
  askRecordingInput: { flex: 1, minWidth: 0 },
  // Grows with each line of the question, up to six lines, then scrolls.
  askInput: {
    flex: 1,
    minWidth: 0,
    minHeight: ASK_INPUT_MIN_HEIGHT,
    maxHeight: ASK_INPUT_MAX_HEIGHT,
    paddingTop: ASK_INPUT_PADDING,
    paddingBottom: ASK_INPUT_PADDING,
    lineHeight: ASK_INPUT_LINE,
    fontSize: 14,
  },
  askComposerTall: { borderRadius: 24, alignItems: "flex-end", paddingVertical: 2 },
  dock: {
    borderWidth: 1,
    borderRadius: radii.sheet,
    overflow: "hidden",
    marginBottom: spacing.sm,
    paddingTop: spacing.xs,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  compactDockActions: {
    minHeight: 52,
    paddingHorizontal: spacing.xs,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  compactPlay: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginHorizontal: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  expandButton: {
    minHeight: 44,
    paddingHorizontal: spacing.xs,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  nowListeningHeader: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  compactListeningHeader: { minHeight: 40 },
  nowListeningCopy: { flex: 1 },
  nowListeningLabel: { fontSize: 13, fontWeight: "800" },
  nowListeningTitle: { fontSize: 12, marginTop: 1 },
  expandLabel: { fontSize: 11, fontWeight: "700" },
  controls: {
    height: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xl,
  },
  compactControls: { height: 50 },
  control: {
    width: controlSizes.minimumTouch,
    height: controlSizes.minimumTouch,
    justifyContent: "center",
    alignItems: "center",
  },
  play: { width: 48, height: 48, borderRadius: 24, justifyContent: "center", alignItems: "center" },
  playbackMeta: {
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 0,
  },
  timeText: { fontSize: 11, fontWeight: "600" },
  rateButton: { minHeight: 28, flexDirection: "row", alignItems: "center", gap: 4 },
  rateText: { fontSize: 11, fontWeight: "700" },
  toolRow: { borderTopWidth: 1, flexDirection: "row", padding: 2 },
});

function useAskVoicePresentation() {
  const [askVoiceReveal, setAskVoiceReveal] = useState<TextRevealFrame | null>(null);
  const [askVoicePhase, setAskVoicePhase] = useState<VoiceInputPhase>("idle");
  const [askVoiceLevel, setAskVoiceLevel] = useState({ value: 0, at: 0 });
  const [askVoiceError, setAskVoiceError] = useState("");
  const askVoiceBusy = !["idle", "error"].includes(askVoicePhase);
  const [askVoiceCounting, setAskVoiceCounting] = useState(false);
  return {
    askVoiceReveal,
    setAskVoiceReveal,
    askVoicePhase,
    setAskVoicePhase,
    askVoiceLevel,
    setAskVoiceLevel,
    askVoiceError,
    setAskVoiceError,
    askVoiceBusy,
    askVoiceCounting,
    setAskVoiceCounting,
  };
}
