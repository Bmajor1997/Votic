import AsyncStorage from "@react-native-async-storage/async-storage";
import { beforeEach, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AppState, Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AccessibilityProvider } from "../../src/accessibility/AccessibilityProvider";
import { fetch_offer } from "../../src/buildPolicy";
import { ThemeProvider } from "../../src/theme/ThemeProvider";
import { UpdateNotice } from "../../src/UpdateNotice";
import { pathname } from "../mocks/expoRouter";

jest.mock("expo-application", () => ({ nativeBuildVersion: "9" }));
jest.mock("../../src/api/voticApi", () => ({ votic_api_url: () => "https://votic.test" }));
jest.mock("../../src/buildPolicy", () => ({
  ...jest.requireActual<typeof import("../../src/buildPolicy")>("../../src/buildPolicy"),
  fetch_offer: jest.fn(),
}));
const fetched = jest.mocked(fetch_offer);
const store = "https://play.google.com/store/apps/details?id=com.votic.app";
let resume: (state: "active") => void = () => {};

async function show_notice() {
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 400, height: 800 },
        insets: { top: 24, bottom: 48, left: 0, right: 0 },
      }}
    >
      <ThemeProvider>
        <AccessibilityProvider>
          <UpdateNotice />
        </AccessibilityProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  await act(async () => {});
}
beforeEach(async () => {
  await AsyncStorage.clear();
  fetched.mockReset();
  jest.spyOn(AppState, "addEventListener").mockImplementation(((_: string, listener: typeof resume) => {
    resume = listener;
    return { remove: () => {} };
  }) as typeof AppState.addEventListener);
});

it("covers the app when an update is required, and explains a store that will not open", async () => {
  fetched.mockResolvedValue({ required: true, store, version: 11 });
  const open = jest.spyOn(Linking, "openURL").mockRejectedValueOnce(new Error("no store"));
  await show_notice();
  expect(screen.getByRole("header", { name: "Time for an update" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Later" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Update Votic" }));
  expect(open).toHaveBeenCalledWith(store);
  expect(screen.getByRole("alert")).toBeTruthy();
});

it("opens a corrected store link after resuming on the same required build", async () => {
  const corrected = "https://apps.apple.com/app/id654321";
  fetched
    .mockResolvedValueOnce({ required: true, store: "https://apps.apple.com/app/id123456", version: 11 })
    .mockResolvedValueOnce({ required: true, store: corrected, version: 11 });
  const open = jest.spyOn(Linking, "openURL").mockResolvedValueOnce(undefined);
  await show_notice();
  await act(async () => resume("active"));
  await fireEvent.press(screen.getByRole("button", { name: "Update Votic" }));
  expect(open).toHaveBeenLastCalledWith(corrected);
});

it("reminds once a week on Settings only, survives returning to the app, and can be dismissed", async () => {
  fetched.mockImplementation(async () => ({ required: false, store, version: 11 }));
  await show_notice();
  expect(screen.queryByText("An update is available")).toBeNull();
  await screen.unmount();
  pathname.current = "/settings";
  await show_notice();
  expect(screen.getByText("An update is available")).toBeTruthy();
  await act(async () => resume("active"));
  expect(screen.getByText("An update is available")).toBeTruthy();
  // Coming back without a connection keeps it too.
  fetched.mockResolvedValueOnce(undefined);
  await act(async () => resume("active"));
  expect(screen.getByText("An update is available")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Later" }));
  expect(screen.queryByText("An update is available")).toBeNull();
  await screen.unmount();
  await show_notice();
  expect(screen.queryByText("An update is available")).toBeNull();
});

it("leaves the app alone when there is nothing to offer", async () => {
  fetched.mockResolvedValue(null);
  pathname.current = "/settings";
  await show_notice();
  expect(screen.queryByRole("button")).toBeNull();
});

it("keeps Later clear of the phone's own navigation buttons", async () => {
  fetched.mockResolvedValue({ required: false, store, version: 11 });
  pathname.current = "/settings";
  await show_notice();
  // 48 points of system buttons, plus the page's own margin.
  expect(JSON.stringify(screen.toJSON())).toContain('"paddingBottom":68');
});
