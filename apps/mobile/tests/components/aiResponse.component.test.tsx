import { expect, it, jest } from "@jest/globals";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { AIResponse, AIThinking } from "../../src/components/AIResponse";
import { edge_color, UNWRITTEN_INK } from "../../src/components/RevealingText";
import { KeyboardDictationButton } from "../../src/components/KeyboardDictationButton";
import { render_with_providers } from "../renderWithProviders";

jest.mock("expo-audio", () => ({
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setAudioModeAsync: jest.fn(async () => {}),
  useAudioStream: jest.fn(() => ({
    isStreaming: false,
    stream: { isStreaming: false, start: jest.fn(async () => {}), stop: jest.fn(async () => {}) },
  })),
}));

// The answer's Text holds: the inked words, the glowing edge, then the rest of the word being written, invisible.
function parts(full: string) {
  const children = ([] as unknown[]).concat(screen.getByLabelText(full).props.children).filter(Boolean);
  const rest = children.at(-1) as { props?: { style?: { color?: string }; children?: string } };
  return {
    inked: typeof children[0] === "string" ? children[0] : "",
    hidden: rest?.props?.style?.color === UNWRITTEN_INK ? (rest.props.children ?? "") : "",
  };
}

it("writes answers from left to right, holding only the current word's place, and can show the full response", async () => {
  const answer = "First word.\nNext line of the answer.";
  await render_with_providers(<AIResponse text={answer} />);
  expect(screen.getByText("Writing")).toBeTruthy();
  // At first nothing is inked; only the first word's place is held, so it can't jump to another line mid-word.
  expect(parts(answer)).toEqual({ inked: "", hidden: "First" });
  await act(async () => jest.advanceTimersByTime(24 * 8));
  const midway = parts(answer);
  expect(answer.startsWith(midway.inked)).toBe(true);
  // The held part is never more than the rest of one word, so the answer grows line by line as it is written.
  expect(midway.hidden).not.toMatch(/\s/);
  expect(answer).toContain(midway.hidden);
  await fireEvent.press(screen.getByRole("button", { name: "Show full response" }));
  expect(screen.getByText(answer)).toBeTruthy();
  expect(screen.queryByText("Writing")).toBeNull();
});
it("finishes laying down the answer, fully inked, and clears the generating status", async () => {
  await render_with_providers(<AIResponse text="One two three." />);
  await act(async () => jest.advanceTimersByTime(2600));
  expect(parts("One two three.")).toEqual({ inked: "One two three.", hidden: "" });
  expect(screen.queryByRole("button", { name: "Show full response" })).toBeNull();
});
it("writes with the status where the thinking word was, then fades it and shows the source chip there", async () => {
  await render_with_providers(<AIResponse text="An answer with a source." header={<Text>Passage 4</Text>} />);
  expect(screen.getByLabelText("Votic is writing an answer")).toBeTruthy();
  // The chip waits until the answer is written, so "Writing" never has anything above or below it to jump past.
  expect(screen.queryByText("Passage 4")).toBeNull();
  await act(async () => jest.advanceTimersByTime(2600));
  // Done: the label fades away in place, then the chip takes its row.
  await act(async () => jest.advanceTimersByTime(600));
  expect(screen.queryByTestId("shimmer-status-label")).toBeNull();
  expect(screen.getByText("Passage 4")).toBeTruthy();
  // The chip sits above the answer.
  const tree = JSON.stringify(screen.toJSON());
  expect(tree.indexOf('"Passage 4"')).toBeLessThan(tree.indexOf("An answer"));
});
it("turns the previous status word into Writing in place when the answer's row replaces the thinking row", async () => {
  function Conversation() {
    const [answered, setAnswered] = useState(false);
    return (
      <>
        {answered ? <AIResponse text="An answer." /> : <AIThinking question="What does it say?" grounded />}
        <Pressable accessibilityRole="button" accessibilityLabel="Answer" onPress={() => setAnswered(true)}>
          <Text>Answer</Text>
        </Pressable>
      </>
    );
  }
  await render_with_providers(<Conversation />);
  expect(screen.getByLabelText("Votic is reading your document")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Answer" }));
  // One label, announced once: the old word only slides away as a hidden echo while "Writing" rises in its place.
  expect(screen.getAllByTestId("shimmer-status-label")).toHaveLength(1);
  expect(screen.getByLabelText("Votic is writing an answer")).toBeTruthy();
  expect(screen.queryByLabelText("Votic is reading your document")).toBeNull();
  expect(JSON.stringify(screen.toJSON())).toContain('"Reading"');
  await act(async () => jest.advanceTimersByTime(400));
  expect(screen.getByLabelText("Votic is writing an answer")).toBeTruthy();
});
it("shows complete text immediately with reduced motion", async () => {
  await render_with_providers(<AIResponse text="A complete answer." />, { reduceMotion: true });
  expect(screen.getByText("A complete answer.")).toBeTruthy();
  expect(screen.queryByText("Writing")).toBeNull();
});
it("offers an accessible native voice input control", async () => {
  await render_with_providers(
    <KeyboardDictationButton value="" onChangeText={jest.fn()} onFocus={jest.fn()} />,
  );
  expect(screen.getByRole("button", { name: "Ask by voice" })).toBeTruthy();
});
it("forms the newest letters out of see-through light and settles older ones into the text color", () => {
  const text = "#202124",
    violet = "#7C3AED",
    light = "#D9C9F9";
  expect(edge_color(text, violet, light, 0, 0.9)).toBe(text);
  const newest = edge_color(text, violet, light, 1, 0);
  expect(newest).toMatch(/^#[0-9a-f]{8}$/);
  const alpha = parseInt(newest.slice(7), 16);
  // See-through while forming, but never alpha 0, which Android treats as "no color" and shows as plain text.
  expect(alpha).toBeGreaterThan(0);
  expect(alpha).toBeLessThan(128);
  expect(edge_color(text, violet, light, 0.5, 0.5)).not.toBe(edge_color(text, violet, light, 0.5, 0));
});
it("keeps the status at the left and gives the chip the Writing row's height, so the answer never moves", async () => {
  await render_with_providers(<AIResponse text="Short." header={<Text>Passage 2</Text>} />);
  const label = screen.getByTestId("shimmer-status-label");
  // No horizontal centering anywhere above the status word.
  let node = label.parent;
  while (node) {
    const flat = StyleSheet.flatten(node.props.style) ?? {};
    if (flat.flexDirection === "row") expect(flat.justifyContent).toBeUndefined();
    node = node.parent;
  }
  await act(async () => jest.advanceTimersByTime(3000));
  await act(async () => jest.advanceTimersByTime(600));
  // The chip's slot, between it and the answer, has the Writing row's 48-point height.
  let slot = screen.getByText("Passage 2").parent;
  const heights: unknown[] = [];
  while (slot) {
    heights.push((StyleSheet.flatten(slot.props.style) ?? {}).minHeight);
    slot = slot.parent;
  }
  expect(heights).toContain(48);
});
