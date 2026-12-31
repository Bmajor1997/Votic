import { describe, expect, it } from "vitest";
import { APP_FONT, APP_FONT_BOLD, app_font_style } from "./appFonts";

const alone = { loaded: true, parent: null };
const regular = { fontFamily: APP_FONT, fontWeight: "normal" };
const bold = { fontFamily: APP_FONT_BOLD, fontWeight: "normal" };

describe("the app's font", () => {
  it.each([
    [undefined, regular],
    ["400", regular],
    ["500", regular],
    ["600", bold],
    ["700", bold],
    ["800", bold],
    ["900", bold],
    ["bold", bold],
    [700, bold],
  ] as const)(
    "names the right file for weight %s, and leaves no weight for Android to look up",
    (weight, font) => {
      expect(app_font_style({ fontWeight: weight }, alone).font).toEqual(font);
    },
  );

  it("leaves a font someone chose for document text alone", () => {
    expect(app_font_style({ fontFamily: "serif", fontWeight: "900" }, alone)).toEqual({
      owner: "other",
      font: null,
    });
    // "System font" names no family; the text says that itself.
    expect(app_font_style({ fontWeight: "900" }, { ...alone, own: true })).toEqual({
      owner: "other",
      font: null,
    });
    // Its emphasized word keeps the same font.
    expect(app_font_style({ fontWeight: "900" }, { loaded: true, parent: "other" }).font).toBeNull();
  });

  it("uses the bold file for an emphasized word in the easier-to-read font", () => {
    const sentence = app_font_style({ fontFamily: APP_FONT }, { ...alone, own: true });
    expect(sentence).toEqual({ owner: "app", font: regular });
    expect(app_font_style({ fontWeight: "900" }, { loaded: true, parent: sentence.owner }).font).toEqual(
      bold,
    );
  });

  it("lets words inside a bold sentence stay bold", () => {
    expect(app_font_style({}, { loaded: true, parent: "app" })).toEqual({ owner: "app", font: null });
  });

  it("falls back to the phone's font and its own bold when the files did not load", () => {
    const missing = { loaded: false, parent: null };
    expect(app_font_style({ fontWeight: "800" }, missing).font).toBeNull();
    expect(app_font_style({ fontFamily: APP_FONT }, { ...missing, own: true }).font).toEqual({
      fontFamily: undefined,
    });
    expect(app_font_style({ fontFamily: APP_FONT_BOLD }, missing).font).toEqual({
      fontFamily: undefined,
      fontWeight: "700",
    });
  });
});
