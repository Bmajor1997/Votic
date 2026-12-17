import { describe, expect, it } from "vitest";
import { can_submit_question } from "./questionSubmission";

describe("question submission while voice input finishes", () => {
  it("requires actual text and an available request slot", () => {
    expect(can_submit_question("  ", false, false)).toBe(false);
    expect(can_submit_question("question", true, false)).toBe(false);
    expect(can_submit_question("question", false, false)).toBe(true);
  });
  it("blocks typed sends during capture but accepts a completed spoken question", () => {
    expect(can_submit_question("question", false, true)).toBe(false);
    expect(can_submit_question("spoken question", false, true, "spoken question")).toBe(true);
    expect(can_submit_question("spoken question", true, true, "spoken question")).toBe(false);
  });
});
