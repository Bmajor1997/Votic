import { expect, it, jest } from "@jest/globals";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { useState } from "react";
import { Animated, Pressable } from "react-native";
import { AIResponse, AIThinking } from "../../src/components/AIResponse";
import {
  MIN_WORD_MS,
  ShimmerStatusLabel,
  status_sentence,
  sweep_center,
  SWEEP_MS,
} from "../../src/components/ShimmerStatusLabel";
import { render_with_providers } from "../renderWithProviders";

const letter_colors = (sentence: string) =>
  (screen.getByLabelText(sentence).props.children as { props: { style?: { color: string } } }[]).map(
    (letter) => letter.props.style?.color ?? "base",
  );

it("sweeps a soft band of light across a neutral word and stops on unmount", async () => {
  const clear = jest.spyOn(global, "clearInterval");
  const view = await render_with_providers(<AIThinking />);
  const label = screen.getByLabelText("Votic is thinking");
  expect(label.props.accessibilityLiveRegion).toBe("polite");
  // At rest the word is one neutral gray, never the accent or the old blue/violet.
  expect(
    String(label.props.style.find((part: object) => part && "color" in part).color).toLowerCase(),
  ).not.toBe("#2563eb");
  await act(async () => jest.advanceTimersByTime(SWEEP_MS / 2));
  const middle = letter_colors("Votic is thinking");
  expect(middle.some((color) => color !== "base")).toBe(true);
  await act(async () => jest.advanceTimersByTime(SWEEP_MS / 4));
  expect(letter_colors("Votic is thinking")).not.toEqual(middle);
  await view.unmount();
  expect(clear).toHaveBeenCalled();
});

it("has no bouncing ball", async () => {
  await render_with_providers(<AIThinking />);
  expect(screen.queryByTestId("ai-status-orb", { includeHiddenElements: true })).toBeNull();
  expect(screen.queryByTestId("ai-status-letter", { includeHiddenElements: true })).toBeNull();
});

it("shows still text with an ellipsis and no timers with Less motion", async () => {
  const intervals = jest.spyOn(global, "setInterval");
  const loop = jest.spyOn(Animated, "loop");
  await render_with_providers(<ShimmerStatusLabel compact label="Transcribing…" />, { reduceMotion: true });
  expect(screen.getByLabelText("Votic is transcribing your question").props.children).toBe("Transcribing…");
  intervals.mockClear();
  await act(async () => jest.advanceTimersByTime(5000));
  expect(intervals).not.toHaveBeenCalled();
  expect(loop).not.toHaveBeenCalled();
  loop.mockRestore();
});

it("keeps every word on screen for at least half a second, then swaps in place", async () => {
  function Switcher() {
    const [label, setLabel] = useState("Reading");
    return (
      <>
        <ShimmerStatusLabel label={label} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next"
          onPress={() => setLabel("Thinking")}
        />
      </>
    );
  }
  await render_with_providers(<Switcher />);
  expect(screen.getByLabelText("Votic is reading your document")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Next" }));
  await act(async () => jest.advanceTimersByTime(100));
  expect(screen.getByLabelText("Votic is reading your document")).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(MIN_WORD_MS));
  expect(screen.getByLabelText("Votic is thinking")).toBeTruthy();
  // The old word is only a decorative echo while it slides away, so it's announced once.
  expect(screen.queryByLabelText("Votic is reading your document")).toBeNull();
});

it("fades away and calls on_hidden when the work is done", async () => {
  const hidden = jest.fn();
  function Done() {
    const [visible, setVisible] = useState(true);
    return (
      <>
        <ShimmerStatusLabel label="Writing" visible={visible} on_hidden={hidden} />
        <Pressable accessibilityRole="button" accessibilityLabel="Finish" onPress={() => setVisible(false)} />
      </>
    );
  }
  await render_with_providers(<Done />);
  await fireEvent.press(screen.getByRole("button", { name: "Finish" }));
  await act(async () => jest.advanceTimersByTime(1000));
  expect(hidden).toHaveBeenCalledTimes(1);
});

it("describes each step as a sentence", () => {
  expect(status_sentence("Reading")).toBe("Votic is reading your document");
  expect(status_sentence("Writing")).toBe("Votic is writing an answer");
  expect(status_sentence("Connecting ideas…")).toBe("Votic is connecting ideas");
});

it("eases the band across the word and rests off screen between passes", () => {
  expect(sweep_center(0, 8)).toBeLessThan(0);
  expect(sweep_center(SWEEP_MS / 2, 8)).toBeCloseTo(4, 0);
  expect(sweep_center(SWEEP_MS + 10, 8)).toBeGreaterThan(8);
});

it("stops reveal timers when an answer unmounts", async () => {
  const intervals = jest.spyOn(global, "setInterval");
  const clear = jest.spyOn(global, "clearInterval");
  const view = await render_with_providers(<AIResponse text="One two three four." />);
  const index = intervals.mock.calls.findIndex((call) => call[1] === 33);
  expect(index).toBeGreaterThanOrEqual(0);
  const revealTimer = intervals.mock.results[index].value;
  await act(async () => jest.advanceTimersByTime(24));
  await view.unmount();
  expect(clear).toHaveBeenCalledWith(revealTimer);
});

it("does not animate answers marked for immediate display", async () => {
  await render_with_providers(<AIResponse text="A complete fallback answer." animate={false} />);
  expect(screen.getByText("A complete fallback answer.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Show full response" })).toBeNull();
});
