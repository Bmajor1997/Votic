import { describe, expect, it } from "vitest";
import { conversation_turns } from "./conversationTurns";

describe("conversation turns", () => {
  it("keeps each question with its answer", () => {
    expect(
      conversation_turns([
        { starts: true, id: "id of question 1", view: "question 1" },
        { starts: false, id: "id of answer 1", view: "answer 1" },
        { starts: true, id: "id of question 2", view: "question 2" },
        { starts: false, id: "id of answer 2", view: "answer 2" },
        { starts: true, id: "id of summary", view: "summary" },
      ]),
    ).toEqual([
      { id: "id of question 1", views: ["question 1", "answer 1"] },
      { id: "id of question 2", views: ["question 2", "answer 2"] },
      { id: "id of summary", views: ["summary"] },
    ]);
  });
  it("begins a turn for a first message that is not a question", () => {
    expect(conversation_turns([{ starts: false, id: "id of notice", view: "notice" }])).toEqual([
      { id: "id of notice", views: ["notice"] },
    ]);
    expect(conversation_turns([])).toEqual([]);
  });
});
