import { describe, expect, it } from "vitest";
import { conversation_turns } from "./conversationTurns";

describe("conversation turns", () => {
  it("keeps each question with its answer", () => {
    expect(
      conversation_turns([
        { starts: true, view: "question 1" },
        { starts: false, view: "answer 1" },
        { starts: true, view: "question 2" },
        { starts: false, view: "answer 2" },
        { starts: true, view: "summary" },
      ]),
    ).toEqual([["question 1", "answer 1"], ["question 2", "answer 2"], ["summary"]]);
  });
  it("begins a turn for a first message that is not a question", () => {
    expect(conversation_turns([{ starts: false, view: "notice" }])).toEqual([["notice"]]);
    expect(conversation_turns([])).toEqual([]);
  });
});
