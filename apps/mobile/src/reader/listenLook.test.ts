import { describe, expect, it } from "vitest";
import { contrast } from "../../tests/contrast";
import { documentColors, DOCUMENT_INK } from "../design/documentColors";
import {
  document_page_colors,
  has_colored_page,
  listen_scroll_offset,
  reader_panel_colors,
  should_follow,
  spoken_sentence_type,
  spoken_word_block,
  time_left_label,
} from "./listenLook";

describe("the page in the document's color", () => {
  it("keeps every text and icon readable on every document color and its wings", () => {
    for (const color of documentColors) {
      const page = document_page_colors(color);
      for (const text of [page.text, page.mutedText, page.accentText])
        for (const behind of [
          color.main,
          color.lightWing,
          color.deepWing,
          page.surface,
          page.sentenceHighlight,
        ])
          expect(contrast(text, behind), `${color.name} ${text} on ${behind}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(page.controlBorder, color.main)).toBeGreaterThanOrEqual(3);
      const block = spoken_word_block(false);
      expect(contrast(block.backgroundColor, color.deepWing)).toBeGreaterThanOrEqual(3);
    }
  });
  it("keeps the dark panel readable with every document color on it", () => {
    for (const color of documentColors) {
      const panel = reader_panel_colors(color);
      for (const text of [panel.text, panel.mutedText, panel.accentText])
        for (const behind of [panel.surface, panel.sentenceHighlight])
          expect(contrast(text, behind), `${color.name} ${text}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(panel.playButton, panel.surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(panel.playIcon, panel.playButton)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(panel.controlBorder, panel.surface)).toBeGreaterThanOrEqual(3);
    }
  });
  it("is only for Listen, for someone who never chose a page color, without High contrast", () => {
    const never = { listening: true, chosenPage: null, highContrast: false };
    expect(has_colored_page(never)).toBe(true);
    expect(has_colored_page({ ...never, listening: false })).toBe(false);
    expect(has_colored_page({ ...never, highContrast: true })).toBe(false);
    for (const chosenPage of ["light", "dark", "sepia"])
      expect(has_colored_page({ ...never, chosenPage })).toBe(false);
  });
  it("shows the spoken word in a solid block, turned around on a dark page", () => {
    expect(spoken_word_block(false)).toEqual({ backgroundColor: DOCUMENT_INK, color: "#FFFFFF" });
    expect(contrast(spoken_word_block(true).backgroundColor, "#080E24")).toBeGreaterThanOrEqual(3);
  });
});

describe("the spoken sentence's size", () => {
  const phone = { width: 361, height: 400, fontScale: 1 };
  const reading = { fontSize: 18, lineHeight: 30, letterSpacing: 0 };
  const short = "Fishing boats leave before dawn.";
  const long = "The pilots who bring the largest ships in at night still depend on old notebooks. ".repeat(5);

  it("is about 38 points at the default text size and grows with the setting", () => {
    expect(spoken_sentence_type(short, reading, phone).fontSize).toBe(38);
    expect(spoken_sentence_type(short, { ...reading, fontSize: 21 }, phone).fontSize).toBeGreaterThan(38);
  });
  it("gets smaller in steps for a longer sentence, and stops where it is still the largest text", () => {
    const sizes = [1, 2, 3, 8].map(
      (times) => spoken_sentence_type(`${short} `.repeat(times * 2), reading, phone).fontSize,
    );
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(new Set(sizes).size).toBeGreaterThan(2);
    expect(spoken_sentence_type(long.repeat(4), reading, phone).fontSize).toBe(22);
  });
  it("keeps a long word whole at the phone's largest text size", () => {
    const large = { ...phone, fontScale: 2 };
    const { fontSize } = spoken_sentence_type("A comprehensive guide.", reading, large);
    expect(fontSize).toBeLessThan(38);
    expect("comprehensive".length * 0.58 * fontSize * 2).toBeLessThanOrEqual(large.width);
  });
  it("does not shrink further for a web address that fits at no size", () => {
    const address = `See https://${"harbor".repeat(20)}.example`;
    expect(spoken_sentence_type(address, reading, phone).fontSize).toBe(22);
  });
  it("sizes a sentence written without spaces", () => {
    expect(
      spoken_sentence_type("漁船は夜明け前に出て、光が金色になるころに戻る。", reading, phone).fontSize,
    ).toBeGreaterThan(22);
  });
});

describe("where Listen scrolls to", () => {
  it("puts a sentence that fits in the middle", () => {
    expect(listen_scroll_offset({ y: 1000, height: 200 }, 400, 0.9)).toBe(900);
    expect(listen_scroll_offset({ y: 0, height: 200 }, 400, 0)).toBe(0);
  });
  it("follows the spoken word through a sentence taller than the page, from its first line to its last", () => {
    const tall = { y: 1000, height: 1200 };
    expect(listen_scroll_offset(tall, 400, 0)).toBe(1000);
    expect(listen_scroll_offset(tall, 400, 0.5)).toBe(1440);
    expect(listen_scroll_offset(tall, 400, 1)).toBe(1800);
  });
});

it("follows a sentence taller than the page a few lines at a time, and always to its last line", () => {
  const tall = { y: 1000, height: 1200 };
  const page = 400;
  let at: number | null = null;
  let moves = 0;
  for (let word = 0; word < 100; word += 1) {
    const target = listen_scroll_offset(tall, page, word / 100);
    if (!should_follow(at, target, tall, page)) continue;
    at = target;
    moves += 1;
  }
  expect(at).toBe(tall.y + tall.height - page);
  expect(moves).toBeLessThan(12);
});

it("says the time left in words", () => {
  expect([0, 20, 180, 3600, 5400].map(time_left_label)).toEqual([
    "0 min left",
    "<1 min left",
    "3 min left",
    "1 hr left",
    "1 hr 30 min left",
  ]);
});
