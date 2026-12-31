import { describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, screen } from "@testing-library/react-native";
import * as Speech from "expo-speech";
import { Keyboard, StyleSheet, Text } from "react-native";
import { useDocumentLibrary } from "../../src/documents/DocumentLibraryProvider";
import { AskVotic } from "../../app/assistant";
import { ask_votic, VoticAnswer } from "../../src/api/voticApi";
import { router } from "expo-router";
import { RetryableError } from "../../src/api/retryableError";
import { render_with_providers, test_document } from "../renderWithProviders";

jest.mock("expo-crypto", () => ({
  ...jest.requireActual<typeof import("expo-crypto")>("expo-crypto"),
  randomUUID: jest.requireActual<typeof import("node:crypto")>("node:crypto").randomUUID,
}));

jest.mock("../../src/api/voticApi", () => ({ ask_votic: jest.fn() }));
jest.mock("expo-speech", () => ({ speak: jest.fn(), stop: jest.fn(async () => {}) }));
const askVoticMock = jest.mocked(ask_votic);
const CONNECTION_ERROR = "Votic could not connect. Check your connection and try again.";
function QuickNotesProbe() {
  const { documents } = useDocumentLibrary();
  return (
    <Text testID="quick-notes-probe">
      {documents
        .find((document) => document.notebookKind === "quick-notes")
        ?.savedPassages?.map((passage) => passage.note)
        .join("\n") ?? ""}
    </Text>
  );
}

async function ask(question: string) {
  await fireEvent.changeText(screen.getByLabelText("Ask Votic a question"), question);
  await fireEvent.press(screen.getByRole("button", { name: "Send question" }));
}

describe("Ask Votic retry", () => {
  it("keeps a failed question and retries the same question", async () => {
    askVoticMock.mockRejectedValueOnce(new Error(CONNECTION_ERROR));
    await render_with_providers(<AskVotic />, { reduceMotion: true });
    const dismissKeyboard = jest.spyOn(Keyboard, "dismiss");
    await ask("What is ATP?");
    expect(dismissKeyboard).toHaveBeenCalled();
    expect(await screen.findByText(CONNECTION_ERROR)).toBeTruthy();
    expect(screen.getByText("What is ATP?")).toBeTruthy();

    let answer!: (value: VoticAnswer) => void;
    askVoticMock.mockReturnValueOnce(new Promise<VoticAnswer>((resolve) => (answer = resolve)));
    const original = askVoticMock.mock.calls.at(-1);
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(askVoticMock.mock.calls.at(-1)).toEqual(original);

    // While the retry is in flight it says so, and can't be pressed again.
    expect(screen.getByText("Trying again…")).toBeTruthy();
    expect(screen.getByLabelText("Votic is thinking")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again", disabled: true })).toBeTruthy();
    expect(askVoticMock).toHaveBeenLastCalledWith(
      "What is ATP?",
      undefined,
      [],
      "adaptive",
      "ask-votic",
      expect.any(String),
    );

    await act(async () =>
      answer({ answer: "ATP stores energy.", mode: "ai", sectionIndex: null, sectionTitle: null }),
    );
    expect(screen.getByText("ATP stores energy.")).toBeTruthy();
    expect(screen.queryByText(CONNECTION_ERROR)).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

it("offers Try again when the AI service failed, and asks the very same question again", async () => {
  const book = test_document("doc-book", "Field Guide", { plainText: "Focus matters. Rest helps." });
  const FAILED = "I could not answer from this document right now.";
  askVoticMock.mockClear();
  askVoticMock.mockResolvedValueOnce({
    answer: FAILED,
    mode: "built-in",
    sectionIndex: null,
    sectionTitle: null,
    retryable: true,
  });
  await render_with_providers(<AskVotic />, { documents: [book], reduceMotion: true });
  await ask("Why focus?");
  expect(await screen.findByText(/The problem is on our side/)).toBeTruthy();
  // It is a failure with a way forward, not an answer that can be listened to or reported.
  expect(screen.queryByText(FAILED)).toBeNull();
  expect(screen.queryByRole("button", { name: "Listen to answer" })).toBeNull();
  askVoticMock.mockResolvedValueOnce({
    answer: "It helps you finish.",
    mode: "document-ai",
    sectionIndex: null,
    sectionTitle: null,
  });
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("It helps you finish.")).toBeTruthy();
  expect(askVoticMock.mock.calls[1]).toEqual(askVoticMock.mock.calls[0]);
  expect(screen.getAllByText("Why focus?")).toHaveLength(1);
});

it("summarizes again after a failed summary, instead of asking the last question again", async () => {
  const book = test_document("doc-book", "Field Guide", { plainText: "Focus matters. Rest helps." });
  const reply = (answer: string) => ({
    answer,
    mode: "document-ai",
    sectionIndex: null,
    sectionTitle: null,
  });
  await render_with_providers(<AskVotic />, { documents: [book], reduceMotion: true });
  askVoticMock.mockResolvedValueOnce(reply("Real answer."));
  await ask("Why focus?");
  await screen.findByText("Real answer.");
  askVoticMock.mockRejectedValueOnce(new RetryableError(CONNECTION_ERROR));
  await fireEvent.press(screen.getByRole("button", { name: "Conversation options" }));
  await fireEvent.press(screen.getByRole("menuitem", { name: "Summarize" }));
  await screen.findByText(CONNECTION_ERROR);
  expect(screen.getByRole("button", { name: "Try again" }).props.accessibilityHint).toBe(
    "Summarizes the conversation again",
  );
  askVoticMock.mockResolvedValueOnce(reply("The short version."));
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("The short version.")).toBeTruthy();
  // The very same request, so a summary whose answer got lost is not charged twice.
  const [failed, retried] = askVoticMock.mock.calls.slice(-2);
  expect(retried).toEqual(failed);
  expect(retried?.[4]).toBe("summary");
  expect(retried?.[5]).toMatch(/^[0-9a-f-]{36}$/);
});

it("doesn't offer to summarize again when it would only fail the same way", async () => {
  const book = test_document("doc-book", "Field Guide", { plainText: "Focus matters. Rest helps." });
  await render_with_providers(<AskVotic />, { documents: [book], reduceMotion: true });
  askVoticMock.mockResolvedValueOnce({
    answer: "Real answer.",
    mode: "document-ai",
    sectionIndex: null,
    sectionTitle: null,
  });
  await ask("Why focus?");
  await screen.findByText("Real answer.");
  const LIMIT = "You've used your five Free summaries this month.";
  askVoticMock.mockRejectedValueOnce(new Error(LIMIT));
  await fireEvent.press(screen.getByRole("button", { name: "Conversation options" }));
  await fireEvent.press(screen.getByRole("menuitem", { name: "Summarize" }));
  await screen.findByText(LIMIT);
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
});

describe("Ask Votic answers", () => {
  it("puts conversation summaries and the manual quick-note editor in the header menu", async () => {
    askVoticMock.mockClear();
    const book = test_document("quick-actions", "Field Guide", { plainText: "Focus matters. Rest helps." });
    askVoticMock.mockResolvedValue({
      answer: "Focus and rest help.",
      mode: "document-ai",
      sectionIndex: 0,
      sectionTitle: null,
    });
    await render_with_providers(
      <>
        <AskVotic />
        <QuickNotesProbe />
      </>,
      { documents: [book], reduceMotion: true },
    );
    expect(screen.queryByRole("button", { name: "Summarize" })).toBeNull();
    await ask("Why does focus matter?");
    await fireEvent.press(screen.getByRole("button", { name: "Conversation options" }));
    await fireEvent.press(screen.getByRole("menuitem", { name: "Summarize" }));
    expect(askVoticMock.mock.calls.at(-1)?.[1]?.sections[0].text).toBe(
      "You: Why does focus matter?\n\nVotic: Focus and rest help.",
    );
    expect(screen.getByText("Conversation summary")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Conversation options" }));
    await fireEvent.press(screen.getByRole("menuitem", { name: "Quick notes" }));
    // The editor opens once the menu has finished closing, so iOS can show it.
    await act(async () => jest.advanceTimersByTime(400));
    expect(screen.getByLabelText("Note text").props.value).toBe("");
    await fireEvent.changeText(screen.getByLabelText("Note text"), "My personal note.");
    await fireEvent.press(screen.getByRole("button", { name: "Save note" }));
    expect(screen.queryByLabelText("Note text")).toBeNull();
    expect(screen.getByTestId("quick-notes-probe").props.children).toBe("My personal note.");
    expect(askVoticMock).toHaveBeenCalledTimes(2);
  });
  it("does not offer to save a notice that replaced a document answer", async () => {
    const book = test_document("doc-book", "Field Guide", { plainText: "Focus matters. Rest helps." });
    await render_with_providers(<AskVotic />, { documents: [book], reduceMotion: true });
    askVoticMock.mockResolvedValueOnce({
      answer: "Real answer.",
      mode: "document-ai",
      sectionIndex: null,
      sectionTitle: null,
    });
    await ask("Why focus?");
    expect(await screen.findByText("Real answer.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save to Notes" })).toBeTruthy();

    const LIMIT = "Votic's AI features have reached today's limit. Please try again tomorrow.";
    askVoticMock.mockResolvedValueOnce({
      answer: LIMIT,
      mode: "built-in",
      sectionIndex: null,
      sectionTitle: null,
    });
    await ask("Why rest?");
    expect(await screen.findByText(LIMIT)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Save to Notes" })).toHaveLength(1);
  });
});

describe("Ask Votic passage card", () => {
  it("follows a document answer with a card that plays its passage in the document", async () => {
    const guide = test_document("doc-guide", "Field_Guide.pdf", {
      sourceName: "Field_Guide.pdf",
      plainText:
        "Daily Habits\n\nSleep comes first for most people. Focus improves after a full night of rest.",
    });
    askVoticMock.mockResolvedValueOnce({
      answer: "Rest improves focus.",
      mode: "document-ai",
      sectionIndex: 0,
      sectionTitle: null,
      quote: "Focus improves after a full night of rest.",
    });
    await render_with_providers(<AskVotic />, { documents: [guide], reduceMotion: true });
    await ask("What improves focus?");
    expect(await screen.findByText("Rest improves focus.")).toBeTruthy();
    // The quoted sentence is passage 3; its part of the document is headed "Daily Habits".
    const card = screen.getByRole("button", { name: "Hear it in the document, Passage 3, Daily Habits" });
    expect(card.props.accessibilityHint).toBe("Opens this passage in the Reader and starts listening");
    // The card has the passage; the line above is only for answers that rest on none.
    expect(screen.queryByText("Searched this document")).toBeNull();
    // Under the answer, which leads.
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf("Rest improves focus.")).toBeLessThan(tree.indexOf("Hear it in the document"));
    expect(screen.queryByRole("button", { name: /at passage \d+ in Reader/ })).toBeNull();
    await fireEvent.press(card);
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/reader",
      params: { mode: "listen", autoplay: "1", passage: "2" },
    });
  });
});

describe("Ask Votic question box", () => {
  it("starts at one line and allows up to six before scrolling", async () => {
    await render_with_providers(<AskVotic />);
    expect(StyleSheet.flatten(screen.getByLabelText("Ask Votic a question").props.style)).toMatchObject({
      minHeight: 48,
      maxHeight: 168,
    });
  });
});

it("offers opt-in read aloud below an Ask answer", async () => {
  jest.mocked(Speech.speak).mockClear();
  askVoticMock.mockResolvedValueOnce({
    answer: "ATP stores energy.",
    mode: "ai",
    sectionIndex: null,
    sectionTitle: null,
  });
  await render_with_providers(<AskVotic />, { reduceMotion: true });
  await ask("What is ATP?");
  expect(Speech.speak).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Listen to answer" }));
  expect(Speech.speak).toHaveBeenCalledWith("ATP stores energy.", expect.anything());
  await fireEvent.press(screen.getByRole("button", { name: "Stop reading answer" }));
});

describe("Ask Votic about notes", () => {
  it("words its suggestions and introduction for notes, not 'this document'", async () => {
    const { searchParams } = jest.requireActual<typeof import("../mocks/expoRouter")>("../mocks/expoRouter");
    const withNote = test_document("doc-notes", "Biology", {
      savedPassages: [
        {
          id: "passage-0",
          sentenceIndex: 0,
          text: "Cells divide.",
          note: "Mitosis",
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    });
    searchParams.current = { notesDocumentId: "doc-notes" };
    await render_with_providers(<AskVotic />, { documents: [withNote], reduceMotion: true });
    expect(screen.getByText("Summarize these notes")).toBeTruthy();
    expect(screen.queryByText("Summarize this document")).toBeNull();
    expect(screen.getByText(/Ask about these notes/)).toBeTruthy();
  });
});
