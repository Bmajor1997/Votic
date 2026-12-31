import { describe, expect, it } from "vitest";
import { contrast } from "../../tests/contrast";
import { DOCUMENT_INK, document_color, documentColors } from "./documentColors";

/** What a document's color meets around it: the app's page and card, and Votic's dark panels, in each mode. */
const SURROUNDINGS = {
  light: { panel: DOCUMENT_INK },
  dark: { page: "#080E24", card: "#141C3D", panel: DOCUMENT_INK },
};

describe("document colors", () => {
  it("are the eight the owner chose", () => {
    expect(
      documentColors.map(({ name, main, lightWing, deepWing }) => [name, main, lightWing, deepWing]),
    ).toEqual([
      ["Amber", "#FFB03A", "#FFC46B", "#E29D39"],
      ["Green", "#6FD9AC", "#93E2C1", "#63C19D"],
      ["Violet", "#B7A6FF", "#C9BCFF", "#A395E6"],
      ["Coral", "#FF9484", "#FFAFA3", "#E2857A"],
      ["Sky", "#7CC4FF", "#9DD3FF", "#6FAFE6"],
      ["Pink", "#FF9CCB", "#FFB5D8", "#E28CB8"],
      ["Lime", "#C6DE5A", "#D4E683", "#B0C655"],
      ["Aqua", "#5FD3D6", "#87DEE0", "#55BCC2"],
    ]);
  });

  describe.each(documentColors)("$name", (color) => {
    it("keeps ink readable on the color and on both wings behind it", () => {
      for (const surface of [color.main, color.lightWing, color.deepWing])
        expect(contrast(DOCUMENT_INK, surface)).toBeGreaterThanOrEqual(4.5);
    });

    it.each(["light", "dark"] as const)(
      "makes a button or icon that stands out from dark panels in %s mode",
      (mode) => {
        for (const surface of Object.values(SURROUNDINGS[mode]))
          expect(contrast(color.main, surface)).toBeGreaterThanOrEqual(3);
      },
    );
  });
});

describe("a document's color", () => {
  const ids = Array.from({ length: 800 }, (_, at) => `${1_700_000_000_000 + at * 977}-${at.toString(36)}`);

  it("is worked out from its id alone, so it is the same after a restart or a restore", () => {
    // Fixed answers: changing the sum would recolor every library.
    expect(["1700000000000-a", "guide", "restored-b1-0", ""].map((id) => document_color(id).name)).toEqual([
      "Lime",
      "Amber",
      "Lime",
      "Sky",
    ]);
  });

  it("uses all eight colors about equally", () => {
    const counts = new Map<string, number>();
    for (const id of ids) counts.set(document_color(id).name, (counts.get(document_color(id).name) ?? 0) + 1);
    expect(counts.size).toBe(8);
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(60);
      expect(count).toBeLessThan(140);
    }
  });
});
