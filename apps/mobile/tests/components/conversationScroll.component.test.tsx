import { beforeEach, expect, it, jest } from "@jest/globals";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { ScrollView, StyleSheet, TextStyle } from "react-native";
import { AskVotic } from "../../app/assistant";
import { ask_votic } from "../../src/api/voticApi";
import { render_with_providers, test_document } from "../renderWithProviders";

jest.mock("expo-crypto", () => ({
  ...jest.requireActual<typeof import("expo-crypto")>("expo-crypto"),
  randomUUID: jest.requireActual<typeof import("node:crypto")>("node:crypto").randomUUID,
}));
jest.mock("../../src/api/voticApi", () => ({ ask_votic: jest.fn() }));
jest.mock("expo-speech", () => ({ speak: jest.fn(), stop: jest.fn(async () => {}) }));

const VIEWPORT = 600;
const book = test_document("doc-book", "Field Guide", { plainText: "Focus matters. Rest helps." });
const scrolls: number[] = [];
let ends = 0;
beforeEach(() => {
  scrolls.length = 0;
  ends = 0;
  const view = ScrollView.prototype as unknown as { scrollTo: unknown; scrollToEnd: unknown };
  view.scrollTo = ({ y }: { y: number }) => scrolls.push(y);
  view.scrollToEnd = () => (ends += 1);
});

function reply(answer: string) {
  return { answer, mode: "document-ai", sectionIndex: null, sectionTitle: null };
}
async function send(question: string) {
  await fireEvent.changeText(screen.getByLabelText("Ask Votic a question"), question);
  await fireEvent.press(screen.getByRole("button", { name: "Send question" }));
}
/** What the phone reports after it has laid out the newest question and its answer. */
async function lay_out(y: number, height = VIEWPORT) {
  await fireEvent(screen.getByTestId("latest-turn"), "layout", {
    nativeEvent: { layout: { x: 0, y, width: 360, height } },
  });
}
async function grow_content(height: number) {
  await act(async () => screen.getByTestId("ask-conversation").props.onContentSizeChange(360, height));
}
async function scroll_by_hand(y: number) {
  const view = screen.getByTestId("ask-conversation");
  await fireEvent(view, "scrollBeginDrag", { nativeEvent: { contentOffset: { x: 0, y } } });
  await fireEvent.scroll(view, {
    nativeEvent: { contentOffset: { x: 0, y }, layoutMeasurement: { width: 360, height: VIEWPORT } },
  });
}
async function open_with_answer() {
  jest.mocked(ask_votic).mockResolvedValueOnce(reply("First answer."));
  await render_with_providers(<AskVotic />, { documents: [book], reduceMotion: true });
  await fireEvent(screen.getByTestId("ask-conversation"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 360, height: VIEWPORT } },
  });
  await send("First question?");
  await screen.findByText("First answer.");
  await lay_out(20);
}

it("holds still while an answer grows, with its question at the top", async () => {
  await open_with_answer();
  expect(scrolls).toEqual([0]);
  await grow_content(900);
  await grow_content(1400);
  await lay_out(20, 1400);
  expect(scrolls).toEqual([0]);
  expect(ends).toBe(0);
});

it("moves a new question to the top once, with room below it for a short answer", async () => {
  await open_with_answer();
  jest.mocked(ask_votic).mockResolvedValueOnce(reply("Second answer."));
  await send("Second question?");
  await lay_out(1400);
  await screen.findByText("Second answer.");
  await lay_out(1400, 700);
  await grow_content(2200);
  expect(scrolls).toEqual([0, 1400]);
  expect(ends).toBe(0);
  expect(StyleSheet.flatten(screen.getByTestId("latest-turn").props.style).minHeight).toBe(VIEWPORT);
});

/** The keyboard closes: the phone moves the content first, then lays out the taller conversation. */
async function close_keyboard(clamped: number, height: number) {
  const view = screen.getByTestId("ask-conversation");
  const size = { width: 360, height };
  await fireEvent.scroll(view, {
    nativeEvent: { contentOffset: { x: 0, y: clamped }, layoutMeasurement: size },
  });
  await fireEvent(view, "layout", { nativeEvent: { layout: { x: 0, y: 0, ...size } } });
  await lay_out(1400, height);
}

it("keeps the question at the top when the keyboard closes after it was sent", async () => {
  await open_with_answer();
  let finish!: (value: ReturnType<typeof reply>) => void;
  jest.mocked(ask_votic).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  await send("Second question?");
  await lay_out(1400);
  await fireEvent.scroll(screen.getByTestId("ask-conversation"), {
    nativeEvent: { contentOffset: { x: 0, y: 1400 }, layoutMeasurement: { width: 360, height: VIEWPORT } },
  });
  await close_keyboard(1100, 900);
  expect(scrolls).toEqual([0, 1400, 1400]);
  await act(async () => finish(reply("Second answer.")));
  expect(screen.queryByRole("button", { name: "New answer" })).toBeNull();
});

it("doesn't pull back someone who scrolled up before the keyboard closed", async () => {
  await open_with_answer();
  jest.mocked(ask_votic).mockResolvedValueOnce(reply("Second answer."));
  await send("Second question?");
  await lay_out(1400);
  await scroll_by_hand(300);
  await close_keyboard(300, 900);
  expect(scrolls).toEqual([0, 1400]);
});

it("counts scrolling by a screen reader, which reports no drag, as reading an earlier answer", async () => {
  await open_with_answer();
  let finish!: (value: ReturnType<typeof reply>) => void;
  jest.mocked(ask_votic).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  await send("Second question?");
  await lay_out(1400);
  const layoutMeasurement = { width: 360, height: VIEWPORT };
  for (const y of [1400, 300])
    await fireEvent.scroll(screen.getByTestId("ask-conversation"), {
      nativeEvent: { contentOffset: { x: 0, y }, layoutMeasurement },
    });
  await act(async () => finish(reply("Second answer.")));
  expect(screen.getByRole("button", { name: "New answer" })).toBeTruthy();
});

it("brings a new question into view after a failed summary, even for someone who had scrolled up", async () => {
  await open_with_answer();
  jest.mocked(ask_votic).mockRejectedValueOnce(new Error("Summary failed."));
  await fireEvent.press(screen.getByRole("button", { name: "Conversation options" }));
  await fireEvent.press(screen.getByRole("menuitem", { name: "Summarize" }));
  await screen.findByText("Summary failed.");
  await lay_out(1400);
  await scroll_by_hand(300);
  expect(scrolls).toEqual([0, 1400]);
  jest.mocked(ask_votic).mockResolvedValueOnce(reply("Second answer."));
  await send("Second question?");
  await lay_out(1400);
  expect(scrolls).toEqual([0, 1400, 1400]);
});

it("follows the latest question when something above it goes away, unless the person scrolled", async () => {
  await open_with_answer();
  jest.mocked(ask_votic).mockResolvedValueOnce(reply("Second answer."));
  await send("Second question?");
  await lay_out(1400);
  await lay_out(1100);
  expect(scrolls).toEqual([0, 1400, 1100]);
  await scroll_by_hand(300);
  await lay_out(900);
  expect(scrolls).toEqual([0, 1400, 1100]);
});

it("leaves someone who is reading an earlier answer where they are, and offers the new one", async () => {
  await open_with_answer();
  let finish!: (value: ReturnType<typeof reply>) => void;
  jest.mocked(ask_votic).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  await send("Second question?");
  await lay_out(1400);
  await scroll_by_hand(300);
  expect(screen.queryByRole("button", { name: "New answer" })).toBeNull();
  await act(async () => finish(reply("Second answer.")));
  expect(scrolls).toEqual([0, 1400]);
  await fireEvent.press(screen.getByRole("button", { name: "New answer" }));
  expect(scrolls).toEqual([0, 1400, 1400]);
  expect(screen.queryByRole("button", { name: "New answer" })).toBeNull();
});

it("shows questions and answers at the size chosen for reading", async () => {
  jest.mocked(ask_votic).mockResolvedValueOnce(reply("First answer.\n\nAnd its detail."));
  await AsyncStorage.setItem(
    "votic.mobile.accessibility.v1",
    JSON.stringify({ reduceMotion: true, textSize: "extra-large" }),
  );
  await render_with_providers(<AskVotic />, { documents: [book] });
  await send("First question?");
  const size = (node: { props: Record<string, unknown> }) =>
    (StyleSheet.flatten(node.props.style as TextStyle) as TextStyle).fontSize;
  expect(size(await screen.findByText("First question?"))).toBe(25);
  expect(size(await screen.findByLabelText("First answer.\n\nAnd its detail."))).toBe(25);
  // The short first sentence is larger than the rest at every size.
  expect(size(screen.getByText("First answer.", { exact: true, normalizer: (text) => text.trim() }))).toBe(
    29,
  );
});
