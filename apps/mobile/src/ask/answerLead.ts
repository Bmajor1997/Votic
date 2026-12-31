import type { TextStyle } from "react-native";
import type { TextSize } from "../accessibility/AccessibilityProvider";
import { ask_text } from "./askText";

/** A first paragraph longer than this is not a sentence to take in at a glance, so it stays in normal text. */
const LEAD_LIMIT = 120;
const LEAD_SIZES: Record<TextSize, number> = { default: 30, large: 34, "extra-large": 38 };
/** Where large phone text stops making the first sentence larger, so it leaves room for the rest of the answer. */
const LARGEST = 48;
/** The widest a bold letter is on average, as a share of the text size. */
const LETTER = 0.6;

/**
 * How much of an answer is its short first sentence, to be shown large: the first paragraph, when it is short and the
 * detail follows it or it is the whole answer. 0 shows the answer in normal text. Nothing is ever left out.
 */
export function answer_lead_length(text: string) {
  const lead = text.split(/\n[^\S\n]*\n/, 1)[0];
  if (!lead.trim() || lead.includes("\n") || lead.trimStart().startsWith("•")) return 0;
  return Array.from(lead).length <= LEAD_LIMIT ? lead.length : 0;
}

/** The first sentence's type: larger than the answer at every text size, and small enough for its longest word. */
export function answer_lead_type(
  lead: string,
  textSize: TextSize,
  page: { width: number; fontScale: number },
): TextStyle {
  const words = ask_text(textSize).words.fontSize ?? 0;
  const longest = Math.max(1, ...lead.split(/\s+/).map((word) => word.length));
  const wanted = Math.min(LEAD_SIZES[textSize], Math.max(LARGEST / page.fontScale, words * 1.15));
  const fits = page.width / (longest * LETTER * page.fontScale);
  const fontSize = Math.round(Math.max(words, Math.min(wanted, fits)));
  return { fontSize, lineHeight: Math.round(fontSize * 1.2), fontWeight: "700", letterSpacing: -0.3 };
}
