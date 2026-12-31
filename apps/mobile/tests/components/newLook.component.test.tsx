import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import { DocumentWings } from "../../src/components/DocumentWings";
import { document_color } from "../../src/design/documentColors";
import { APP_FONT, APP_FONT_BOLD } from "../../src/design/appFonts";
import { type } from "../../src/design/tokens";
import { AppFontsProvider, Text, TextInput } from "../../src/design/Text";
import {
  accentColors,
  AccentName,
  make_theme,
  navigationPalettes,
  ReaderAppearanceMode,
} from "../../src/theme/ThemeProvider";
import { contrast } from "../contrast";
import { render_with_providers } from "../renderWithProviders";

const APP = join(__dirname, "../..");
const style_of = (words: string) => StyleSheet.flatten(screen.getByText(words).props.style);

describe("Votic's font", () => {
  it("draws text and typed text with the regular file and bold text with the bold file", async () => {
    await render(
      <AppFontsProvider loaded>
        <Text>Plain</Text>
        <Text style={{ fontWeight: "800" }}>Strong</Text>
        <Text>
          A sentence with <Text style={{ fontWeight: "700" }}>one strong word</Text> in it
        </Text>
        <TextInput accessibilityLabel="Search" />
      </AppFontsProvider>,
    );
    expect(style_of("Plain")).toMatchObject({ fontFamily: APP_FONT, fontWeight: "normal" });
    expect(style_of("Strong")).toMatchObject({ fontFamily: APP_FONT_BOLD, fontWeight: "normal" });
    expect(style_of("one strong word")).toMatchObject({ fontFamily: APP_FONT_BOLD });
    expect(StyleSheet.flatten(screen.getByLabelText("Search").props.style)).toMatchObject({
      fontFamily: APP_FONT,
    });
  });

  it("keeps the phone's or the serif font for document text when that was chosen", async () => {
    await render(
      <AppFontsProvider loaded>
        <Text phoneFont style={{ fontSize: 18, fontFamily: undefined }}>
          Phone <Text style={{ fontWeight: "900" }}>spoken</Text>
        </Text>
        <Text phoneFont style={{ fontFamily: "serif" }}>
          Serif
        </Text>
      </AppFontsProvider>,
    );
    expect(style_of("spoken")).toEqual({ fontWeight: "900" });
    expect(style_of("Serif")).toEqual({ fontFamily: "serif" });
  });

  it("uses the phone's font, still bold where it matters, when the files did not load", async () => {
    await render(
      <AppFontsProvider loaded={false}>
        <Text style={{ fontWeight: "800" }}>Strong</Text>
      </AppFontsProvider>,
    );
    expect(style_of("Strong")).toEqual({ fontWeight: "800" });
  });

  it("is used by every screen, so none can forget the bold file", () => {
    const own = join("src", "design", "Text.tsx");
    const files = ["app", "src"].flatMap((folder) =>
      readdirSync(join(APP, folder), { recursive: true, encoding: "utf8" }).map((name) => join(folder, name)),
    );
    const screens = files.filter((name) => name.endsWith(".tsx") && relative(own, name) !== "");
    expect(screens.length).toBeGreaterThan(100);
    const plain = screens.filter((name) => {
      const text = readFileSync(join(APP, name), "utf8");
      const taken = [...text.matchAll(/import\s*\{([^}]*)\}\s*from "react-native"/g)].map(
        (match) => match[1],
      );
      return /\bAnimated\.Text\b/.test(text) || taken.some((names) => /\bText(Input)?\b/.test(names));
    });
    expect(plain).toEqual([]);
  });
});

describe("Page colors", () => {
  const looks = (["light", "dark", "sepia"] as ReaderAppearanceMode[]).flatMap((mode) =>
    [false, true].flatMap((reader) =>
      mode === "sepia" && !reader
        ? []
        : (reader ? [false, true] : [false]).map((highContrast) => ({ mode, reader, highContrast })),
    ),
  );
  const accents = Object.keys(accentColors) as AccentName[];

  it("keep text and control edges readable in every accent color and appearance", () => {
    for (const { mode, reader, highContrast } of looks)
      for (const accent of accents) {
        const theme = make_theme(accent, mode, reader, highContrast);
        const expect_contrast = (name: string, front: string, back: string, least: number) => {
          const enough = contrast(front, back) >= least;
          expect({ mode, reader, highContrast, accent, name, front, back, enough }).toMatchObject({
            enough: true,
          });
        };
        for (const surface of [theme.background, theme.surface, theme.surfaceMuted]) {
          expect_contrast("text", theme.text, surface, 4.5);
          expect_contrast("muted text", theme.mutedText, surface, 4.5);
          expect_contrast("accent text", theme.accentText, surface, 4.5);
          expect_contrast("link", theme.linkText, surface, 4.5);
        }
        expect_contrast("control edge on the page", theme.controlBorder, theme.background, 3);
        expect_contrast("control edge on a card", theme.controlBorder, theme.surface, 3);
        expect_contrast("text on the accent", theme.onAccent, theme.accent, 4.5);
        expect_contrast("switch that is off", theme.switchTrackOff, theme.surface, 3);
        expect_contrast("accent text on its tint", theme.accentText, theme.brandTint, 4.5);
        expect_contrast("large card text", theme.heroText, theme.hero, 4.5);
        expect_contrast("large card detail", theme.heroMuted, theme.hero, 4.5);
      }
  });

  it("uses navy instead of black, except for the Reader's High contrast page", () => {
    for (const reader of [false, true])
      expect(make_theme("blue", "dark", reader)).toMatchObject({
        background: "#080E24",
        surface: "#141C3D",
        text: "#F4F7FF",
        mutedText: "#B9C4E6",
        linkText: "#A9C4FF",
      });
    expect(make_theme("blue", "dark", true, true).background).toBe("#000000");
  });

  it("draws white cards without an outline on the app's pale page", () => {
    expect(make_theme("blue", "light")).toMatchObject({
      background: "#F3F6FD",
      surface: "#FFFFFF",
      cardBorder: "transparent",
      text: "#0D1530",
      mutedText: "#4A5470",
    });
  });

  it("opens the app on the same colors as its first page", () => {
    const { plugins } = JSON.parse(readFileSync(join(APP, "app.json"), "utf8")).expo;
    const [, launch] = plugins.find(
      (plugin: unknown) => Array.isArray(plugin) && plugin[0] === "expo-splash-screen",
    );
    expect(launch.backgroundColor).toBe(navigationPalettes.light.background);
    expect(launch.dark.backgroundColor).toBe(navigationPalettes.dark.background);
  });
});

describe("Document wings", () => {
  it("draw three wings in the document's two tones, hidden from screen readers and taps", async () => {
    const color = document_color("guide");
    await render(<DocumentWings color={color} width={300} />);
    expect(screen.queryByTestId("document-wings")).toBeNull();
    const wings = screen.getByTestId("document-wings", { includeHiddenElements: true });
    expect(wings.props).toMatchObject({
      accessibilityElementsHidden: true,
      importantForAccessibility: "no-hide-descendants",
      pointerEvents: "none",
    });
    const tones = wings.children.map((wing) => typeof wing !== "string" && wing.props.tintColor);
    expect(tones).toEqual([color.lightWing, color.deepWing, color.lightWing]);
  });
});

describe("Page titles at the largest text size", () => {
  it("stop growing when their longest word fills the row, so nothing is cut", async () => {
    await render_with_providers(<ScreenHeader variant="tab" title="Documents" />);
    const growth = screen.getByRole("header", { name: "Documents" }).props.maxFontSizeMultiplier;
    const { width } = Dimensions.get("window");
    expect(growth).toBeGreaterThanOrEqual(1);
    expect(0.57 * "Documents".length * type.pageTitle.fontSize * growth).toBeLessThanOrEqual(width - 40);
  });
});
