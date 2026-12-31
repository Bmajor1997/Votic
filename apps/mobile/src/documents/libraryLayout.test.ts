import { describe, expect, it } from "vitest";
import { spacing } from "../design/tokens";
import { library_card_width } from "./libraryLayout";

const flat = { left: 0, right: 0 };
const notch = { left: 59, right: 59 };

describe("library card width", () => {
  it("fits two covers beside a camera cut-out when the phone is turned", () => {
    const width = 740;
    const page = width - notch.left - notch.right - 2 * spacing.screen;
    const cover = library_card_width({ width, insets: notch, fontScale: 1, wide: false });
    expect(2 * cover + spacing.md).toBeLessThanOrEqual(page);
    // With large text there is one cover in a row, no wider than the page.
    expect(library_card_width({ width, insets: notch, fontScale: 2, wide: false })).toBe(page);
  });
  it("uses one column on a narrow phone and stops growing on a tablet", () => {
    const page = (width: number) => library_card_width({ width, insets: flat, fontScale: 1, wide: true });
    expect(library_card_width({ width: 340, insets: flat, fontScale: 1, wide: false })).toBe(page(340));
    expect(page(1200)).toBe(760 - 2 * spacing.screen);
    expect(library_card_width({ width: 390, insets: flat, fontScale: 1, wide: false })).toBeLessThan(
      page(390) / 2,
    );
  });
});
