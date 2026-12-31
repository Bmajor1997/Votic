/**
 * Every document has one of eight colors of its own, on its cover, its card and the pages about it. The color belongs
 * to the document, not to its file type, which is always given in words.
 *
 * `main` fills the card or page. `lightWing` and `deepWing` draw the logo's wings on it (see DocumentWings). Text and
 * icons on all three are always DOCUMENT_INK, in light and dark mode. These colors are backgrounds: on a white page
 * they are too pale for text or icons.
 */
export const documentColors = [
  { name: "Amber", main: "#FFB03A", lightWing: "#FFC46B", deepWing: "#E29D39" },
  { name: "Green", main: "#6FD9AC", lightWing: "#93E2C1", deepWing: "#63C19D" },
  { name: "Violet", main: "#B7A6FF", lightWing: "#C9BCFF", deepWing: "#A395E6" },
  { name: "Coral", main: "#FF9484", lightWing: "#FFAFA3", deepWing: "#E2857A" },
  { name: "Sky", main: "#7CC4FF", lightWing: "#9DD3FF", deepWing: "#6FAFE6" },
  { name: "Pink", main: "#FF9CCB", lightWing: "#FFB5D8", deepWing: "#E28CB8" },
  { name: "Lime", main: "#C6DE5A", lightWing: "#D4E683", deepWing: "#B0C655" },
  { name: "Aqua", main: "#5FD3D6", lightWing: "#87DEE0", deepWing: "#55BCC2" },
] as const;

export type DocumentColor = (typeof documentColors)[number];

/** Text and icons on a document's color, in light and dark mode. Never white. */
export const DOCUMENT_INK = "#0D1530";

/**
 * The document's color, worked out from its id. The id never changes and is part of a backup, so the color stays the
 * same without being saved. Changing this sum, or the order of the colors, would recolor everyone's library.
 */
export function document_color(id: string): DocumentColor {
  let hash = 0x811c9dc5;
  for (let at = 0; at < id.length; at += 1) hash = Math.imul(hash ^ id.charCodeAt(at), 0x01000193);
  // The last bits of this sum follow the last character closely, so the earlier ones are mixed in.
  hash ^= hash >>> 15;
  return documentColors[(hash >>> 0) % documentColors.length];
}
