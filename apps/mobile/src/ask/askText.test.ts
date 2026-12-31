import { describe, expect, it } from "vitest";
import { ask_text } from "./askText";

describe("Ask Votic text", () => {
  it("grows with the reading text size, with room between the lines", () => {
    const sizes = (["default", "large", "extra-large"] as const).map(ask_text);
    expect(sizes.map(({ words }) => words.fontSize)).toEqual([17, 21, 25]);
    for (const { words, support } of sizes) {
      expect(support.fontSize).toBeLessThan(words.fontSize as number);
      expect(words.lineHeight).toBeGreaterThan((words.fontSize as number) * 1.4);
      expect(support.lineHeight).toBeGreaterThan((support.fontSize as number) * 1.4);
    }
  });
});
