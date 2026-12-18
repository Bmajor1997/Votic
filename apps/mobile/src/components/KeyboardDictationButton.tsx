import { require_ai_consent } from "../api/aiConsent";
import { Ionicons } from "@expo/vector-icons";
import {
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioStream,
  type AudioStreamBuffer,
} from "expo-audio";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Easing,
  Keyboard,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useAccessibilityPreferences } from "../accessibility/AccessibilityProvider";
import { check_voice_question_availability, transcribe_voice_question } from "../api/voticApi";
import { useVoticTheme } from "../theme/ThemeProvider";
import { reveal_completed_text, type TextRevealFrame } from "./textReveal";
import { pcm16_to_wav } from "../voice/pcmWav";
import { SendArrow } from "./SendArrow";

export type VoiceInputPhase = "idle" | "starting" | "recording" | "transcribing" | "reviewing" | "error";
const MAX_RECORDING_MS = 60_000;
/** Shown inside the question box when a recording had no words in it. */
export const NO_SPEECH_MESSAGE = "Didn't catch that, try again";
/** With hands-free sending on, this much quiet after speaking sends the question. */
export const SILENCE_SEND_MS = 1500;
/** Measured levels (0–1) above this count as speech; below the lower one, as quiet. */
const SPEECH_LEVEL = 0.22;
const QUIET_LEVEL = 0.1;
const SWAP_MS = 160;

/** What the composer around the button can ask of it: the X in the voice bar uses these. */
export type DictationControls = {
  /** Throws the recording away; nothing is sent. */
  cancel: () => void;
  /** Stops a hands-free countdown and keeps listening. */
  stop_countdown: () => void;
};

/** A light tap at the start and end of listening; silently skipped where haptics aren't available. */
function tap() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** Before Android's own microphone prompt: why Votic asks. Resolves true to go ahead. */
function explain_microphone() {
  return new Promise<boolean>((resolve) => {
    Alert.alert(
      "Ask with your voice",
      "Votic uses the microphone only while you ask a question. Your recording is turned into text and isn't kept.",
      [
        { text: "Not now", style: "cancel", onPress: () => resolve(false) },
        { text: "Continue", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** After the microphone was refused: how to turn it back on. */
function explain_microphone_denied() {
  Alert.alert(
    "Microphone is off for Votic",
    "To ask with your voice, allow microphone access for Votic in your device's settings. You can still type your question.",
    [
      { text: "Not now", style: "cancel" },
      { text: "Open settings", onPress: () => void Linking.openSettings().catch(() => {}) },
    ],
  );
}

export function KeyboardDictationButton({
  value,
  onChangeText,
  onFocus,
  on_phase_change,
  on_level_change,
  on_reveal_change,
  on_error_change,
  active = true,
  disabled = false,
  on_send,
  sending = false,
  hands_free = false,
  on_countdown_change,
  controls,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onFocus: () => void;
  on_phase_change?: (phase: VoiceInputPhase) => void;
  on_level_change?: (level: number) => void;
  on_reveal_change?: (frame: TextRevealFrame | null) => void;
  on_error_change?: (message: string) => void;
  active?: boolean;
  disabled?: boolean;
  /**
   * Sends the question. With it, this one button is the composer's only action: the mic while the box is empty,
   * the send arrow once there's text. After a recording, the check sends the transcript through it too.
   */
  on_send?: (text?: string) => void;
  /** A question is on its way; the send arrow shows it. */
  sending?: boolean;
  /** Send by itself after a short quiet once the person has spoken. */
  hands_free?: boolean;
  /** Whether a hands-free countdown is running, so the composer's X can offer to stop it. */
  on_countdown_change?: (running: boolean) => void;
  /** Filled in with this button's controls, for the X in the voice bar. */
  controls?: RefObject<DictationControls | null>;
}) {
  const { theme } = useVoticTheme();
  const { reduceMotion } = useAccessibilityPreferences();
  const [phase, setPhase] = useState<VoiceInputPhase>("idle");
  const phaseRef = useRef<VoiceInputPhase>("idle");
  const mounted = useRef(true);
  const chunks = useRef<ArrayBuffer[]>([]);
  const format = useRef({ sampleRate: 16_000, channels: 1 });
  const baseText = useRef("");
  const lastLevelAt = useRef(-1);
  const focusFrame = useRef<number | null>(null);
  const pendingTranscript = useRef<string | null>(null);
  const revealCancel = useRef<(() => void) | null>(null);
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestController = useRef<AbortController | null>(null);
  const savedAudio = useRef<ArrayBuffer | null>(null);
  const session = useRef(0);
  const captureOpen = useRef(false);
  const capturedBytes = useRef(0);
  const captureError = useRef("");
  const startingOperation = useRef(false);
  const leftWhileStarting = useRef(false);
  const audioRelease = useRef<Promise<void>>(Promise.resolve());
  const heardSpeech = useRef(false);
  const countdownRunning = useRef(false);
  const countdownStopped = useRef(false);
  const [countdown] = useState(() => new Animated.Value(0));
  const [counting, setCounting] = useState(false);
  const handsFree = useRef(hands_free);
  /** The question text when a voice message was last shown, so typing afterwards can clear it. */
  const errorShownFor = useRef<string | null>(null);
  const streamResult = useAudioStream({
    sampleRate: 16_000,
    channels: 1,
    encoding: "int16",
    onBuffer: (buffer: AudioStreamBuffer) => {
      if (!mounted.current || !captureOpen.current) return;
      if (buffer.data.byteLength === 0) return;
      if (
        ![1, 2].includes(buffer.channels) ||
        buffer.sampleRate < 8000 ||
        buffer.sampleRate > 48000 ||
        buffer.data.byteLength % (buffer.channels * 2) ||
        (chunks.current.length &&
          (format.current.sampleRate !== buffer.sampleRate || format.current.channels !== buffer.channels))
      ) {
        captureError.current = "The microphone returned an unsupported audio format. Please record again.";
        return;
      }
      format.current = { sampleRate: buffer.sampleRate, channels: buffer.channels };
      // Bound by actual PCM duration as well as the timer, including late final buffers.
      const remaining = buffer.sampleRate * buffer.channels * 2 * 60 - capturedBytes.current;
      if (remaining <= 0) return;
      const chunk = buffer.data.slice(0, remaining);
      chunks.current.push(chunk);
      capturedBytes.current += chunk.byteLength;
      // Update the waveform at most ten times a second, using the captured PCM.
      if (buffer.timestamp - lastLevelAt.current < 0.1) return;
      lastLevelAt.current = buffer.timestamp;
      const samples = new DataView(buffer.data);
      let sum = 0;
      let count = 0;
      for (let offset = 0; offset + 1 < samples.byteLength; offset += 32) {
        const amplitude = samples.getInt16(offset, true) / 32768;
        sum += amplitude * amplitude;
        count += 1;
      }
      const level = Math.min(1, Math.sqrt(sum / Math.max(1, count)) * 7);
      on_level_change?.(level);
      track_quiet(level);
    },
  });
  const stream = useRef(streamResult.stream);
  const cancelAction = useRef(cancel_recording);
  const finishAction = useRef(stop_and_transcribe);
  useEffect(() => {
    stream.current = streamResult.stream;
    cancelAction.current = cancel_recording;
    finishAction.current = stop_and_transcribe;
    handsFree.current = hands_free;
  });
  useEffect(() => {
    if (!controls) return;
    controls.current = {
      cancel: () => cancelAction.current(),
      stop_countdown: () => {
        countdownStopped.current = true;
        reset_countdown();
      },
    };
    return () => {
      controls.current = null;
    };
    // The controls only read refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls]);

  /**
   * Hands-free sending: once the person has spoken, a short quiet fills the ring around the check, and a full ring
   * sends. Speaking again empties the ring; the X stops the countdown for the rest of this recording.
   */
  function track_quiet(level: number) {
    if (!handsFree.current || phaseRef.current !== "recording" || countdownStopped.current) return;
    if (level >= SPEECH_LEVEL) {
      heardSpeech.current = true;
      if (countdownRunning.current) reset_countdown();
      return;
    }
    if (!heardSpeech.current || level > QUIET_LEVEL || countdownRunning.current) return;
    countdownRunning.current = true;
    set_counting(true);
    countdown.setValue(0);
    Animated.timing(countdown, {
      toValue: 1,
      duration: SILENCE_SEND_MS,
      easing: Easing.linear,
      useNativeDriver: false,
      isInteraction: false,
    }).start(({ finished }) => {
      if (!finished || !countdownRunning.current) return;
      countdownRunning.current = false;
      set_counting(false);
      if (phaseRef.current === "recording") void finishAction.current();
    });
  }

  function reset_countdown() {
    countdownRunning.current = false;
    countdown.stopAnimation();
    countdown.setValue(0);
    set_counting(false);
  }

  function set_counting(next: boolean) {
    if (mounted.current) setCounting(next);
    on_countdown_change?.(next);
  }

  /**
   * Shows a voice problem once, where it happened. Screens that show it beside the question box get it there;
   * only a screen without that space gets an alert, so the same message never appears twice.
   */
  function report_error(message: string) {
    errorShownFor.current = value;
    if (on_error_change) on_error_change(message);
    else Alert.alert("Voice question", message);
  }

  function clear_error() {
    errorShownFor.current = null;
    on_error_change?.("");
  }

  // Typing a question means the person has moved on from the microphone, so an earlier voice message (such as
  // "Sign in to use voice questions") no longer describes what they are doing. A failed recording that can still be
  // retried keeps its message until it is retried or discarded.
  useEffect(() => {
    if (errorShownFor.current === null || value === errorShownFor.current) return;
    if (phaseRef.current !== "idle") return;
    clear_error();
    // clear_error only reads refs and the latest callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function change_phase(next: VoiceInputPhase) {
    phaseRef.current = next;
    if (!mounted.current) return;
    setPhase(next);
    on_phase_change?.(next);
  }

  function clear_timer() {
    if (stopTimer.current) clearTimeout(stopTimer.current);
    stopTimer.current = null;
  }

  function release_microphone() {
    try {
      if (stream.current.isStreaming) stream.current.stop();
    } catch {
      /* Native hook may already be released. */
    }
    captureOpen.current = false;
    audioRelease.current = setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    return audioRelease.current;
  }

  function cancel_recording() {
    if (phaseRef.current === "idle" && !startingOperation.current) return;
    if (phaseRef.current === "recording") tap();
    reset_countdown();
    session.current += 1;
    clear_timer();
    requestController.current?.abort();
    if (phaseRef.current === "reviewing" && mounted.current) onChangeText(baseText.current);
    revealCancel.current?.();
    if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    focusFrame.current = null;
    chunks.current = [];
    savedAudio.current = null;
    pendingTranscript.current = null;
    void release_microphone();
    if (mounted.current) {
      on_reveal_change?.(null);
      clear_error();
      on_level_change?.(0);
      change_phase("idle");
    }
  }

  useFocusEffect(useCallback(() => () => cancelAction.current(), []));
  useEffect(() => {
    if (!active) cancelAction.current();
  }, [active]);
  useEffect(() => {
    if (disabled && phaseRef.current === "error") cancelAction.current();
  }, [disabled]);

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        leftWhileStarting.current = false;
        return;
      }
      // iOS "inactive" covers Control Center, notifications, and system prompts; the app is still in front.
      if (state !== "background") return;
      // Android pauses the app while the microphone permission dialog is open. Decide after it closes.
      if (startingOperation.current) {
        leftWhileStarting.current = true;
        return;
      }
      cancelAction.current();
    });
    return () => {
      mounted.current = false;
      cancelAction.current();
      subscription.remove();
    };
    // The stream ref avoids stopping a recording when the hook reports status changes.
  }, []);

  useEffect(() => {
    if (!reduceMotion || phase !== "reviewing" || pendingTranscript.current === null) return;
    revealCancel.current?.();
    onChangeText(pendingTranscript.current);
    on_reveal_change?.(null);
  }, [reduceMotion, phase, onChangeText, on_reveal_change]);

  async function reveal_transcript(transcript: string) {
    if (!mounted.current) return;
    const prefix = baseText.current;
    const separator = prefix && !/\s$/.test(prefix) ? " " : "";
    const text = prefix + separator + transcript;
    if (text.length > 1000)
      throw new Error(
        "Your typed text and recording exceed the 1,000-character question limit. Shorten the text before retrying, or discard and record a shorter question.",
      );
    if (reduceMotion) {
      onChangeText(text);
      return text;
    }
    pendingTranscript.current = text;
    change_phase("reviewing");
    await new Promise<void>((resolve) => {
      const cancel = reveal_completed_text(text, {
        startAt: Math.min(text.length, prefix.length + separator.length),
        on_frame: (frame) => {
          if (!mounted.current) return;
          on_reveal_change?.(frame);
          onChangeText(frame.visible);
        },
        on_complete: resolve,
      });
      revealCancel.current = () => {
        cancel();
        resolve();
      };
    });
    revealCancel.current = null;
    pendingTranscript.current = null;
    if (mounted.current) on_reveal_change?.(null);
    return text;
  }

  function transcription_failed(error: unknown, current: () => boolean) {
    if (current()) {
      const message = error instanceof Error ? error.message : "Votic could not transcribe that recording.";
      change_phase(savedAudio.current ? "error" : "idle");
      report_error(message);
    }
  }
  function refocus_after_voice(current: () => boolean) {
    // Restore the question field before focusing it (a sent question needs no focus).
    if (current() && (!on_send || phaseRef.current !== "idle" || errorShownFor.current !== null))
      focusFrame.current = requestAnimationFrame(() => {
        focusFrame.current = null;
        if (current()) onFocus();
      });
  }

  async function stop_and_transcribe() {
    if (!["recording", "error"].includes(phaseRef.current)) return;
    const retry = phaseRef.current === "error";
    if (retry) baseText.current = value;
    if (retry && !savedAudio.current) return;
    const currentSession = session.current;
    const current = () => mounted.current && currentSession === session.current;
    clear_timer();
    reset_countdown();
    if (!retry) tap();
    change_phase("transcribing");
    clear_error();
    try {
      if (!retry) {
        stream.current.stop();
        // Native stop is synchronous, but its queued final buffers may arrive on the next microtask.
        await Promise.resolve();
        captureOpen.current = false;
        await setAudioModeAsync({ allowsRecording: false });
        if (!current()) return;
        if (captureError.current) throw new Error(captureError.current);
        if (!chunks.current.length) throw new Error(NO_SPEECH_MESSAGE);
        savedAudio.current = pcm16_to_wav(chunks.current, format.current.sampleRate, format.current.channels);
        chunks.current = [];
      }
      requestController.current = new AbortController();
      const transcript = await transcribe_voice_question(
        savedAudio.current!,
        requestController.current.signal,
      );
      if (!current()) return;
      if (!transcript.trim()) {
        // Sending the same silence again can't help, so this one isn't kept for a retry.
        savedAudio.current = null;
        throw new Error(NO_SPEECH_MESSAGE);
      }
      const text = await reveal_transcript(transcript);
      if (!current()) return;
      savedAudio.current = null;
      change_phase("idle");
      // The check means "send": the words appear in the box for a moment, then go.
      if (on_send && text !== undefined) {
        on_send(text);
        return;
      }
    } catch (error) {
      transcription_failed(error, current);
    } finally {
      if (!current()) return;
      chunks.current = [];
      await release_microphone();
      refocus_after_voice(current);
    }
  }

  async function microphone_permission(current: () => boolean) {
    const existing = await getRecordingPermissionsAsync().catch(() => null);
    if (!current()) return false;
    if (!existing?.granted) {
      if (existing && !existing.canAskAgain) {
        explain_microphone_denied();
        change_phase("idle");
        return false;
      }
      // Android asks with a bare system prompt, so Votic says why first.
      if (Platform.OS === "android" && !(await explain_microphone())) {
        if (current()) change_phase("idle");
        return false;
      }
      if (!current()) return false;
      const permission = await requestRecordingPermissionsAsync();
      if (!current()) return false;
      if (!permission.granted) {
        explain_microphone_denied();
        change_phase("idle");
        return false;
      }
    }
    return true;
  }
  function reset_capture_state() {
    chunks.current = [];
    savedAudio.current = null;
    capturedBytes.current = 0;
    captureError.current = "";
    baseText.current = value;
    lastLevelAt.current = -1;
    heardSpeech.current = false;
    countdownStopped.current = false;
    reset_countdown();
    on_level_change?.(0);
    Keyboard.dismiss();
  }

  async function start_recording() {
    if (disabled || !active || startingOperation.current || phaseRef.current !== "idle") return;
    startingOperation.current = true;
    leftWhileStarting.current = false;
    const currentSession = ++session.current;
    const current = () => mounted.current && currentSession === session.current;
    change_phase("starting");
    clear_error();
    try {
      await audioRelease.current;
      if (!current()) return;
      // Checked first, so someone who can't use voice questions (a guest who needs to sign in, or someone
      // at today's limit) hears why before being asked for the microphone.
      requestController.current = new AbortController();
      await check_voice_question_availability(requestController.current.signal);
      if (!current()) return;
      await require_ai_consent(requestController.current.signal);
      if (!(await microphone_permission(current)) || !current()) return;
      // The app went to the background while starting and has not come back: never open the mic there.
      if (leftWhileStarting.current) {
        cancelAction.current();
        return;
      }
      reset_capture_state();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      if (!current()) {
        await setAudioModeAsync({ allowsRecording: false });
        return;
      }
      captureOpen.current = true;
      await stream.current.start();
      if (!current()) {
        stream.current.stop();
        await setAudioModeAsync({ allowsRecording: false });
        return;
      }
      change_phase("recording");
      tap();
      stopTimer.current = setTimeout(() => void stop_and_transcribe(), MAX_RECORDING_MS);
    } catch (error) {
      await release_microphone();
      if (!current()) return;
      change_phase("idle");
      if (current()) {
        const message =
          error instanceof Error ? error.message : "Votic could not start the microphone. Please try again.";
        report_error(message);
      }
    } finally {
      startingOperation.current = false;
    }
  }

  const recording = phase === "recording";
  const failed = phase === "error";
  const busy = !["idle", "error", "recording"].includes(phase);
  const hasText = value.trim().length > 0;
  // One slot: the mic while the box is empty, the send arrow once there's something to send.
  const showSend = Boolean(on_send) && phase === "idle" && (hasText || sending);
  const [swap] = useState(() => new Animated.Value(showSend ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) {
      swap.setValue(showSend ? 1 : 0);
      return;
    }
    const motion = Animated.timing(swap, {
      toValue: showSend ? 1 : 0,
      duration: SWAP_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    motion.start();
    return () => motion.stop();
  }, [showSend, reduceMotion, swap]);

  if (failed)
    // A failed transcription keeps its audio: retry it, or throw it away.
    return (
      <View style={s.controls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry voice transcription"
          accessibilityHint="Sends the same recording for transcription again. Your typed text is kept."
          disabled={disabled}
          onPress={() => void stop_and_transcribe()}
          style={({ pressed }) => [s.button, { opacity: disabled ? 0.4 : pressed ? 0.72 : 1 }]}
        >
          <Ionicons name="refresh" size={22} color={theme.accentText} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Discard voice recording"
          onPress={cancel_recording}
          style={({ pressed }) => [s.button, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Ionicons name="trash-outline" size={20} color={theme.mutedText} />
        </Pressable>
      </View>
    );

  function recording_controls() {
    return (
      <View style={s.controls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            recording
              ? "Send voice question"
              : phase === "starting"
                ? "Starting microphone"
                : phase === "reviewing"
                  ? "Showing your words"
                  : "Transcribing voice question"
          }
          accessibilityHint={
            recording
              ? counting
                ? "Sends automatically when the ring fills. Use Stop automatic sending to keep talking."
                : "Stops listening and sends your question."
              : undefined
          }
          accessibilityState={{ disabled: !recording, busy }}
          disabled={!recording}
          onPress={() => void stop_and_transcribe()}
          style={({ pressed }) => [s.button, { opacity: pressed ? 0.72 : 1 }]}
        >
          <View style={[s.check, { backgroundColor: theme.accent }]}>
            {busy ? (
              <ActivityIndicator color={theme.onAccent} />
            ) : (
              <Ionicons name="checkmark" size={22} color={theme.onAccent} />
            )}
          </View>
          {recording && counting ? (
            <ProgressRing progress={countdown} size={48} width={3} color={theme.accentText} />
          ) : null}
        </Pressable>
      </View>
    );
  }
  if (recording || busy) return recording_controls();

  const micDisabled = disabled || showSend;
  return (
    <View style={s.controls}>
      <View style={s.slot}>
        <Animated.View
          pointerEvents={showSend ? "none" : "auto"}
          importantForAccessibility={showSend ? "no-hide-descendants" : "auto"}
          accessibilityElementsHidden={showSend}
          style={[s.layer, { opacity: swap.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={phase === "starting" ? "Starting microphone" : "Ask by voice"}
            accessibilityHint="Listens for your question, then sends it."
            accessibilityState={{ disabled: micDisabled }}
            disabled={micDisabled}
            onPress={() => void start_recording()}
            style={({ pressed }) => [
              s.mic,
              { backgroundColor: theme.brandTint, opacity: disabled ? 0.4 : pressed ? 0.72 : 1 },
            ]}
          >
            <Ionicons name="mic" size={22} color={theme.accentText} />
          </Pressable>
        </Animated.View>
        {on_send ? (
          <Animated.View
            pointerEvents={showSend ? "auto" : "none"}
            importantForAccessibility={showSend ? "auto" : "no-hide-descendants"}
            accessibilityElementsHidden={!showSend}
            style={[
              s.layer,
              {
                opacity: swap,
                transform: [{ scale: swap.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send question"
              accessibilityState={{ busy: sending, disabled: !showSend || sending }}
              disabled={!showSend || sending}
              onPress={() => on_send()}
              style={({ pressed }) => [s.button, { opacity: pressed ? 0.72 : 1 }]}
            >
              <View style={[s.check, { backgroundColor: theme.accent }]}>
                <SendArrow busy={sending} color={theme.onAccent} />
              </View>
            </Pressable>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * A ring that fills clockwise from the top as `progress` goes from 0 to 1, drawn with two clipped half circles
 * (no SVG needed).
 */
export function ProgressRing({
  progress,
  size,
  width,
  color,
}: {
  progress: Animated.Value;
  size: number;
  width: number;
  color: string;
}) {
  const half = size / 2;
  const right = progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["0deg", "180deg", "180deg"] });
  const left = progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["0deg", "0deg", "180deg"] });
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      testID="voice-send-countdown"
      style={[StyleSheet.absoluteFill, { width: size, height: size }]}
    >
      <View style={{ position: "absolute", left: half, width: half, height: size, overflow: "hidden" }}>
        <Animated.View
          style={{
            position: "absolute",
            left: -half,
            width: size,
            height: size,
            transform: [{ rotate: right }],
          }}
        >
          <View
            style={{
              width: half,
              height: size,
              borderTopLeftRadius: half,
              borderBottomLeftRadius: half,
              borderWidth: width,
              borderRightWidth: 0,
              borderColor: color,
            }}
          />
        </Animated.View>
      </View>
      <View style={{ position: "absolute", left: 0, width: half, height: size, overflow: "hidden" }}>
        <Animated.View
          style={{ position: "absolute", left: 0, width: size, height: size, transform: [{ rotate: left }] }}
        >
          <View
            style={{
              marginLeft: half,
              width: half,
              height: size,
              borderTopRightRadius: half,
              borderBottomRightRadius: half,
              borderWidth: width,
              borderLeftWidth: 0,
              borderColor: color,
            }}
          />
        </Animated.View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  controls: { flexDirection: "row", flexShrink: 0, alignItems: "center" },
  button: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  // The mic: a 48dp circle with a light accent tint and a solid accent icon.
  mic: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  // Send and the check: a solid accent circle inside the same 48dp target.
  check: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  slot: { width: 48, height: 48 },
  layer: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
});
