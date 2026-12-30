import type { TextStyle } from "react-native";
import type { TextSize } from "../accessibility/AccessibilityProvider";

const SIZES: Record<TextSize, { words: number; support: number }> = {
  default: { words: 17, support: 15 },
  large: { words: 21, support: 18 },
  "extra-large": { words: 25, support: 21 },
};
const LINE_SCALE = 1.45;

/** Ask Votic's text, sized by the same setting as the document: `words` for the conversation, `support` for notices. */
export function ask_text(textSize: TextSize): { words: TextStyle; support: TextStyle } {
  const style = (fontSize: number) => ({ fontSize, lineHeight: Math.round(fontSize * LINE_SCALE) });
  const { words, support } = SIZES[textSize];
  return { words: style(words), support: style(support) };
}
