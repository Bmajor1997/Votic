import AsyncStorage from "@react-native-async-storage/async-storage";
import { describe, expect, it } from "@jest/globals";
import { render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import ImportWeb from "../../app/import-web";
import NoteDrafts from "../../app/note-drafts";
import Recap from "../../app/recap";
import RecentlyDeleted from "../../app/recently-deleted";
import { DocumentCover } from "../../src/components/DocumentCover";
import { VoticLogo } from "../../src/components/VoticLogo";
import { DOCUMENT_INK, document_color } from "../../src/design/documentColors";
import { AccessibilityProvider } from "../../src/accessibility/AccessibilityProvider";
import { ThemeProvider } from "../../src/theme/ThemeProvider";
import { contrast } from "../contrast";
import { render_with_providers, test_document } from "../renderWithProviders";

const style = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as object) as any;
const hidden = { includeHiddenElements: true };
async function use_mode(appearanceMode: string) {
  await AsyncStorage.setItem("votic.mobile.theme.v1", JSON.stringify({ appearanceMode }));
}

describe("The logo's wings in the Reader's Ask bar", () => {
  it("show faintly before anything is read, and fill in with the reading", async () => {
    const view = await render(
      <AccessibilityProvider>
        <ThemeProvider>
          <VoticLogo compact markOnly progress={0} />
        </ThemeProvider>
      </AccessibilityProvider>,
    );
    const empty = screen.getByTestId("empty-wings", hidden).props.tintColor;
    // Visible on the white circle, but clearly fainter than the full blue.
    expect(contrast(empty, "#FFFFFF")).toBeGreaterThan(1.4);
    expect(contrast("#2563EB", empty)).toBeGreaterThan(2.5);
    const widths = () => screen.getAllByTestId("filled-wing", hidden).map((wing) => style(wing).width);
    expect(widths()).toEqual([0, 0, 0]);
    await view.rerender(
      <AccessibilityProvider>
        <ThemeProvider>
          <VoticLogo compact markOnly progress={0.5} />
        </ThemeProvider>
      </AccessibilityProvider>,
    );
    const [first, second, third] = widths();
    expect(first).toBeGreaterThan(second);
    expect(second).toBeGreaterThan(0);
    expect(third).toBe(0);
    expect(screen.getByTestId("empty-wings", hidden)).toBeTruthy();
  });
});

describe("A document's small cover", () => {
  it("has the document's own color, whatever its file type, and is skipped by screen readers", async () => {
    const documents = ["a.pdf", "b.docx", "c.epub"].map((sourceName, i) =>
      test_document(`d${i}`, "Title", { sourceName }),
    );
    await render(
      <ThemeProvider>
        {documents.map((document) => (
          <DocumentCover key={document.id} document={document} />
        ))}
      </ThemeProvider>,
    );
    expect(screen.queryAllByTestId("document-cover")).toHaveLength(0);
    screen.getAllByTestId("document-cover", hidden).forEach((cover, i) => {
      expect(style(cover).backgroundColor).toBe(document_color(documents[i].id).main);
      const letters = within(cover).getByText(["PDF", "DOCX", "EPUB"][i], hidden);
      expect(contrast(style(letters).color, style(cover).backgroundColor)).toBeGreaterThanOrEqual(4.5);
    });
  });
  it("is neutral for Quick Notes, which belongs to no document", async () => {
    await use_mode("light");
    await render(
      <ThemeProvider>
        <DocumentCover document={test_document("q", "Quick Notes", { notebookKind: "quick-notes" })} />
      </ThemeProvider>,
    );
    expect(style(screen.getByTestId("document-cover", hidden)).backgroundColor).toBe("#E6ECF9");
    expect(screen.queryByTestId("document-wings", hidden)).toBeNull();
  });
});

describe("The weekly recap", () => {
  it("shows the document to go on with in its own color", async () => {
    await use_mode("dark");
    const book = test_document("book", "Harbor Almanac", { progress: 0.4 });
    await render_with_providers(<Recap />, { documents: [book] });
    const card = await screen.findByTestId("recap-document");
    expect(style(card).backgroundColor).toBe(document_color("book").main);
    for (const words of ["KEEP GOING", "Harbor Almanac", /^About .* remaining$/])
      expect(style(within(card).getByText(words)).color).toBe(DOCUMENT_INK);
    expect(within(card).getByRole("button", { name: "Continue Harbor Almanac" })).toBeTruthy();
  });
});

describe("Pages with nothing on them yet", () => {
  it("say so under a heading, like every other empty page", async () => {
    await render_with_providers(<NoteDrafts />, { documents: [] });
    expect(await screen.findByRole("header", { name: "No unfinished notes" })).toBeTruthy();
    await screen.unmount();
    await render_with_providers(<RecentlyDeleted />, { documents: [] });
    expect(await screen.findByRole("header", { name: "No recently deleted items" })).toBeTruthy();
    await screen.unmount();
    // Something to restore takes the message's place.
    const gone = test_document("gone", "Old report", { deletedAt: Date.now() });
    await render_with_providers(<RecentlyDeleted />, { documents: [gone] });
    expect(await screen.findByRole("button", { name: "Restore Old report" })).toBeTruthy();
    expect(screen.queryByRole("header", { name: "No recently deleted items" })).toBeNull();
  });
  it("name the import button as a button that waits for a link", async () => {
    await render_with_providers(<ImportWeb />, { documents: [] });
    expect(screen.getByRole("button", { name: "Import and clean", disabled: true })).toBeTruthy();
  });
});
