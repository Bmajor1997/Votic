import { isLoaded, useFonts } from "expo-font";
import { createContext, PropsWithChildren, Ref, useContext, useEffect, useState } from "react";
import {
  Animated,
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  TextInputProps,
  TextProps,
  TextStyle,
} from "react-native";
import { APP_FONT, APP_FONT_BOLD, app_font_style, FontOwner } from "./appFonts";

const FONT_FILES = {
  [APP_FONT]: require("@expo-google-fonts/atkinson-hyperlegible/400Regular/AtkinsonHyperlegible_400Regular.ttf"),
  [APP_FONT_BOLD]: require("@expo-google-fonts/atkinson-hyperlegible/700Bold/AtkinsonHyperlegible_700Bold.ttf"),
};
/** The files are inside the app, so they load at once. If they ever don't, Votic opens without them. */
const LONGEST_WAIT = 3000;

const FontsLoaded = createContext<boolean | null>(null);
const SurroundingText = createContext<FontOwner | null>(null);

/** Loads the bundled font. `ready` turns true when the font is there, or when Votic should open without it. */
export function useAppFonts() {
  const [loaded, error] = useFonts(FONT_FILES);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (loaded || error) return;
    const timer = setTimeout(() => setWaited(true), LONGEST_WAIT);
    return () => clearTimeout(timer);
  }, [loaded, error]);
  return { loaded, ready: loaded || Boolean(error) || waited };
}

export function AppFontsProvider({ loaded, children }: PropsWithChildren<{ loaded: boolean }>) {
  return <FontsLoaded.Provider value={loaded}>{children}</FontsLoaded.Provider>;
}

/** The error screen has no provider around it, so it asks whether the font had loaded. */
function useFontsLoaded() {
  const loaded = useContext(FontsLoaded);
  return loaded ?? (isLoaded(APP_FONT) && isLoaded(APP_FONT_BOLD));
}

/**
 * Text in Votic's font. Every screen uses this instead of React Native's: `fontWeight` alone then gives real bold on
 * Android too. With `phoneFont`, text whose style names no font has the phone's own: document text, where the font is
 * the person's choice in the Reader, and the logo's letters.
 */
export function Text({
  phoneFont = false,
  style,
  ...props
}: TextProps & { ref?: Ref<NativeText>; phoneFont?: boolean }) {
  const loaded = useFontsLoaded();
  const parent = useContext(SurroundingText);
  const { owner, font } = app_font_style(StyleSheet.flatten(style) ?? {}, { loaded, parent, own: phoneFont });
  const text = <NativeText {...props} style={font ? [style, font] : style} />;
  return owner === parent ? text : <SurroundingText.Provider value={owner}>{text}</SurroundingText.Provider>;
}
export type TextNode = NativeText;

/** A style with Votic's font added, for text that a library draws itself, such as the tab names. */
export function useAppFontStyle(style: TextStyle): TextStyle {
  const { font } = app_font_style(style, { loaded: useFontsLoaded(), parent: null });
  return { ...style, ...font };
}

/** A text field in Votic's font. See Text. */
export function TextInput({ style, ...props }: TextInputProps & { ref?: Ref<NativeTextInput> }) {
  const loaded = useFontsLoaded();
  const { font } = app_font_style(StyleSheet.flatten(style) ?? {}, { loaded, parent: null });
  return <NativeTextInput {...props} style={font ? [style, font] : style} />;
}
export type TextInputNode = NativeTextInput;

/** Text whose color, opacity or position is animated. */
export const AnimatedText = Animated.createAnimatedComponent(Text);
