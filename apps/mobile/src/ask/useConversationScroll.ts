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
  /** The id of the turn that was last moved to the top; null when nothing has been shown yet. */
  const placed = useRef<string | null>(null);
  const latest_top = useRef(0);
  /** The height the latest turn was placed in. A keyboard that closes changes it, and the phone moves the content. */
  const placed_height = useRef(0);
  /** While Votic itself scrolls, passing earlier answers doesn't count as reading them. */
  const moving = useRef(false);
  /** The person has scrolled since the latest turn was placed, so where the conversation sits is theirs to decide. */
  const by_hand = useRef(false);
  const [height, setHeight] = useState(0);
  /** How many answers there were when the person scrolled up; null while the latest turn is in view. */
  const [left_at, setLeftAt] = useState<number | null>(null);

  const attach = useCallback((node: ScrollView | null) => {
    // React Native detaches and attaches the same view as its style changes; only a view that is really new, such as
    // a panel opened again, starts at its top and needs the latest turn found for it.
    if (!node || node === scroller.current) return;
    scroller.current = node;
    placed.current = null;
  }, []);
  function show_latest(animated = !reduceMotion) {
    moving.current = true;
    by_hand.current = false;
    placed_height.current = height;
    setLeftAt(null);
    scroller.current?.scrollTo({ y: latest_top.current, animated });
  }
  function place_turn(id: string, y: number) {
    const moved = y !== latest_top.current;
    latest_top.current = y;
    if (placed.current === id) {
      // The same turn, in a new height or after something above it went away: back to the top, unless the person scrolled.
      if ((moved || placed_height.current !== height) && !by_hand.current) show_latest(false);
      return;
    }
    const opening = placed.current === null;
    placed.current = id;
    show_latest(!opening && !reduceMotion);
  }
  function track_offset(y: number, viewport: number) {
    const distance = y - latest_top.current;
    if (Math.abs(distance) <= AWAY) moving.current = false;
    // A screen reader scrolls without a drag. The phone does too when the keyboard closes, but then the height changed.
    else if (!moving.current && Math.abs(viewport - placed_height.current) < 1) by_hand.current = true;
    if (distance >= -AWAY) {
      if (left_at !== null) setLeftAt(null);
    } else if (by_hand.current && left_at === null) setLeftAt(answers);
  }
  const scroll = {
    height,
    measure: (event: LayoutChangeEvent) => setHeight(event.nativeEvent.layout.height),
    place_turn,
    track_offset,
    take_over: () => {
      moving.current = false;
      by_hand.current = true;
    },
    show_latest: () => show_latest(),
    new_answer: left_at !== null && answers > left_at,
  };
  return [attach, scroll] as const;
}
export type ConversationScroll = ReturnType<typeof useConversationScroll>[1];
