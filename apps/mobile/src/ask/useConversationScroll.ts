import { useCallback, useRef, useState } from "react";
import type { LayoutChangeEvent, ScrollView } from "react-native";
import { useAccessibilityPreferences } from "../accessibility/AccessibilityProvider";

/** How far above the latest question someone must scroll before Votic counts them as reading something earlier. */
const AWAY = 24;

/**
 * Keeps a conversation still while answers arrive. A new question moves to the top once, its answer fills the space
 * below, and nothing scrolls after that. Someone reading an earlier answer stays there, and `new_answer` turns true
 * when another one is ready. Give the first value to the scroll view as its `ref`. `answers` is how many answers the conversation holds.
 */
export function useConversationScroll(answers: number) {
  const { reduceMotion } = useAccessibilityPreferences();
  const scroller = useRef<ScrollView | null>(null);
  /** The turn that was last moved to the top, counted from 1; 0 when nothing has been shown yet. */
  const placed = useRef(0);
  const latest_top = useRef(0);
  /** While Votic itself scrolls, passing earlier answers doesn't count as reading them. */
  const moving = useRef(false);
  const [height, setHeight] = useState(0);
  /** How many answers there were when the person scrolled up; null while the latest turn is in view. */
  const [left_at, setLeftAt] = useState<number | null>(null);

  const attach = useCallback((node: ScrollView | null) => {
    // React Native detaches and attaches the same view as its style changes; only a view that is really new, such as
    // a panel opened again, starts at its top and needs the latest turn found for it.
    if (!node || node === scroller.current) return;
    scroller.current = node;
    placed.current = 0;
  }, []);
  function show_latest(animated = !reduceMotion) {
    moving.current = true;
    setLeftAt(null);
    scroller.current?.scrollTo({ y: latest_top.current, animated });
  }
  function place_turn(index: number, y: number) {
    latest_top.current = index === 0 ? 0 : y;
    if (placed.current === index + 1) return;
    const opening = placed.current === 0;
    placed.current = index + 1;
    show_latest(!opening && !reduceMotion);
  }
  function track_offset(y: number) {
    const away = y < latest_top.current - AWAY;
    if (!away) {
      moving.current = false;
      if (left_at !== null) setLeftAt(null);
    } else if (!moving.current && left_at === null) setLeftAt(answers);
  }
  const scroll = {
    height,
    measure: (event: LayoutChangeEvent) => setHeight(event.nativeEvent.layout.height),
    place_turn,
    track_offset,
    take_over: () => {
      moving.current = false;
    },
    show_latest: () => show_latest(),
    new_answer: left_at !== null && answers > left_at,
  };
  return [attach, scroll] as const;
}
export type ConversationScroll = ReturnType<typeof useConversationScroll>[1];
