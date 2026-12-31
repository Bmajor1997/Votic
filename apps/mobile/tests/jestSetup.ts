import AsyncStorage from "@react-native-async-storage/async-storage";
import { reset_account_deletion_state } from "../src/storage/accountDeletion";
import { beforeEach, jest } from "@jest/globals";
import { useFonts } from "expo-font";
import { forget_status_word } from "../src/components/ShimmerStatusLabel";
import { fakeAuth } from "./mocks/authBackend";
import { reset_expo_router_mock } from "./mocks/expoRouter";
import { fakeScanPhotos } from "./mocks/scanDraftFiles";
import { fakeSubscriptions } from "./mocks/subscriptionService";

// Mock factories run before imports resolve, so they must use require().
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../src/documents/scanDraftFiles", () => require("./mocks/scanDraftFiles"));
jest.mock("expo-router", () => require("./mocks/expoRouter"));
jest.mock("expo-font", () => {
  const actual = jest.requireActual<typeof import("expo-font")>("expo-font");
  return { ...actual, useFonts: jest.fn(actual.useFonts) };
});
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));
jest.mock("expo-audio", () => ({
  // Not yet granted, but the system may still ask, so tests go through the request as before.
  getRecordingPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setAudioModeAsync: jest.fn(async () => {}),
  useAudioStream: jest.fn(() => ({
    isStreaming: false,
    stream: {
      isStreaming: false,
      start: jest.fn(async () => {}),
      stop: jest.fn(async () => {}),
    },
  })),
}));
jest.mock("expo-store-review", () => ({
  isAvailableAsync: jest.fn(async () => true),
  requestReview: jest.fn(async () => {}),
}));
jest.mock("../src/auth/authBackend", () => require("./mocks/authBackend"));
jest.mock("../src/subscription/subscriptionService", () => require("./mocks/subscriptionService"));
/* eslint-enable @typescript-eslint/no-require-imports */

const { useFonts: load_fonts } = jest.requireActual<typeof import("expo-font")>("expo-font");

beforeEach(async () => {
  // A test that holds the font back must not leave it held back for the next one.
  jest.mocked(useFonts).mockReset().mockImplementation(load_fonts);
  forget_status_word();
  reset_account_deletion_state();
  fakeScanPhotos.clear();
  await AsyncStorage.clear();
  reset_expo_router_mock();
  fakeAuth.reset();
  fakeSubscriptions.reset();
});

// The status bar's component clears its last timer by number, and Jest starts the numbers again for every test, so it
// would cancel a timer of the next one. It draws nothing, so tests that need it read its props here instead.
jest.mock("react-native/Libraries/Components/StatusBar/StatusBar", () => ({
  __esModule: true,
  default: Object.assign(() => null, { setBarStyle: () => {}, setHidden: () => {}, currentHeight: 0 }),
}));
