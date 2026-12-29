import { expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { AppErrorScreen } from "../../src/components/AppErrorScreen";

jest.mock("../../src/storage/diagnostics", () => ({ record_screen_failure: jest.fn() }));

it("offers an accessible retry after a screen failure", async () => {
  const retry = jest.fn(async () => {});
  await render(<AppErrorScreen retry={retry} />);
  expect(screen.getByRole("header", { name: "Votic could not open this screen" })).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledTimes(1);
});
