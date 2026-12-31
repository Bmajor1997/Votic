import { describe, expect, it } from "vitest";
import { answer_lead_length, answer_lead_type } from "./answerLead";

describe("the short first sentence of an answer", () => {
  it("is the first paragraph when the detail follows it, or the whole short answer", () => {
    expect(answer_lead_length("High tide is at noon.\n\nIt comes twice a day.")).toBe(21);
    expect(answer_lead_length("High tide is at noon.\n  \nIt comes twice a day.")).toBe(21);
    expect(answer_lead_length("High tide is at noon.")).toBe(21);
  });

  it("is nothing when the first paragraph is long, a list or empty", () => {
    expect(answer_lead_length("a".repeat(120))).toBe(120);
    expect(answer_lead_length(`${"a".repeat(121)}\n\nMore.`)).toBe(0);
    expect(answer_lead_length("• Tides\n• Boats\n\nMore.")).toBe(0);
    expect(answer_lead_length("• Tides")).toBe(0);
    expect(answer_lead_length("Tides:\n• high\n• low")).toBe(0);
    expect(answer_lead_length("")).toBe(0);
  });

  it("counts characters as people see them", () => {
    expect(answer_lead_length("🌊".repeat(120))).toBe(240);
    expect(answer_lead_length("🌊".repeat(121))).toBe(0);
  });
});

describe("the first sentence's size", () => {
  const page = { width: 345, fontScale: 1 };
  it("is about 30 points, and follows the reading text size", () => {
    expect(answer_lead_type("High tide is at noon.", "default", page).fontSize).toBe(30);
    expect(answer_lead_type("High tide is at noon.", "large", page).fontSize).toBe(34);
    expect(answer_lead_type("High tide is at noon.", "extra-large", page).fontSize).toBe(38);
  });

  it("stays larger than the answer, and leaves room, at the phone's largest text", () => {
    for (const fontScale of [1.3, 2, 3.1]) {
      const size = answer_lead_type("High tide is at noon.", "default", { width: 345, fontScale }).fontSize!;
      expect(size).toBeGreaterThan(17);
      expect(size * fontScale).toBeLessThanOrEqual(Math.max(48, 17 * 1.2 * fontScale));
    }
  });

  it("gets smaller for a long word instead of breaking it, but never smaller than the answer", () => {
    expect(answer_lead_type("Photosynthesisandrespiration", "default", page).fontSize).toBe(21);
    expect(answer_lead_type("a".repeat(100), "default", page).fontSize).toBe(17);
  });
});
