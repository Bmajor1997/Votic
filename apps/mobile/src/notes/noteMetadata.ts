import { NoteType, SavedPassage } from "../documents/types";

export const NOTE_TYPES: { value: NoteType; label: string }[] = [
  { value: "note", label: "Note" },
  { value: "key-point", label: "Key Point" },
  { value: "question", label: "Question" },
  { value: "definition", label: "Definition" },
];
export function note_type(value?: NoteType) {
  return value || "note";
}
export function note_type_label(value?: NoteType) {
  return NOTE_TYPES.find((item) => item.value === note_type(value))?.label || "Note";
}
/** Words Votic wrote and the person saved. The id is made when they are saved and never changes. */
function from_votic(passage: Pick<SavedPassage, "id" | "note">) {
  if (!passage.note.trim() || !passage.id.startsWith("votic-")) return null;
  return passage.id.startsWith("votic-conversation-") ? "Conversation with Votic" : "Votic’s answer";
}
/** What a note is, in words: its type, whether it is only a saved passage, and whether Votic wrote it. */
export function note_kinds(passage: Pick<SavedPassage, "id" | "note" | "noteType">) {
  const type = note_type(passage.noteType);
  const written = Boolean(passage.note.trim());
  return [
    type !== "note" || written ? note_type_label(type) : null,
    written ? null : "Saved passage",
    from_votic(passage),
  ].filter((kind) => kind !== null);
}
/** Whose words the note is, above its text. */
export function note_author_label(passage: Pick<SavedPassage, "id" | "note">) {
  return from_votic(passage) ?? (passage.note.trim() ? "Your note" : "Saved passage");
}
export function automatic_note_title(passage: Pick<SavedPassage, "note" | "text" | "title">) {
  const explicit = passage.title?.trim();
  if (explicit) return explicit;
  const source = passage.note.trim() || passage.text.trim();
  const first =
    source
      .split(/[.!?\n]/)
      .map((value) => value.trim())
      .find(Boolean) || "Untitled note";
  return first.length > 54 ? first.slice(0, 51).trimEnd() + "…" : first;
}
export function clean_tags(value: string) {
  return [
    ...new Set(
      value
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean)
        .map((tag) => tag.slice(0, 30)),
    ),
  ].slice(0, 8);
}
