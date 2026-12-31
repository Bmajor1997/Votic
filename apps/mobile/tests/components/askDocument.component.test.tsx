import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { DeviceEventEmitter, Platform, Pressable, StyleSheet, Text, TextStyle } from "react-native";
import { AskVotic } from "../../app/assistant";
import { ask_votic } from "../../src/api/voticApi";
import { document_color } from "../../src/design/documentColors";
import { useDocumentLibrary } from "../../src/documents/DocumentLibraryProvider";
import { render_with_providers, test_document } from "../renderWithProviders";

jest.mock("../../src/api/voticApi", () => ({ ask_votic: jest.fn() }));
const asked = jest.mocked(ask_votic);

const tides = test_document("doc-tides", "Tides", { plainText: "High tide is at noon.", lastOpenedAt: 20 });
const boats = test_document("doc-boats", "Boats", { plainText: "Boats leave at dawn.", lastOpenedAt: 10 });
const garden = test_document("doc-garden", "Garden", { lastOpenedAt: 5 });
const documents = [garden, boats, tides];

/** Shows what the library holds, and opens a document as the Documents page would. */
function Library() {
  const { documents, activeDocument, open_document } = useDocumentLibrary();
  return (
    <>
      <Text testID="opened">{activeDocument?.id ?? "none"}</Text>
      <Text testID="dates">{documents.map((document) => document.lastOpenedAt).join(",")}</Text>
      <Pressable accessibilityRole="button" onPress={() => open_document("doc-boats")}>
        <Text>Open Boats</Text>
      </Pressable>
    </>
  );
}
const show = (library: typeof documents) =>
  render_with_providers(
    <>
      <AskVotic embedded />
      <Library />
    </>,
    { documents: library, reduceMotion: true },
  );
const press = (name: string | RegExp, role: "button" | "radio" = "button") =>
  fireEvent.press(screen.getByRole(role, { name }));
async function ask(question: string, answer: string) {
  asked.mockResolvedValueOnce({ answer, mode: "document-ai", sectionIndex: null, sectionTitle: null });
  await fireEvent.changeText(screen.getByLabelText("Ask Votic a question"), question);
  await press("Send question");
  await screen.findByLabelText(answer);
}
const header_color = () =>
  StyleSheet.flatten(screen.getByTestId("ask-header").props.style as object) as { backgroundColor: string };

beforeEach(() => {
  asked.mockReset();
});

describe("which document Ask Votic asks about", () => {
  it("is named in the header, in its own color, and starts with the one opened last", async () => {
    await show(documents);
    expect(screen.getByRole("header", { name: "Asking about Tides" })).toBeTruthy();
    expect(header_color().backgroundColor).toBe(document_color("doc-tides").main);
    await ask("When?", "At noon.");
    expect(asked.mock.calls[0][1]).toMatchObject({ title: "Tides" });
    // The line for an answer without a passage keeps its words.
    expect(screen.getByText("Searched this document")).toBeTruthy();
  });

  it("can be changed without opening the document or moving its place", async () => {
    await show(documents);
    const before = screen.getByTestId("opened").props.children;
    const dates = screen.getByTestId("dates").props.children;
    await press("Change document");
    expect(screen.getByRole("radio", { name: /^Tides\./, checked: true })).toBeTruthy();
    await press(/^Boats\./, "radio");
    expect(screen.getByRole("header", { name: "Asking about Boats" })).toBeTruthy();
    expect(header_color().backgroundColor).toBe(document_color("doc-boats").main);
    await ask("When?", "At dawn.");
    expect(asked.mock.calls[0][1]).toMatchObject({ title: "Boats" });
    expect(screen.getByTestId("opened").props.children).toBe(before);
    expect(screen.getByTestId("dates").props.children).toBe(dates);
  });

  it("follows a document opened later, and forgets the one picked before", async () => {
    await show(documents);
    await press("Change document");
    await press(/^Tides\./, "radio");
    await press("Open Boats");
    expect(screen.getByRole("header", { name: "Asking about Boats" })).toBeTruthy();
  });

  it("can be help with Votic, which sends no document", async () => {
    await show(documents);
    await press("Change document");
    await press(/^Using Votic\./, "radio");
    expect(screen.getByRole("header", { name: "Asking about Using Votic" })).toBeTruthy();
    expect(screen.queryByText("Summarize this document")).toBeNull();
    await ask("How do I add a document?", "Tap Add.");
    expect(asked.mock.calls[0][1]).toBeUndefined();
    expect(screen.getByText("Votic help")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save to Notes" })).toBeNull();
  });
});

it("is useful with no documents: it offers to add one, and answers questions about Votic", async () => {
  await show([]);
  await waitFor(() => expect(screen.getByRole("button", { name: "Add a document" })).toBeTruthy());
  expect(screen.queryByRole("button", { name: "Change document" })).toBeNull();
  expect(screen.getByText(/Add a document, and you can ask anything about it/)).toBeTruthy();
  await press("How do I add a document?");
  expect(screen.getByLabelText("Ask Votic a question").props.value).toBe("How do I add a document?");
  await press("Add a document");
  expect(router.navigate).toHaveBeenCalledWith("/documents");
});

it("shows a short first sentence large, and never cuts or enlarges a long one", async () => {
  await show(documents);
  const size = (node: { props: Record<string, unknown> }) =>
    (StyleSheet.flatten(node.props.style as TextStyle) as TextStyle).fontSize!;
  const answer = "High tide is at noon.\n\nIt comes back about twelve hours later.";
  await ask("When?", answer);
  const whole = screen.getByLabelText(answer);
  const lead = within(whole).getByText("High tide is at noon.", { normalizer: (text) => text.trim() });
  expect(size(lead)).toBeGreaterThan(size(whole));
  expect(whole).toHaveTextContent(answer, { normalizer: (text) => text });
  const long = `${"The tide moves the water in the harbor ".repeat(4)}twice a day.\n\nMore follows.`;
  await ask("Why?", long);
  expect(screen.getByLabelText(long).props.children).toBe(long);
});

it("keeps the conversation when an answer's passage is opened in the Reader", async () => {
  await show(documents);
  await press("Change document");
  await press(/^Garden\./, "radio");
  asked.mockResolvedValueOnce({
    answer: "At dawn.",
    mode: "document-ai",
    sectionIndex: 0,
    sectionTitle: null,
    quote: "Garden opening sentence.",
  });
  await fireEvent.changeText(screen.getByLabelText("Ask Votic a question"), "When?");
  await press("Send question");
  await fireEvent.press(await screen.findByRole("button", { name: "Hear it in the document, Passage 1" }));
  expect(screen.getByTestId("opened").props.children).toBe("doc-garden");
  expect(screen.getByRole("header", { name: "Asking about Garden" })).toBeTruthy();
  expect(screen.getByLabelText("At dawn.")).toBeTruthy();
});

describe("typing a question on Android", () => {
  it("makes room for the keyboard once, even though the tab bar hides at the same time", async () => {
    const system = jest.replaceProperty(Platform, "OS", "android");
    await show(documents);
    const box = () => screen.getByTestId("ask-keyboard-space");
    const style = () => StyleSheet.flatten(box().props.style);
    /** Android reports the size the box was given, and Votic's answer to that may change the size again. */
    const laid_out = async (available: number) => {
      const { height } = style();
      const layout = { x: 0, y: 24, width: 400, height: typeof height === "number" ? height : available };
      await act(async () => void (await box().props.onLayout({ nativeEvent: { layout }, persist() {} })));
    };
    await laid_out(700);
    await act(async () => {
      const keyboard = { screenX: 0, screenY: 500, width: 400, height: 300 };
      DeviceEventEmitter.emit("keyboardDidShow", {
        duration: 0,
        easing: "keyboard",
        endCoordinates: keyboard,
      });
    });
    // The tab bar has gone, so there is more room than before.
    const sizes = [];
    for (let time = 0; time < 12; time += 1) {
      await laid_out(776);
      sizes.push(JSON.stringify([style().height, style().paddingBottom]));
    }
    // Its bottom edge meets the top of the keyboard: 24 + 776 - 300 = 500.
    expect(new Set(sizes)).toEqual(new Set([JSON.stringify([undefined, 300])]));
    system.restore();
  });
});
