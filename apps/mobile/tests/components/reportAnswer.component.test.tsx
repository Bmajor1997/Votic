import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { randomUUID } from "expo-crypto";
import { ReportAnswerButton } from "../../src/ask/ReportAnswerButton";
import { AccessibilityProvider } from "../../src/accessibility/AccessibilityProvider";
import { ThemeProvider } from "../../src/theme/ThemeProvider";
import { report_ai_answer } from "../../src/api/voticApi";

jest.mock("../../src/api/voticApi", () => ({ report_ai_answer: jest.fn() }));
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn() }));
const report = jest.mocked(report_ai_answer);
beforeEach(() => {
  report.mockReset();
  let count = 0;
  jest.mocked(randomUUID).mockImplementation(() => `00000000-0000-4000-8000-00000000000${++count}`);
});

async function open_report() {
  await render(
    <ThemeProvider>
      <AccessibilityProvider>
        <ReportAnswerButton answer="Selected AI answer" />
      </AccessibilityProvider>
    </ThemeProvider>,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Report this answer" }));
}

it("requires a reason and explicit consent before sharing the selected answer", async () => {
  report.mockResolvedValue(undefined);
  await open_report();
  expect(screen.getByRole("button", { name: "Send report" })).toBeDisabled();
  await fireEvent.press(screen.getByRole("radio", { name: "Unsafe advice" }));
  expect(screen.getByRole("button", { name: "Send report" })).toBeDisabled();
  await fireEvent.press(screen.getByRole("checkbox"));
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));
  expect(report).toHaveBeenCalledTimes(1);
  expect(report).toHaveBeenCalledWith("Selected AI answer", "harmful", {
    note: "",
    requestId: expect.any(String),
  });
  expect(screen.getByRole("header", { name: "Report received" })).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Done" }));
  expect(screen.getByRole("button", { name: "Answer reported" })).toBeDisabled();
});

it("can cancel without sending and retry an unsuccessful report inside the app", async () => {
  report.mockRejectedValueOnce(new Error("Service unavailable"));
  report.mockResolvedValueOnce(undefined);
  await open_report();
  await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
  expect(report).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Report this answer" }));
  await fireEvent.press(screen.getByRole("radio", { name: "Wrong or misleading" }));
  await fireEvent.press(screen.getByRole("checkbox"));
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));
  expect(screen.getByRole("alert").props.children).toBe("Service unavailable");
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));
  expect(report).toHaveBeenCalledTimes(2);
  expect(report.mock.calls[1]).toEqual(report.mock.calls[0]);
  expect(screen.getByRole("header", { name: "Report received" })).toBeTruthy();
});

it("says what is missing, and gives a changed report a new reference", async () => {
  report.mockRejectedValue(new Error("Service unavailable"));
  await open_report();
  expect(screen.getByText("Choose a reason to continue.")).toBeTruthy();
  await fireEvent.press(screen.getByRole("radio", { name: "Something else" }));
  expect(screen.getByText("Tick the consent box to send.")).toBeTruthy();
  await fireEvent.press(screen.getByRole("checkbox"));
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));
  await fireEvent.changeText(screen.getByLabelText("Optional note"), "It misquoted page two");
  expect(screen.queryByRole("alert")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Send report" }));
  const [first, second] = report.mock.calls.map((call) => call[2]);
  expect(second).toMatchObject({ note: "It misquoted page two" });
  expect(second?.requestId).not.toBe(first?.requestId);
});
