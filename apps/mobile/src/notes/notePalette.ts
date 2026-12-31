import { DOCUMENT_INK, documentColors } from "../design/documentColors";
import { NoteType, SavedPassage } from "../documents/types";
import type { useVoticTheme } from "../theme/ThemeProvider";
import { note_type } from "./noteMetadata";

type Theme = ReturnType<typeof useVoticTheme>["theme"];

const COLOR_NAMES: Record<Exclude<NoteType, "note">, (typeof documentColors)[number]["name"]> = {
  "key-point": "Amber",
  question: "Green",
  definition: "Violet",
};

/**
 * What a note is drawn in: amber for a Key Point, green for a Question, violet for a Definition, and the app's own
 * white or navy card for a Note. The type is always given in words too. Text on the three colors is dark in both modes.
 */
export function note_palette(passage: Pick<SavedPassage, "noteType">, theme: Theme) {
  const type = note_type(passage.noteType);
  if (type === "note")
    return {
      surface: theme.surface,
      pressed: theme.surfaceMuted,
      border: theme.cardBorder,
      ink: theme.text,
      detail: theme.mutedText,
    };
  const color = documentColors.find((item) => item.name === COLOR_NAMES[type])!;
  return {
    surface: color.main,
    pressed: color.deepWing,
    border: color.main,
    ink: DOCUMENT_INK,
    detail: DOCUMENT_INK,
  };
}
