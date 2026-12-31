import type { TextStyle } from "react-native";

/**
 * Atkinson Hyperlegible, designed by the Braille Institute for low-vision readers. Votic bundles it, because phones
 * don't ship an accessible font. It is the font of the whole app, and one of the choices for document text.
 */
export const APP_FONT = "AtkinsonHyperlegible_400Regular";
/** Android doesn't make a custom font bold from fontWeight, so bold text names the bold file. */
export const APP_FONT_BOLD = "AtkinsonHyperlegible_700Bold";

/** Whose font a piece of text has: Votic's, or one it was given (such as the Reader's serif or the phone's own). */
export type FontOwner = "app" | "other";

const LIGHTEST_BOLD = 600;
const is_bold = (weight: TextStyle["fontWeight"]) =>
  weight === "bold" || Number(weight ?? Number.NaN) >= LIGHTEST_BOLD;
const is_app_font = (family: string | undefined) => family === APP_FONT || family === APP_FONT_BOLD;

/**
 * The font a piece of text needs on top of its own style, or null when its style is already right.
 *
 * `loaded` is false when the bundled files aren't available: the phone's own font is used then, with its own bold.
 * `parent` is whose font the text around it has, for a few words inside a sentence.
 */
export function app_font_style(
  style: Pick<TextStyle, "fontFamily" | "fontWeight">,
  { loaded, parent, own = false }: { loaded: boolean; parent: FontOwner | null; own?: boolean },
): { owner: FontOwner; font: Pick<TextStyle, "fontFamily" | "fontWeight"> | null } {
  const { fontFamily, fontWeight } = style;
  const named = is_app_font(fontFamily);
  if (!named && (fontFamily || own)) return { owner: "other", font: null };
  if (!loaded) {
    if (!named) return { owner: parent ?? "app", font: null };
    return {
      owner: "app",
      font: {
        fontFamily: undefined,
        ...(fontFamily === APP_FONT_BOLD && { fontWeight: fontWeight ?? "700" }),
      },
    };
  }
  if (!named && parent === "other") return { owner: "other", font: null };
  // Words inside a sentence keep its font unless they ask for another weight.
  if (!named && parent === "app" && fontWeight === undefined) return { owner: "app", font: null };
  const bold = fontFamily === APP_FONT_BOLD || is_bold(fontWeight);
  // The file is bold already. Asking for a weight too would make Android look for a file that isn't there.
  return { owner: "app", font: { fontFamily: bold ? APP_FONT_BOLD : APP_FONT, fontWeight: "normal" } };
}
