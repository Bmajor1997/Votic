import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  useWindowDimensions,
} from "react-native";
import { useAccessibilityPreferences } from "../accessibility/AccessibilityProvider";
import { listen_scroll_offset } from "./listenLook";
import { word_matches } from "./readerText";
import { useReaderPreparation } from "./useReaderPreparation";

/**
 * Keeps the spoken sentence in the middle of the Listen page. Someone who scrolls it out of sight is left where they
 * are, with `away` to offer the way back, until they return or move the position themselves.
 */
export function useListenScroll({
  passages,
  index,
  wordIndex,
  listening,
  on_ready,
}: {
  passages: string[];
  index: number;
  wordIndex: number;
  listening: boolean;
  /** The document opened at the saved sentence. */
  on_ready: () => void;
}) {
  const { reduceMotion, sentenceFlow } = useAccessibilityPreferences();
  const window = useWindowDimensions();
  const { readerPrepared, listenScrollPending } = useReaderPreparation(listening);
  const scrollRef = useRef<ScrollView>(null);
  const sentences = useRef<Record<number, { y: number; height: number }>>({});
  const offset = useRef(0);
  const viewport = useRef(0);
  /** The finger, or the scroll it started, is moving the page now. */
  const moving = useRef(false);
  /** The page was last moved by the person, not by Votic. */
  const moved = useRef(false);
  const followed = useRef<number | null>(null);
  /** The position changed, so the sentence may still be laid out again: follow once more when it is. */
  const settling = useRef<"jump" | "flow" | null>(null);
  const jumped = useRef(false);
  const [away, setAway] = useState(false);
  const [page, setPage] = useState({ width: window.width - 32, height: window.height * 0.45 });

  function follow(force = false, animated = !reduceMotion) {
    if (!force && (moving.current || away)) return;
    const sentence = sentences.current[index];
    if (!sentence || !viewport.current) return;
    const words = Math.max(1, word_matches(passages[index] || "").length);
    const target = listen_scroll_offset(sentence, viewport.current, Math.min(1, wordIndex / words));
    // Inside a sentence taller than the page, it moves a few lines at a time instead of at every word.
    const step = sentence.height > viewport.current ? viewport.current * 0.25 : 2;
    if (!force && followed.current !== null && Math.abs(followed.current - target) < step) return;
    scroll_to_offset(target, animated);
  }
  function scroll_to_offset(y: number, animated: boolean) {
    followed.current = y;
    moved.current = false;
    scrollRef.current?.scrollTo({ y, animated });
  }
  const on_position_change = useEffectEvent(() => {
    if (jumped.current) {
      jumped.current = false;
      settling.current = "jump";
      follow(true);
    } else if (listening && sentenceFlow) {
      settling.current = "flow";
      follow();
    }
  });
  useEffect(() => {
    on_position_change();
  }, [index, wordIndex, reduceMotion, sentenceFlow]);

  function prepare() {
    if (!viewport.current) return;
    if (passages.length && sentences.current[index] === undefined) return;
    if (readerPrepared.current) {
      // Switching from Read to Listen mounts a new page, which opens at the saved sentence rather than the top.
      if (listenScrollPending.current) follow(true, false);
      listenScrollPending.current = false;
      return;
    }
    readerPrepared.current = true;
    follow(true, false);
    requestAnimationFrame(on_ready);
  }
  function measure_page(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    viewport.current = height;
    prepare();
    if (Math.round(width) === Math.round(page.width) && Math.round(height) === Math.round(page.height))
      return;
    setPage({ width, height });
    if (away) return;
    // The page turned, or its controls opened or closed: the sentence stays in the middle of what is left.
    settling.current = "jump";
    follow(true, false);
  }
  function measure_sentence(at: number, event: LayoutChangeEvent) {
    const { y, height } = event.nativeEvent.layout;
    sentences.current[at] = { y, height };
    if (at !== index) return;
    prepare();
    const settle = settling.current;
    settling.current = null;
    if (settle) follow(settle === "jump");
  }
  /** Notices when the person scrolled the spoken sentence out of sight, or back into it. */
  function check_away() {
    const sentence = sentences.current[index];
    if (!moved.current || !sentence) return;
    const above = sentence.y + sentence.height <= offset.current;
    setAway(above || sentence.y >= offset.current + viewport.current);
  }
  function begin_drag() {
    moving.current = true;
    moved.current = true;
  }
  function end_drag() {
    moving.current = false;
    check_away();
  }
  return {
    /** The Listen page's size, for the size of the spoken sentence. */
    page,
    away,
    scrollRef,
    readerPrepared,
    measure_page,
    measure_sentence,
    /** Call before moving the position yourself, so the page goes there even with Sentence flow off. */
    expect_jump: () => {
      jumped.current = true;
      setAway(false);
    },
    return_to_sentence: () => {
      setAway(false);
      follow(true);
    },
    show_sentence: (at: number) => {
      const sentence = sentences.current[at];
      if (sentence) scroll_to_offset(sentence.y, false);
    },
    scroll_events: {
      onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        offset.current = event.nativeEvent.contentOffset.y;
        check_away();
      },
      onScrollBeginDrag: begin_drag,
      onMomentumScrollBegin: () => {
        moving.current = moved.current;
      },
      onScrollEndDrag: end_drag,
      onMomentumScrollEnd: end_drag,
    },
  };
}
