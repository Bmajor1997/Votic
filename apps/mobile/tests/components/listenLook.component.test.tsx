import AsyncStorage from "@react-native-async-storage/async-storage";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Speech from "expo-speech";
import { Animated, ScrollView, StyleSheet } from "react-native";
import { ask_votic } from "../../src/api/voticApi";
import Reader from "../../app/reader";
import { document_color } from "../../src/design/documentColors";
import { useDocumentLibrary } from "../../src/documents/DocumentLibraryProvider";
import { searchParams } from "../mocks/expoRouter";
import { render_with_providers, test_document } from "../renderWithProviders";

jest.mock("../../src/api/voticApi", () => ({
  ...jest.requireActual<typeof import("../../src/api/voticApi")>("../../src/api/voticApi"),
  ask_votic: jest.fn(),
}));
jest.mock("expo-speech", () => ({
  speak: jest.fn(),
  stop: jest.fn(async () => {}),
  getAvailableVoicesAsync: jest.fn(async () => []),
}));
const speak = jest.mocked(Speech.speak);
const THEME = "votic.mobile.theme.v1";
const ACCESS = "votic.mobile.accessibility.v1";

function OpenedReader() {
  const { activeDocument } = useDocumentLibrary();
  return activeDocument ? <Reader /> : null;
}
const book = test_document("doc-listen", "Field Guide", {
  plainText: Array.from({ length: 6 }, (_, at) => `Sentence number ${at + 1}.`).join(" "),
});
const color = document_color(book.id).main;
const style = (node: { props: Record<string, any> }) => StyleSheet.flatten(node.props.style) ?? {};
/** The color behind the whole Reader. */
const page_color = () =>
  style(screen.getByTestId("reader-surface").children[0] as unknown as { props: Record<string, any> })
    .backgroundColor;
const spoken_word = () => style(screen.getAllByText("Sentence", { exact: true })[0]);

async function open(mode: "read" | "listen", theme = {}, access: Record<string, unknown> = {}) {
  searchParams.current = { mode };
  await AsyncStorage.setItem(THEME, JSON.stringify(theme));
  await AsyncStorage.setItem(ACCESS, JSON.stringify({ reduceMotion: true, ...access }));
  await render_with_providers(<OpenedReader />, { documents: [book] });
  await screen.findByTestId("reader-surface");
}
const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
const layout = (y: number, height: number) => ({
  nativeEvent: { layout: { x: 0, y, width: 390, height } },
});
/** Each sentence 200 points tall in a page of 300, as a phone would report. */
async function lay_out() {
  await fireEvent(screen.getByTestId("reader-scroll"), "layout", layout(0, 300));
  for (const [at, sentence] of screen.getByTestId("reader-document").children.entries())
    if (typeof sentence !== "string") await fireEvent(sentence, "layout", layout(at * 200, 200));
  await act(async () => jest.advanceTimersByTime(50));
}

beforeEach(() => {
  speak.mockReset();
});

describe("the Listen page's color", () => {
  it("is the document's when no Reader page color was ever chosen", async () => {
    await open("listen", { appearanceMode: "dark" });
    expect(page_color()).toBe(color);
    expect(spoken_word()).toMatchObject({ backgroundColor: "#0D1530", color: "#FFFFFF" });
  });
  it("stays the one the person chose", async () => {
    await open("listen", { readerAppearanceMode: "sepia" });
    expect(page_color()).toBe("#F4ECD8");
    expect(style(screen.getByTestId("reader-color-header", { includeHiddenElements: true }))).toMatchObject({
      backgroundColor: color,
    });
  });
  it("and all decoration are off with High contrast", async () => {
    await open("listen", {}, { highContrast: true });
    expect(page_color()).toBe("#FFFFFF");
    expect(screen.queryByTestId("document-wings", { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId("reader-color-header", { includeHiddenElements: true })).toBeNull();
  });
  it("can be chosen again as Document color, and is saved", async () => {
    await open("listen", { readerAppearanceMode: "light" });
    await press("Expand listening controls");
    await press("Color");
    expect(screen.getByRole("radio", { name: "Light", checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Document color" }));
    expect(screen.getByRole("radio", { name: "Document color", checked: true })).toBeTruthy();
    expect(page_color()).toBe(color);
    await waitFor(async () =>
      expect(JSON.parse((await AsyncStorage.getItem(THEME)) || "{}").readerAppearanceMode).toBeNull(),
    );
  });
  it("is only in the header while reading", async () => {
    await open("read");
    expect(page_color()).toBe("#FFFFFF");
    expect(style(screen.getByTestId("reader-color-header", { includeHiddenElements: true }))).toMatchObject({
      backgroundColor: color,
    });
    expect(screen.queryByTestId("document-wings", { includeHiddenElements: true })).toBeNull();
  });
});

describe("the spoken sentence", () => {
  it("is the largest, and the ones around it are smaller and softer", async () => {
    await open("listen");
    const [spoken, next] = screen.getByTestId("reader-document").children as unknown as {
      props: Record<string, any>;
    }[];
    expect(style(spoken).fontSize).toBeGreaterThan(style(next).fontSize * 1.5);
    expect(style(next).color).not.toBe(style(spoken).color);
  });
  it("has no marked word when only the sentence is highlighted, and nothing is highlighted when it is off", async () => {
    await open("listen", {}, { highlightMode: "sentence" });
    const sentences = () =>
      screen.getByTestId("reader-document").children as unknown as { props: Record<string, any> }[];
    expect(spoken_word().backgroundColor).toBeUndefined();
    expect(style(sentences()[0]).fontWeight).toBe("700");
    await press("Expand listening controls");
    await press("Focus");
    await fireEvent.press(screen.getByRole("radio", { name: "Off" }));
    expect(spoken_word().backgroundColor).toBeUndefined();
    expect(style(sentences()[0]).fontWeight).toBe("400");
    expect(style(sentences()[1]).color).toBe(style(sentences()[0]).color);
  });
  it("changes to the one that is tapped, and keeps speaking from there", async () => {
    await open("listen");
    await press("Play");
    await waitFor(() => expect(speak).toHaveBeenCalled());
    await fireEvent.press(screen.getByText("Sentence number 4."));
    await waitFor(() => expect(speak.mock.calls.at(-1)?.[0]).toBe("Sentence number 4."));
    // While it is paused, a tap moves the place without starting to speak.
    await press("Pause");
    speak.mockClear();
    await fireEvent.press(screen.getByText("Sentence number 2."));
    const second = screen.getByTestId("reader-document").children[1];
    expect(style(second as unknown as { props: Record<string, any> }).fontWeight).toBe("700");
    expect(speak).not.toHaveBeenCalled();
  });
  it("can be scrolled away from and come back to while Votic keeps speaking", async () => {
    await open("listen");
    await lay_out();
    await press("Play");
    await waitFor(() => expect(speak).toHaveBeenCalled());
    const page = screen.getByTestId("reader-scroll");
    const at = {
      nativeEvent: { contentOffset: { x: 0, y: 700 }, layoutMeasurement: { width: 390, height: 300 } },
    };
    await fireEvent(page, "scrollBeginDrag", at);
    await fireEvent.scroll(page, at);
    await fireEvent(page, "scrollEndDrag", at);
    const scroll = jest.spyOn(ScrollView.prototype, "scrollTo");
    scroll.mockClear();
    await act(async () => (speak.mock.calls.at(-1)?.[1] as Speech.SpeechOptions).onDone?.());
    expect(scroll).not.toHaveBeenCalled();
    await press("Back to the spoken sentence");
    expect(scroll).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Back to the spoken sentence" })).toBeNull();
  });
});

it("measures sentences from the top of the scrolled page, and follows the word through a tall one", async () => {
  await open("listen");
  const page = screen.getByTestId("reader-scroll");
  // A phone reports a sentence's place inside the box around the sentences. Room above that box would be missed.
  expect(StyleSheet.flatten(page.props.contentContainerStyle).paddingTop).toBeUndefined();
  expect(style(screen.getByTestId("reader-document")).paddingTop).toBeGreaterThan(0);
  const scroll = jest.spyOn(ScrollView.prototype, "scrollTo");
  await fireEvent(page, "layout", layout(0, 300));
  await fireEvent(screen.getByTestId("reader-document").children[0] as never, "layout", layout(36, 900));
  await press("Play");
  await waitFor(() => expect(speak).toHaveBeenCalled());
  const options = speak.mock.calls.at(-1)?.[1] as { onBoundary: (event: { charIndex: number }) => void };
  await act(async () => options.onBoundary({ charIndex: "Sentence number ".length }));
  // Two thirds into the sentence is 636, which stands 120 below the top of the page. listenLook.test.ts has the end.
  expect(scroll.mock.calls.at(-1)?.[0]).toMatchObject({ y: 516 });
});

/** Scrolls the page as a finger would. 700 puts the first sentence out of sight. */
async function scroll_away_to(y: number) {
  const page = screen.getByTestId("reader-scroll");
  const at = {
    nativeEvent: { contentOffset: { x: 0, y }, layoutMeasurement: { width: 390, height: 300 } },
  };
  await fireEvent(page, "scrollBeginDrag", at);
  await fireEvent.scroll(page, at);
  await fireEvent(page, "scrollEndDrag", at);
}
const scroll_away = () => scroll_away_to(700);
const scrolled_to = (scroll: { mock: { calls: unknown[][] } }) =>
  (scroll.mock.calls.at(-1)?.[0] as { y: number } | undefined)?.y;

it("keeps the Find result in view when the keyboard closes, and returns to the spoken sentence after Find", async () => {
  await open("listen");
  await lay_out();
  const page = screen.getByTestId("reader-scroll");
  const scroll = jest.spyOn(ScrollView.prototype, "scrollTo");
  await press("Find within document");
  await fireEvent.changeText(screen.getByLabelText("Search document text"), "number 5");
  await waitFor(() => expect(scrolled_to(scroll)).toBe(800));
  scroll.mockClear();
  await fireEvent(page, "layout", layout(0, 500));
  expect(scrolled_to(scroll)).toBe(800);
  // Someone who scrolls on from the result is left where they are.
  await scroll_away();
  scroll.mockClear();
  await fireEvent(page, "layout", layout(0, 300));
  expect(scroll).not.toHaveBeenCalled();
  await press("Close document search");
  expect(scrolled_to(scroll)).toBe(0);
});

it("leaves the page alone when it changes size with Sentence flow off and the voice has moved on", async () => {
  await open("listen", {}, { sentenceFlow: false });
  await lay_out();
  const page = screen.getByTestId("reader-scroll");
  const scroll = jest.spyOn(ScrollView.prototype, "scrollTo");
  await press("Play");
  await waitFor(() => expect(speak).toHaveBeenCalled());
  // The spoken sentence is still on the page, so it stays in view as the controls open.
  scroll.mockClear();
  await fireEvent(page, "layout", layout(0, 250));
  expect(scrolled_to(scroll)).toBe(0);
  for (let spoken = 0; spoken < 3; spoken += 1)
    await act(async () => (speak.mock.calls.at(-1)?.[1] as Speech.SpeechOptions).onDone?.());
  scroll.mockClear();
  await fireEvent(page, "layout", layout(0, 200));
  await fireEvent(screen.getByTestId("reader-document").children[3] as never, "layout", layout(600, 210));
  expect(scroll).not.toHaveBeenCalled();
});

it("shows the sentence an answer came from, also after scrolling away from it", async () => {
  jest.mocked(ask_votic).mockResolvedValueOnce({
    answer: "It says so.",
    mode: "document-ai",
    sectionIndex: 0,
    sectionTitle: null,
    quote: "Sentence number 5.",
  } as Awaited<ReturnType<typeof ask_votic>>);
  await open("listen");
  await lay_out();
  await scroll_away();
  const scroll = jest.spyOn(ScrollView.prototype, "scrollTo");
  await press("Ask about this part");
  await fireEvent.changeText(screen.getByLabelText("Ask Votic a question"), "Where?");
  await press("Send question");
  scroll.mockClear();
  await fireEvent.press(await screen.findByRole("button", { name: /Hear it in the document, Passage 5/ }));
  // The fifth sentence starts at 800 and is 200 tall, in the middle of a page of 300.
  await waitFor(() => expect(scrolled_to(scroll)).toBe(750));
  expect(screen.queryByRole("button", { name: "Back to the spoken sentence" })).toBeNull();
  // The same link again: the position is already there, so only the page has to move.
  await scroll_away_to(0);
  scroll.mockClear();
  await press("Ask about this part");
  await fireEvent.press(screen.getByRole("button", { name: /Hear it in the document, Passage 5/ }));
  await waitFor(() => expect(scrolled_to(scroll)).toBe(750));
});

describe("the wings behind Listen", () => {
  /** How many of the wings' swings have been started. */
  function count_swings() {
    const timing = Animated.timing;
    const swings: number[] = [];
    jest.spyOn(Animated, "timing").mockImplementation((value, config) => {
      if (config.duration === 2600) swings.push(Number(config.toValue));
      return timing(value, { ...config, useNativeDriver: false });
    });
    return swings;
  }
  it("sway while Votic speaks and stop when it pauses", async () => {
    const swings = count_swings();
    await open("listen", {}, { reduceMotion: false });
    await act(async () => jest.advanceTimersByTime(3000));
    expect(swings).toEqual([]);
    await press("Play");
    await waitFor(() => expect(speak).toHaveBeenCalled());
    await act(async () => jest.advanceTimersByTime(6000));
    expect(swings.slice(0, 3)).toEqual([1, -1, 1]);
    await press("Pause");
    const stopped = swings.length;
    await act(async () => jest.advanceTimersByTime(6000));
    expect(swings).toHaveLength(stopped);
  });
  it("stay still with Reduce Motion", async () => {
    const swings = count_swings();
    await open("listen");
    await press("Play");
    await waitFor(() => expect(speak).toHaveBeenCalled());
    await act(async () => jest.advanceTimersByTime(6000));
    expect(swings).toEqual([]);
  });
});

it("fixes a pronunciation from the panel, for the word that is marked", async () => {
  await open("listen");
  await press("Expand listening controls");
  await press("Pronounce: fix how the current word is said");
  expect(screen.getByDisplayValue("Sentence")).toBeTruthy();
});

it("gives the time in, the time left and every control in Listen a place to tap of at least 48 points", async () => {
  await open("listen");
  expect(screen.getByText("0:00")).toBeTruthy();
  expect(screen.getByText("<1 min left")).toBeTruthy();
  await press("Expand listening controls");
  for (const button of screen.getAllByRole("button")) {
    const { minHeight, height } = style(button);
    expect(Math.max(minHeight ?? 0, height ?? 0)).toBeGreaterThanOrEqual(48);
  }
});
