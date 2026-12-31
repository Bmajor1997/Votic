import { describe, expect, it } from "vitest";
import { type } from "./tokens";
import { title_growth } from "./titleGrowth";

// Widths of the longest titles in the bold font, as a share of the text size, measured from the font file.
const MEASURED = { Documents: 0.57, Personalization: 0.47, Pronunciations: 0.486, Accessibility: 0.45 };

describe("page titles at the phone's largest text size", () => {
  it.each(Object.entries(MEASURED))("%s grows, and its word still fits a narrow phone", (title, letter) => {
    for (const width of [320, 360, 393, 430]) {
      for (const [size, room] of [
        [type.pageTitle.fontSize, width - 40],
        [type.pushedTitle.fontSize, width - 80],
      ]) {
        const growth = Math.min(2, title_growth(title, size, room));
        expect(growth).toBeGreaterThanOrEqual(1);
        // Long words only ever stand beside a back arrow, at the smaller size.
        if (title === "Documents" || size === type.pushedTitle.fontSize)
          expect(title.length * letter * size * growth).toBeLessThanOrEqual(room);
      }
    }
  });

  it("lets a title of short words grow as far as the phone asks", () => {
    expect(title_growth("Notes", type.pageTitle.fontSize, 353)).toBeGreaterThan(2);
    expect(title_growth("Time for an update", type.pageTitle.fontSize, 353)).toBeGreaterThan(2);
  });
});
