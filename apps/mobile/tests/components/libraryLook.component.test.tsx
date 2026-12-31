import AsyncStorage from "@react-native-async-storage/async-storage";
import { describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import Documents from "../../app/(tabs)/documents";
import { document_color, documentColors, DOCUMENT_INK } from "../../src/design/documentColors";
import { save_collections } from "../../src/documents/documentStorage";
import { useDocumentLibrary } from "../../src/documents/DocumentLibraryProvider";
import { library_view_key } from "../../src/documents/useLibraryView";
import { contrast } from "../contrast";
import { router } from "../mocks/expoRouter";
import { render_with_providers, test_document } from "../renderWithProviders";

// The Reader grows out of the tapped card using on-screen measurements, which tests don't have.
jest.mock("../../src/documents/useDocumentImport", () => ({
  ...jest.requireActual<typeof import("../../src/documents/useDocumentImport")>(
    "../../src/documents/useDocumentImport",
  ),
  open_from: (_source: unknown, _transition: unknown, params: Record<string, string>) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("../mocks/expoRouter").router.push({ pathname: "/reader", params });
  },
}));

const almanac = test_document("almanac", "The Harbor Almanac", {
  sourceName: "almanac.pdf",
  progress: 0.38,
  collection: "Sea",
  lastOpenedAt: 9,
});
const bus = test_document("bus", "City Bus Guide", { sourceName: "bus.docx" });
const long = test_document(
  "long",
  "The Complete and Unabridged History of the Incomprehensibilities of Harbor Life",
);
const untitled = test_document("none", "", { plainText: "Words without a title." });

const press = (name: string | RegExp, role: "button" | "radio" = "button") =>
  fireEvent.press(screen.getByRole(role, { name }));
const style_of = (id: string, at = 0) => StyleSheet.flatten(screen.getAllByTestId(id)[at].props.style);

/** Runs a check at a phone text size, then puts the size back. */
async function at_text_size(fontScale: number, check: () => Promise<void>) {
  const window = Dimensions.get("window");
  const full = Dimensions.get("screen");
  try {
    await act(async () => Dimensions.set({ window: { ...window, width: 390, fontScale }, screen: full }));
    await check();
  } finally {
    await act(async () => Dimensions.set({ window, screen: full }));
  }
}

describe("Documents in document colors", () => {
  it("shows each document as a wide card in its own color that plays or opens", async () => {
    await render_with_providers(<Documents />, { documents: [almanac, bus] });
    expect(style_of("document-list-row").backgroundColor).toBe(document_color("almanac").main);
    expect(style_of("document-list-row", 1).backgroundColor).toBe(document_color("bus").main);
    expect(screen.getByText(/^38% heard, \d+ min left$/)).toBeTruthy();
    expect(screen.getByText("PDF · Sea")).toBeTruthy();
    const play = screen.getByRole("button", { name: "Listen to City Bus Guide" });
    const size = StyleSheet.flatten(play.props.style);
    expect(Math.min(Number(size.width), Number(size.height))).toBeGreaterThanOrEqual(48);
    await fireEvent.press(play);
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: "/reader",
      params: { mode: "listen", autoplay: "1" },
    });
  });

  it("keeps the grid as a choice and remembers it", async () => {
    await render_with_providers(<Documents />, { documents: [almanac, bus] });
    await press("Sort and filter");
    await press("Grid, Grid view", "radio");
    await press("Show 2 documents");
    expect(screen.getAllByTestId("document-grid-card")).toHaveLength(2);
    expect(style_of("document-grid-card").backgroundColor).toBe(document_color("almanac").main);
    await press("More options for City Bus Guide");
    expect(screen.getByRole("button", { name: "Rename" })).toBeTruthy();
    await waitFor(async () => expect(await AsyncStorage.getItem(library_view_key("test-user"))).toBe("grid"));
  });

  it("says in words which filters are on and clears them", async () => {
    await save_collections(["Sea"], "test-user");
    await render_with_providers(<Documents />, { documents: [almanac, bus] });
    expect(screen.queryByText(/^Showing/)).toBeNull();
    await press("Sort and filter");
    await press("PDF filter", "radio");
    await press("Sea", "radio");
    await press("Show 1 document");
    expect(screen.getByText("Showing 1 PDF in Sea")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open City Bus Guide" })).toBeNull();
    expect(screen.getByRole("button", { name: "Sort and filter, 2 active" })).toBeTruthy();
    await press("Clear filters");
    expect(screen.getByRole("button", { name: "Open City Bus Guide" })).toBeTruthy();
    expect(screen.queryByText(/^Showing/)).toBeNull();
  });

  it("makes a collection in an empty library without hiding the first document added", async () => {
    let library!: ReturnType<typeof useDocumentLibrary>;
    function WithLibrary() {
      library = useDocumentLibrary();
      return <Documents />;
    }
    await render_with_providers(<WithLibrary />);
    await press("New collection");
    await fireEvent.changeText(screen.getByLabelText("Collection name"), "Sea");
    await press("Save collection");
    expect(screen.getByText(/Your collections: Sea\.$/)).toBeTruthy();
    await act(async () => {
      library.add_text_document("First tide.txt", "The tide comes in.");
    });
    expect(screen.getByRole("button", { name: "Open First tide" })).toBeTruthy();
    await press("Sort and filter");
    expect(screen.getByRole("radio", { name: "Sea", checked: false })).toBeTruthy();
  });

  it("never cuts a long or missing title, at the largest text size", async () => {
    await at_text_size(3.1, async () => {
      await render_with_providers(<Documents />, { documents: [long, untitled] });
      const title = screen.getByText(long.title);
      expect(title.props.numberOfLines).toBeUndefined();
      expect(style_of("document-list-row").height).toBeUndefined();
      // The longest word still fits beside the menu and the play button.
      const { fontSize } = StyleSheet.flatten(title.props.style);
      expect(
        "Incomprehensibilities".length * 0.6 * fontSize * title.props.maxFontSizeMultiplier,
      ).toBeLessThan(390 - 100);
      await press("More options for Untitled document");
      expect(screen.getByRole("button", { name: "Rename" })).toBeTruthy();
    });
  });

  it("draws the words, the icons and the play button in colors that are easy to see", () => {
    for (const color of documentColors)
      for (const background of [color.main, color.lightWing, color.deepWing])
        expect(contrast(DOCUMENT_INK, background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#FFFFFF", DOCUMENT_INK)).toBeGreaterThanOrEqual(4.5);
  });
});
