import { track_settings_save } from "../storage/settingsSaves";
import { createContext, PropsWithChildren, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import { useAccessibilityPreferences } from "../accessibility/AccessibilityProvider";
import { mix } from "../design/colorMix";
import { load_theme_preferences, save_theme_preferences } from "../preferences/preferenceStorage";
export { mix };
export type AccentName = "blue" | "purple" | "pink" | "orange" | "green" | "graphite";
export type AppearanceMode = "light" | "dark" | "system";
export type ReaderAppearanceMode = "light" | "dark" | "sepia";
/**
 * Six clearly different accents. Each is dark enough for white text on buttons (at least 5:1), which keeps them in
 * one deep range, so there are few of them, and they are spread apart in hue and grey.
 */
export const accentColors: Record<AccentName, string> = {
  blue: "#2563EB",
  purple: "#9333EA",
  pink: "#BE185D",
  orange: "#C2410C",
  green: "#15803D",
  graphite: "#475569",
};
/** Accents earlier versions offered, moved to the closest current one so a saved choice keeps its look. */
const RETIRED_ACCENTS: Record<string, AccentName> = {
  indigo: "blue",
  red: "pink",
  rose: "pink",
  amber: "orange",
  teal: "green",
  emerald: "green",
};
export function current_accent(saved: unknown): AccentName | null {
  if (typeof saved !== "string") return null;
  const name = Object.hasOwn(RETIRED_ACCENTS, saved) ? RETIRED_ACCENTS[saved] : saved;
  return Object.hasOwn(accentColors, name) ? (name as AccentName) : null;
}
function with_alpha(hex: string, alpha: string) {
  return `${hex}${alpha}`;
}
/** Darkens a #RRGGBB color by `amount` (0–1). */
function shade(hex: string, amount: number) {
  const channel = (start: number) =>
    Math.round(parseInt(hex.slice(start, start + 2), 16) * (1 - amount))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}
/** Lift text accents on navy while keeping filled buttons dark enough for white labels. */
function tint(hex: string, amount: number) {
  const channel = (start: number) =>
    Math.round(parseInt(hex.slice(start, start + 2), 16) * (1 - amount) + 255 * amount)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}
/**
 * On sepia paper the standard accents fall just under 4.5:1 for small text, so Sepia uses a
 * slightly deeper step of the same accent (every accent then clears 5:1 on the page).
 */
const SEPIA_ACCENT_SHADE = 0.12;
/**
 * Dark mode: deep navy, never black. The app and the Reader share it, and the launch screen in app.json starts with the
 * same background. `border` separates; `controlBorder` is the edge of something to tap or type in, at least 3:1.
 */
const NAVY = {
  background: "#080E24",
  surface: "#141C3D",
  surfaceMuted: "#212B55",
  text: "#F4F7FF",
  mutedText: "#B9C4E6",
  border: "#303C6B",
  controlBorder: "#7480AE",
} as const;
/** The Reader's papers. */
const palettes = {
  light: {
    background: "#FFFFFF",
    surface: "#FFFFFF",
    surfaceMuted: "#F5F5F4",
    text: "#26344B",
    mutedText: "#626B78",
    border: "#E5E7EB",
    controlBorder: "#76809C",
  },
  dark: NAVY,
  sepia: {
    background: "#F4ECD8",
    surface: "#FBF5E6",
    surfaceMuted: "#EADFC6",
    text: "#5B4636",
    mutedText: "#735E4B",
    border: "#DCCFB2",
    controlBorder: "#857258",
  },
} as const;
/**
 * The Reader's High contrast page: near-black (or white) text and visible borders on each paper, with body and
 * secondary text above 7:1 (WCAG AAA) so it is a real step up from the standard palettes, not just a darker tint.
 */
const highContrastPalettes = {
  light: {
    background: "#FFFFFF",
    surface: "#FFFFFF",
    surfaceMuted: "#F2F2F2",
    text: "#000000",
    mutedText: "#2E2E2E",
    border: "#5C5C5C",
    controlBorder: "#5C5C5C",
  },
  dark: {
    background: "#000000",
    surface: "#121212",
    surfaceMuted: "#1C1C1C",
    text: "#FFFFFF",
    mutedText: "#E0E0E0",
    border: "#8A8A8A",
    controlBorder: "#8A8A8A",
  },
  sepia: {
    background: "#F4ECD8",
    surface: "#FBF5E6",
    surfaceMuted: "#EADFC6",
    text: "#21170F",
    mutedText: "#3B2C20",
    border: "#7D6B4F",
    controlBorder: "#7D6B4F",
  },
} as const;
/** The app's own pages: white cards on a pale blue page, or navy. Source artwork and widgets keep their palettes. */
export const navigationPalettes = {
  light: {
    background: "#F3F6FD",
    surface: "#FFFFFF",
    surfaceMuted: "#E6ECF9",
    text: "#0D1530",
    mutedText: "#4A5470",
    border: "#D5DDF0",
    controlBorder: "#76809C",
  },
  dark: NAVY,
} as const;
/** The page colors: High contrast for the Reader when asked, the paper palettes in the Reader and Sepia, else navigation. */
function page_palette(mode: ReaderAppearanceMode, reader: boolean, contrast: boolean) {
  if (contrast) return highContrastPalettes[mode];
  return reader || mode === "sepia" ? palettes[mode] : navigationPalettes[mode];
}
/** Links and labels in Votic's blue on navy. */
const BLUE_ON_NAVY = "#A9C4FF";
/**
 * Accent-colored words and icons: links, selected labels, small symbols. On navy they are lifted, and on light
 * pages they are a step deeper, so they stay readable on every surface.
 */
function accent_text(accent: string, mode: ReaderAppearanceMode, contrast: boolean) {
  if (contrast) return mode === "dark" ? tint(accent, 0.7) : shade(accent, 0.35);
  if (mode === "dark") return accent === accentColors.blue ? BLUE_ON_NAVY : tint(accent, 0.6);
  // Sepia's accent is already a deeper step.
  return mode === "sepia" ? accent : shade(accent, 0.12);
}
export function make_theme(
  accentName: AccentName,
  resolvedMode: ReaderAppearanceMode,
  reader = false,
  highContrast = false,
) {
  const accent =
    resolvedMode === "sepia" ? shade(accentColors[accentName], SEPIA_ACCENT_SHADE) : accentColors[accentName];
  // High contrast only changes the Reader's page; the rest of Votic keeps its own palettes.
  const contrast = reader && highContrast;
  const page = page_palette(resolvedMode, reader, contrast);
  const accentText = accent_text(accent, resolvedMode, contrast);
  return {
    ...page,
    // Cards stand out from the page by their color. The Reader's page can be the same white as its cards, so those
    // keep an edge.
    cardBorder: reader ? page.border : "transparent",
    accentText,
    linkText: accentText,
    onAccent: "#FFFFFF",
    // Soft backgrounds behind icons and highlighted cards, made from the chosen accent so they change with it
    // (with blue they match Votic's original light blues and navies).
    brandTint: resolvedMode === "dark" ? mix("#1B2550", accent, 0.25) : mix("#FFFFFF", accent, 0.12),
    hero: resolvedMode === "dark" ? mix("#101839", accent, 0.24) : mix("#F8F5F0", accent, 0.045),
    spotlight: mix("#11213D", accent, 0.12),
    spotlightText: "#FFFFFF",
    spotlightMuted: "#CBD7EA",
    heroText: resolvedMode === "dark" ? "#F2F6FF" : shade(accent, 0.55),
    heroMuted: resolvedMode === "dark" ? tint(accent, 0.7) : mix("#53637B", accent, 0.3),
    // One card style, with no shadow. Kept as an empty style so older spreads stay harmless.
    elevation: {},
    // The one featured card on a screen (Home's Continue card, the Statistics total): navy, made from the accent.
    featured: mix("#11213D", accent, 0.12),
    featuredBorder: mix("#11213D", accent, 0.3),
    featuredText: "#FFFFFF",
    featuredMuted: "#CBD7EA",
    featuredTrack: mix("#11213D", "#FFFFFF", 0.18),
    // Accent lifted for marks drawn on navy (progress, the listening share): at least 3:1 against it.
    featuredAccent: tint(accent, 0.45),
    // Two tones for reading and listening in charts: navy (or a light accent step in Dark) and the accent.
    chartReading: resolvedMode === "dark" ? tint(accent, 0.6) : mix("#11213D", accent, 0.15),
    chartListening: resolvedMode === "dark" ? tint(accent, 0.15) : accent,
    // Switches: the accent when on, a neutral track when off, on every platform (Android otherwise uses teal).
    switchTrackOn: resolvedMode === "dark" ? tint(accent, 0.15) : accent,
    switchTrackOff: resolvedMode === "dark" ? "#7480AE" : "#76809C",
    switchThumb: "#FFFFFF",
    accent,
    logoWing: accent,
    playButton: accent,
    playIcon: "#FFFFFF",
    sentenceHighlight: with_alpha(accent, resolvedMode === "dark" ? "33" : "1F"),
    wordHighlight: with_alpha(accent, resolvedMode === "dark" ? "80" : "55"),
    mode: resolvedMode,
    isDark: resolvedMode === "dark",
    highContrast: contrast,
  };
}
const C = createContext<any>(null);
/** Votic's color unless the person picks another one in Settings. */
export const DEFAULT_ACCENT: AccentName = "blue";
export function ThemeProvider({ children }: PropsWithChildren) {
  const [accentName, setAccentName] = useState<AccentName>(DEFAULT_ACCENT);
  // Whether the accent was picked in Settings, as opposed to saved automatically as the default.
  const [accentChosen, setAccentChosen] = useState(false);
  const [appearanceMode, setAppearanceMode] = useState<AppearanceMode>("light");
  const systemMode = useColorScheme();
  const [readerAppearanceMode, setReaderAppearanceMode] = useState<ReaderAppearanceMode | null>(null);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    load_theme_preferences().then((saved) => {
      // Earlier versions saved their orange default without anyone choosing it. Only a color that was
      // actually picked in Settings (or any color other than that old default) is kept.
      const chosen = saved?.accentChosen === true || (saved?.accentName && saved.accentName !== "orange");
      const accent = current_accent(saved?.accentName);
      if (chosen && accent) {
        setAccentName(accent);
        setAccentChosen(true);
      }
      if (["light", "dark", "system"].includes(saved?.appearanceMode))
        setAppearanceMode(saved.appearanceMode);
      // Move legacy app-wide Sepia into the Reader without losing the saved choice.
      if (["light", "dark", "sepia"].includes(saved?.readerAppearanceMode)) {
        setReaderAppearanceMode(saved.readerAppearanceMode);
      } else if (saved?.appearanceMode === "sepia") {
        setReaderAppearanceMode("sepia");
      }
      setHydrated(true);
    });
  }, []);
  useEffect(() => {
    if (hydrated)
      void track_settings_save(
        "theme",
        save_theme_preferences({ accentName, accentChosen, appearanceMode, readerAppearanceMode }),
      );
  }, [accentName, accentChosen, appearanceMode, readerAppearanceMode, hydrated]);
  function choose_accent(value: AccentName) {
    setAccentName(value);
    setAccentChosen(true);
  }
  const resolvedMode =
    appearanceMode === "system" ? (systemMode === "dark" ? "dark" : "light") : appearanceMode;
  const theme = useMemo(() => make_theme(accentName, resolvedMode), [accentName, resolvedMode]);
  return (
    <C.Provider
      value={{
        accentName,
        setAccentName: choose_accent,
        appearanceMode,
        setAppearanceMode,
        resolvedMode,
        hydrated,
        theme,
        readerAppearanceMode,
        setReaderAppearanceMode,
      }}
    >
      {children}
    </C.Provider>
  );
}
/** The lighter orange used on the setup screens (Welcome through "Votic is ready for you"). */
export const SETUP_ACCENT = "#E8833A";
/** Ink for text on SETUP_ACCENT fills: 5.1:1, where white would be 2.7:1. */
const SETUP_ON_ACCENT = "#292D32";

/**
 * Gives the setup screens a lighter orange while the rest of Votic keeps the chosen accent. Fills (buttons,
 * progress, selections) use the lighter orange with dark text; links and small text keep the deeper accent
 * so they stay readable. With `active` false it changes nothing, so the tree stays the same either way.
 */
export function SetupAccent({ active, children }: PropsWithChildren<{ active: boolean }>) {
  const parent = useVoticTheme();
  const value = useMemo(() => {
    if (!active || parent.accentName !== "orange") return parent;
    const dark = parent.theme.isDark;
    return {
      ...parent,
      theme: {
        ...parent.theme,
        accent: SETUP_ACCENT,
        accentText: dark ? SETUP_ACCENT : parent.theme.accent,
        onAccent: SETUP_ON_ACCENT,
        playButton: SETUP_ACCENT,
        playIcon: SETUP_ON_ACCENT,
        sentenceHighlight: with_alpha(SETUP_ACCENT, dark ? "33" : "24"),
        wordHighlight: with_alpha(SETUP_ACCENT, dark ? "80" : "66"),
      },
    };
  }, [active, parent]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useVoticTheme() {
  const c = useContext(C);
  if (!c) throw new Error("useVoticTheme must be used inside ThemeProvider");
  return c;
}

type ThemeOverrides = Partial<Record<keyof ReturnType<typeof make_theme>, string | boolean>>;

/** Gives one part of a screen some colors of its own, such as a page in its document's color. Null changes nothing. */
export function ThemeColors({ colors, children }: PropsWithChildren<{ colors: ThemeOverrides | null }>) {
  const parent = useVoticTheme();
  const value = useMemo(
    () => (colors ? { ...parent, theme: { ...parent.theme, ...colors } } : parent),
    [parent, colors],
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}

/** Scope the document palette and its controls to the Reader route. */
export function ReaderThemeProvider({ children }: PropsWithChildren) {
  const app = useVoticTheme();
  const { highContrast } = useAccessibilityPreferences();
  const resolvedMode = app.readerAppearanceMode ?? app.resolvedMode;
  const theme = useMemo(
    () => make_theme(app.accentName, resolvedMode, true, highContrast),
    [app.accentName, resolvedMode, highContrast],
  );
  return (
    <C.Provider
      value={{
        ...app,
        theme,
        resolvedMode,
        appearanceMode: resolvedMode,
        setAppearanceMode: app.setReaderAppearanceMode,
      }}
    >
      {children}
    </C.Provider>
  );
}
