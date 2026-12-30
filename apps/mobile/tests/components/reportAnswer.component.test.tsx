import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { randomUUID } from "expo-crypto";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ReportAnswerButton } from "../../src/ask/ReportAnswerButton";
import { AccessibilityProvider } from "../../src/accessibility/AccessibilityProvider";
import { ThemeProvider } from "../../src/theme/ThemeProvider";
import { report_ai_answer } from "../../src/api/voticApi";

jest.mock("../../src/api/voticApi", () => ({ report_ai_answer: jest.fn() }));
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn() }));
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const report = jest.mocked(report_ai_answer);
beforeEach(() => {
  report.mockReset();
  let count = 0;
  jest.mocked(randomUUID).mockImplementation(() => `00000000-0000-4000-8000-00000000000${++count}`);
});

async function open_report() {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <AccessibilityProvider>
          <ReportAnswerButton answer="Selected AI answer" />
        </AccessibilityProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Report this answer" }));
}

it("shows nothing about reporting until the flag is pressed, then one box, one switch and one button", async () => {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <AccessibilityProvider>
          <ReportAnswerButton answer="Selected AI answer" />
        </AccessibilityProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  expect(screen.queryByText("What went wrong?")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Report this answer" }));
  expect(screen.getByRole("header", { name: "What went wrong?" })).toBeTruthy();
  expect(screen.queryAllByRole("radio")).toHaveLength(0);
  expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  expect(screen.getByRole("switch", { name: "This answer could be unsafe" })).toBeTruthy();
});

it("says what is shared before sending, then sends only the selected answer and note", async () => {
  report.mockResolvedValue(undefined);
  await open_report();
  expect(screen.getByText("Sending shares this answer and your note with Votic.")).toBeTruthy();
  expect(screen.queryByText(/Reported answers are deleted after 30 days/)).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Details about what is shared" }));
  expect(screen.getByText(/your\s+account ID.*Reported answers are deleted after 30 days/s)).toBeTruthy();
  expect(report).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("What went wrong? Optional"), "It misquoted page two");
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));
  expect(report).toHaveBeenCalledTimes(1);
  expect(report).toHaveBeenCalledWith("Selected AI answer", "other", {
    note: "It misquoted page two",
    requestId: expect.any(String),
  });
  // The sheet closes by itself and the flag says that it is done.
  expect(screen.queryByText("What went wrong?")).toBeNull();
  expect(screen.getByRole("button", { name: "Answer reported" })).toBeDisabled();
  expect(screen.getByText("Reported")).toBeTruthy();
});

it("files an answer marked unsafe where the reviewer sees it first", async () => {
  report.mockResolvedValue(undefined);
  await open_report();
  await fireEvent(screen.getByRole("switch", { name: "This answer could be unsafe" }), "valueChange", true);
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));
  expect(report.mock.calls[0][1]).toBe("harmful");
});

it("can close without sending and retry an unsuccessful report inside the app", async () => {
  report.mockRejectedValueOnce(new Error("Service unavailable"));
  report.mockResolvedValueOnce(undefined);
  await open_report();
  await fireEvent.press(screen.getByRole("button", { name: "Close report" }));
  expect(report).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Report this answer" }));
  await fireEvent.changeText(screen.getByLabelText("What went wrong? Optional"), "Wrong date");
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.getByText("Service unavailable")).toBeTruthy();
  expect(screen.getByLabelText("What went wrong? Optional").props.value).toBe("Wrong date");
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(report).toHaveBeenCalledTimes(2);
  expect(report.mock.calls[1]).toEqual(report.mock.calls[0]);
  expect(screen.getByRole("button", { name: "Answer reported" })).toBeTruthy();
});

it("gives a changed report a new reference", async () => {
  report.mockRejectedValue(new Error("Service unavailable"));
  await open_report();
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));
  await fireEvent.changeText(screen.getByLabelText("What went wrong? Optional"), "It misquoted page two");
  expect(screen.queryByRole("alert")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));
  await fireEvent(screen.getByRole("switch", { name: "This answer could be unsafe" }), "valueChange", true);
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));
  const references = report.mock.calls.map((call) => call[2]?.requestId);
  expect(report.mock.calls[1][2]).toMatchObject({ note: "It misquoted page two" });
  expect(new Set(references).size).toBe(3);
});
