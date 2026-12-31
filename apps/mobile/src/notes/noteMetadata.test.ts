import { describe, expect, it } from "vitest";
import {
  automatic_note_title,
  clean_tags,
  note_author_label,
  note_kinds,
  note_type_label,
} from "./noteMetadata";
describe("note metadata", () => {
  it("creates a concise title from note text", () =>
    expect(
      automatic_note_title({
        note: "Memory improves with chunking. More detail.",
        text: "",
        title: undefined,
      }),
    ).toBe("Memory improves with chunking"));
  it("keeps an explicit title", () =>
    expect(automatic_note_title({ note: "Body", text: "Source", title: "Exam review" })).toBe("Exam review"));
  it("defaults old notes to Note", () => expect(note_type_label()).toBe("Note"));
  it("says in words what a note is", () => {
    expect(note_kinds({ id: "passage-1", note: "Mine" })).toEqual(["Note"]);
    expect(note_kinds({ id: "passage-1", note: "Mine", noteType: "question" })).toEqual(["Question"]);
    expect(note_kinds({ id: "passage-1", note: " " })).toEqual(["Saved passage"]);
    expect(note_kinds({ id: "passage-1", note: "", noteType: "definition" })).toEqual([
      "Definition",
      "Saved passage",
    ]);
  });
  it("says when Votic wrote it, whatever its tags say, and never of a person's own note", () => {
    const answer = { id: "votic-note-1-abc", note: "Twice a day.", tags: [] };
    expect(note_kinds({ ...answer, noteType: "note" })).toEqual(["Note", "Votic’s answer"]);
    expect(note_author_label(answer)).toBe("Votic’s answer");
    expect(note_kinds({ id: "votic-summary-1", note: "Short.", noteType: "key-point" })).toEqual([
      "Key Point",
      "Votic’s answer",
    ]);
    expect(note_author_label({ id: "votic-conversation-1-abc", note: "You: When?" })).toBe(
      "Conversation with Votic",
    );
    const own = { id: "passage-2", note: "About Votic", tags: ["votic"] };
    expect(note_kinds(own)).toEqual(["Note"]);
    expect(note_author_label(own)).toBe("Your note");
  });
  it("cleans, deduplicates, and limits tags", () =>
    expect(clean_tags("exam, memory, exam, cognition")).toEqual(["exam", "memory", "cognition"]));
});
