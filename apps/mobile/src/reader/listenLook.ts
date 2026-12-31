import { mix } from "../design/colorMix";
import { DOCUMENT_INK, type DocumentColor } from "../design/documentColors";
import { SPOKEN_WORD_SCALE } from "./readerText";

/** Softer text on a document's color: the sentences around the spoken one. Still at least 4.5:1, wings included. */
const SOFT_INK = 0.85;

/** Colors for a page, or a header, filled with the document's color. See DOCUMENT_INK. */
export function document_page_colors(color: DocumentColor) {
  return {
    background: color.main,
    surface: "#FFFFFF",
    surfaceMuted: color.lightWing,
    text: DOCUMENT_INK,
    mutedText: mix(color.main, DOCUMENT_INK, SOFT_INK),
    border: DOCUMENT_INK,
    controlBorder: DOCUMENT_INK,
    accentText: DOCUMENT_INK,
    sentenceHighlight: "#FFFFFF",
    isDark: false,
  };
}

/** Colors for the Reader's dark control panel, the same in light and dark mode, with the document's color for Play. */
export function reader_panel_colors(color: DocumentColor) {
  return {
    background: DOCUMENT_INK,
    surface: DOCUMENT_INK,
    surfaceMuted: "#212B55",
    text: "#FFFFFF",
    mutedText: "#B9C4E6",
    border: "#303C6B",
    controlBorder: "#7480AE",
    accentText: color.main,
    playButton: color.main,
    playIcon: DOCUMENT_INK,
    sentenceHighlight: "#212B55",
    isDark: true,
  };
}

/**
 * Whether Listen fills its page with the document's color: only for someone who never chose a Reader page color, or
 * chose Document color. High contrast turns every document color and decoration in the Reader off.
 */
export function has_colored_page({
  listening,
  chosenPage,
  highContrast,
}: {
  listening: boolean;
  chosenPage: string | null;
  highContrast: boolean;
}) {
  return listening && chosenPage === null && !highContrast;
}

/** The block behind the spoken word. On a dark page the two colors change places, or the block would not show. */
export function spoken_word_block(darkPage: boolean) {
  return darkPage
    ? { backgroundColor: "#FFFFFF", color: DOCUMENT_INK }
    : { backgroundColor: DOCUMENT_INK, color: "#FFFFFF" };
}

/** The spoken sentence at the default text size (18), before the phone's own text size. */
const SENTENCE_SCALE = 38 / 18;
/** A long sentence gets smaller in these steps, and scrolls when the last one is still too tall. */
const STEPS = [1, 0.88, 0.77, 0.67, 0.58];
/** Two more, only for a word too wide for the page, so it is not broken in two. */
const WORD_STEPS = [0.5, 0.43];
/** An average bold letter's width and a full-width character's, as a share of the text size. */
const LETTER = 0.58;
const WIDE_LETTER = 1;

type Page = { width: number; height: number; fontScale: number };

function text_width(text: string, letterSpacing: number, size: number) {
  let width = 0;
  for (const letter of text) width += (letter > "\u2E7F" ? WIDE_LETTER : LETTER) * size + letterSpacing;
  return width;
}

/** How many lines the text needs, breaking between words as the page does. */
function line_count(words: string[], width: number, letterSpacing: number, size: number) {
  let lines = 1;
  let used = 0;
  for (const word of words) {
    const length = text_width(word, letterSpacing, size);
    if (used && used + length > width) {
      lines += 1;
      used = 0;
    }
    lines += Math.floor(length / width);
    used += (length % width) + LETTER * size;
  }
  return lines;
}

/** The size and line height of the sentence being read, for the page it is on. */
export function spoken_sentence_type(
  sentence: string,
  reading: { fontSize: number; lineHeight: number; letterSpacing: number },
  page: Page,
) {
  const words = sentence.split(/\s+/).filter(Boolean);
  // Large text needs less room between lines, but still follows the spacing the person chose.
  const lineScale = 1.1 + (reading.lineHeight / reading.fontSize - 1.4) * 0.6;
  const type = (step: number) => {
    const fontSize = Math.round(reading.fontSize * SENTENCE_SCALE * step);
    return { fontSize, lineHeight: Math.round(fontSize * lineScale) };
  };
  const words_fit = (step: number) =>
    words.every(
      (word) =>
        word > "\u2E7F" ||
        text_width(word, reading.letterSpacing, type(step).fontSize * page.fontScale * SPOKEN_WORD_SCALE) <=
          page.width,
    );
  const sentence_fits = (step: number) => {
    const { fontSize, lineHeight } = type(step);
    const lines = line_count(words, page.width, reading.letterSpacing, fontSize * page.fontScale);
    return lines * lineHeight * page.fontScale <= page.height;
  };
  const step =
    STEPS.find((candidate) => words_fit(candidate) && sentence_fits(candidate)) ??
    [STEPS[STEPS.length - 1], ...WORD_STEPS].find(words_fit) ??
    // A web address wider than the page at any size: it breaks, and every part of it stays visible.
    STEPS[STEPS.length - 1];
  return type(step);
}

/** Where Listen scrolls to: the whole sentence in the middle, or the spoken word when it is taller than the page. */
export function listen_scroll_offset(
  sentence: { y: number; height: number },
  viewport: number,
  wordFraction: number,
) {
  const within =
    sentence.height <= viewport
      ? sentence.y - (viewport - sentence.height) / 2
      : Math.min(
          sentence.y + sentence.height - viewport,
          Math.max(sentence.y, sentence.y + sentence.height * wordFraction - viewport * 0.4),
        );
  return Math.max(0, Math.round(within));
}

/**
 * Whether the page should move from where it last followed to. In a sentence taller than the page it moves a few lines
 * at a time instead of at every word, but always goes all the way to the sentence's last line.
 */
export function should_follow(
  followed: number | null,
  target: number,
  sentence: { y: number; height: number },
  viewport: number,
) {
  if (followed === null) return true;
  const moved = Math.abs(target - followed);
  const last = Math.max(0, Math.round(sentence.y + sentence.height - viewport));
  const small = sentence.height > viewport && target !== last ? viewport * 0.25 : 2;
  return moved >= small;
}

/** "3 min left", from the time still to listen. */
export function time_left_label(seconds: number) {
  if (seconds <= 0) return "0 min left";
  if (seconds < 60) return "<1 min left";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min left`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} hr${rest ? ` ${rest} min` : ""} left`;
}
