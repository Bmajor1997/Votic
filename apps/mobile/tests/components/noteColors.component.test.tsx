import AsyncStorage from "@react-native-async-storage/async-storage";
import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import Notes from "../../app/(tabs)/notes";
import { NoteType, SavedPassage } from "../../src/documents/types";
import { NotesShelf } from "../../src/home/HomeWidgets";
import { NotebookCard } from "../../src/notes/components/NotebookCard";
import { contrast } from "../contrast";
import { render_with_providers, test_document } from "../renderWithProviders";

function note(id: string, text: string, extra: Partial<SavedPassage> = {}): SavedPassage {
  return {
    id,
    sentenceIndex: 0,
    text: "The source passage.",
    note: text,
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  };
}
const kinds: [string, NoteType | undefined, string][] = [
  ["Key Point", "key-point", "#FFB03A"],
  ["Question", "question", "#6FD9AC"],
  ["Definition", "definition", "#B7A6FF"],
  ["Note", undefined, ""],
];
const book = test_document("book", "Harbor Almanac", {
  sourceName: "harbor.pdf",
  savedPassages: kinds.map(([label, noteType], i) =>
    note(`n${i}`, `${label} text`, { noteType, updatedAt: 9 - i }),
  ),
});
const style = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as object) as any;
async function use_mode(appearanceMode: string) {
  await AsyncStorage.setItem("votic.mobile.theme.v1", JSON.stringify({ appearanceMode }));
}
/** The large card on the Notes screens that shows this text. */
function note_card(text: string) {
  return screen.getAllByTestId("note-card").find((card) => within(card).queryByText(text))!;
}

describe("A note's color", () => {
  it.each(["light", "dark"])(
    "follows its type, which is also in words, and stays readable, in %s mode",
    async (mode) => {
      await use_mode(mode);
      await render_with_providers(<Notes />, { documents: [book] });
      await fireEvent.press(screen.getByRole("button", { name: "Open Harbor Almanac notebook" }));
      for (const [label, , color] of kinds) {
        const card = note_card(`${label} text`);
        const surface = style(card).backgroundColor;
        expect(surface).toBe(color || (mode === "light" ? "#FFFFFF" : "#141C3D"));
        for (const words of [label, `${label} text`, /^Harbor Almanac · /])
          expect(contrast(style(within(card).getByText(words)).color, surface)).toBeGreaterThanOrEqual(4.5);
        expect(
          within(card).getByRole("button", {
            name: new RegExp(`^${label}\\. ${label} text\\. From Harbor Almanac, `),
          }),
        ).toBeTruthy();
      }
    },
  );

  it("does not depend on the document or its file type", async () => {
    await use_mode("light");
    const files = ["report.pdf", "notes.txt", "article.html", "book.epub"].map((sourceName, i) =>
      test_document(`d${i}`, `Source ${i}`, { sourceName, savedPassages: [note("n", `Thought ${i}`)] }),
    );
    await render_with_providers(
      <>
        <NotesShelf
          notes={files.map((document) => ({ document, passage: document.savedPassages![0] }))}
          on_open={() => {}}
        />
        {files.map((document) => (
          <NotebookCard key={document.id} document={document} fullWidth={false} on_press={() => {}} />
        ))}
      </>,
    );
    const cards = [...screen.getAllByTestId("note-snippet-card"), ...screen.getAllByTestId("notebook-card")];
    expect(new Set(cards.map((card) => style(card).backgroundColor))).toEqual(new Set(["#FFFFFF"]));
    expect(new Set(cards.map((card) => style(card).borderColor)).size).toBe(1);
  });

  it("is the same on Home, where the type is in words too", async () => {
    await use_mode("light");
    const open = jest.fn();
    const items = book.savedPassages!.map((passage) => ({ document: book, passage }));
    await render_with_providers(<NotesShelf notes={items} on_open={open} />);
    const cards = screen.getAllByTestId("note-snippet-card");
    kinds.forEach(([label, , color], i) => {
      expect(style(cards[i]).backgroundColor).toBe(color || "#FFFFFF");
      expect(within(cards[i]).getByText(label)).toBeTruthy();
    });
    await fireEvent.press(cards[0]);
    expect(open).toHaveBeenCalledWith(items[0]);
  });

  it("shows on the note's own page, and Quick Notes keep a neutral notebook", async () => {
    await use_mode("light");
    const quick = test_document("quick", "Quick Notes", {
      notebookKind: "quick-notes",
      savedPassages: [note("q", "What is a fathom?", { noteType: "question" })],
    });
    await render_with_providers(<Notes />, { documents: [quick] });
    expect(style(screen.getByTestId("notebook-card")).backgroundColor).toBe("#FFFFFF");
    await fireEvent.press(within(screen.getByTestId("notes-recent")).getByText("What is a fathom?"));
    expect(screen.getByText("QUESTION")).toBeTruthy();
    expect(style(screen.getByTestId("note-heading")).backgroundColor).toBe("#6FD9AC");
  });
});

describe("A note's card", () => {
  it("shows the text large, with a title of its own above and the document underneath", async () => {
    const titled = test_document("t", "", {
      sourceName: "",
      savedPassages: [note("n", "Two tides a day.", { title: "Remember this", tags: ["sea"], pinned: true })],
    });
    await render_with_providers(<Notes />, { documents: [titled, book] });
    const card = within(note_card("Two tides a day."));
    expect(style(card.getByText("Two tides a day.")).fontSize).toBeGreaterThanOrEqual(20);
    expect(card.getByText("Remember this")).toBeTruthy();
    expect(card.getByText(/^Untitled document · /)).toBeTruthy();
    expect(card.getByText("#sea")).toBeTruthy();
    expect(card.getByText("Note · Pinned")).toBeTruthy();
  });

  it("says Votic's answer on an answer saved from Ask Votic, in the list and on its page", async () => {
    const answered = test_document("a", "Harbor Almanac", {
      savedPassages: [
        note("votic-note-1-abc", "The tide comes in twice a day.", { tags: ["votic"], noteType: "note" }),
        note("passage-4", "My own thought about Votic.", { tags: ["votic"] }),
      ],
    });
    await render_with_providers(<Notes />, { documents: [answered] });
    expect(
      within(note_card("The tide comes in twice a day.")).getByText("Note · Votic’s answer"),
    ).toBeTruthy();
    expect(within(note_card("My own thought about Votic.")).queryByText(/Votic’s answer/)).toBeNull();
    // Found by those words, however the apostrophe is typed.
    await fireEvent.changeText(screen.getByLabelText("Search notes"), "votic's answer");
    await fireEvent.press(screen.getByRole("button", { name: "Open Harbor Almanac notebook" }));
    expect(screen.getAllByTestId("note-card")).toHaveLength(1);
    await fireEvent.press(
      within(screen.getByTestId("note-card")).getByText("The tide comes in twice a day."),
    );
    expect(screen.getByText("NOTE · VOTIC’S ANSWER")).toBeTruthy();
    expect(screen.getByText("VOTIC’S ANSWER")).toBeTruthy();
    expect(screen.queryByText("YOUR NOTE")).toBeNull();
  });

  it("has three recent notes above the notebooks, and the rest one tap away", async () => {
    const many = test_document("m", "Many", {
      savedPassages: [1, 2, 3, 4, 5].map((n) => note(`n${n}`, `Thought ${n}`, { updatedAt: 10 - n })),
    });
    await render_with_providers(<Notes />, { documents: [many] });
    expect(screen.getAllByTestId("note-card")).toHaveLength(3);
    await fireEvent.press(screen.getByRole("button", { name: "Show more recent notes" }));
    expect(screen.getAllByTestId("note-card")).toHaveLength(5);
    await fireEvent.press(screen.getByRole("button", { name: "Show fewer recent notes" }));
    expect(screen.getAllByTestId("note-card")).toHaveLength(3);
  });

  it("speaks the first words of a very long note, not all of it", async () => {
    const long = test_document("l", "Long", { savedPassages: [note("n", "word ".repeat(2000))] });
    await render_with_providers(<Notes />, { documents: [long] });
    const label = screen.getByRole("button", { name: /^Note\. word .*…\. From Long, / }).props
      .accessibilityLabel;
    expect(label.length).toBeLessThan(300);
  });
});
