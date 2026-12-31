/** The widest a letter of the bold font is on average in a word, as a share of the text size. */
const LETTER_WIDTH = 0.6;

/**
 * How far a page title may grow with the phone's text size before its longest word is wider than its room
 * and would be split or cut. A title is never drawn smaller than its own size.
 */
export function title_growth(title: string, fontSize: number, room: number) {
  const longest = Math.max(1, ...title.split(/\s+/).map((word) => word.length));
  return Math.max(1, room / (longest * LETTER_WIDTH * fontSize));
}
