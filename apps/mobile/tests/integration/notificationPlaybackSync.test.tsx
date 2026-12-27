import { beforeEach, expect, it, jest } from "@jest/globals";
import { act, render } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import { NotificationPlaybackSync } from "../../src/playback/NotificationPlaybackSync";
import type { NotificationPlaybackState } from "../../src/playback/notificationPlayback";

let mockState: Partial<NotificationPlaybackState> = {};
let mock_receive: (state: Partial<NotificationPlaybackState>) => void = () => {};
const mockPlayer = {
  get_state: () => mockState,
  stop: jest.fn(async () => {}),
  addListener: (_event: string, listener: typeof mock_receive) => {
    mock_receive = listener;
    return { remove: jest.fn() };
  },
};
const mockLibrary = {
  loaded: true,
  documents: [{ id: "book", plainText: "One sentence. Second sentence." }],
  update_progress: jest.fn(),
  complete_document: jest.fn(),
};
jest.mock("../../src/documents/DocumentLibraryProvider", () => ({ useDocumentLibrary: () => mockLibrary }));
jest.mock("../../src/storage/AccountDataProvider", () => ({ useAccountData: () => ({ uid: "test-user" }) }));
let mockSubscription = { access: true, checking: false };
jest.mock("../../src/subscription/SubscriptionProvider", () => ({
  useSubscription: () => mockSubscription,
}));
jest.mock("../../src/playback/notificationPlayback", () => ({
  ...jest.requireActual<typeof import("../../src/playback/notificationPlayback")>(
    "../../src/playback/notificationPlayback",
  ),
  notification_player: () => mockPlayer,
}));
const state = {
  accountId: "test-user",
  documentId: "book",
  passageIndex: 1,
  wordIndex: 0,
  playing: false,
  completed: false,
};
beforeEach(() => {
  mockState = {};
  mockSubscription = { access: true, checking: false };
  mockLibrary.update_progress.mockClear();
  mockLibrary.complete_document.mockClear();
  mockPlayer.stop.mockClear();
});

it("saves progress when the notification is paused without mounting the Reader", async () => {
  await render(<NotificationPlaybackSync />);
  await act(async () => mock_receive(state));
  expect(mockLibrary.update_progress).toHaveBeenCalledWith("book", expect.any(Number), 1, 0);
  await act(async () => mock_receive({ ...state, completed: true, wordIndex: 1 }));
  expect(mockLibrary.complete_document).toHaveBeenCalledWith("book", 1, 1);
});

it("resynchronizes the native position after JS was suspended and refuses another account", async () => {
  let change: (state: AppStateStatus) => void = () => {};
  jest.spyOn(AppState, "addEventListener").mockImplementation((_event, callback) => {
    change = callback;
    return { remove: jest.fn() };
  });
  await render(<NotificationPlaybackSync />);
  mockState = state;
  await act(async () => change("active"));
  expect(mockLibrary.update_progress).toHaveBeenCalledWith("book", expect.any(Number), 1, 0);
  mockLibrary.update_progress.mockClear();
  await act(async () => mock_receive({ ...state, accountId: "someone-else" }));
  expect(mockPlayer.stop).toHaveBeenCalled();
  expect(mockLibrary.update_progress).not.toHaveBeenCalled();
});

it("keeps narrating and saves progress on Votic Free, passage after passage, whatever the plan check says", async () => {
  // Listening has no plan limit, so neither a pending check nor Votic Free stops it.
  mockState = { ...state, passageIndex: 0, playing: true };
  const view = await render(<NotificationPlaybackSync />);
  for (const subscription of [
    { access: false, checking: true },
    { access: false, checking: false },
  ]) {
    mockSubscription = subscription;
    await act(async () => view.rerender(<NotificationPlaybackSync />));
    for (const passageIndex of [0, 1]) {
      mockLibrary.update_progress.mockClear();
      await act(async () => mock_receive({ ...state, passageIndex, playing: true }));
      await act(async () => mock_receive({ ...state, passageIndex }));
      expect(mockLibrary.update_progress).toHaveBeenCalledWith("book", expect.any(Number), passageIndex, 0);
    }
  }
  expect(mockPlayer.stop).not.toHaveBeenCalled();
});

it("stops when the account signs out or the document is deleted", async () => {
  await render(<NotificationPlaybackSync />);
  await act(async () => mock_receive({ ...state, documentId: "deleted", playing: true }));
  expect(mockPlayer.stop).toHaveBeenCalledTimes(1);
  await act(async () => mock_receive({ ...state, accountId: "signed-out", playing: true }));
  expect(mockPlayer.stop).toHaveBeenCalledTimes(2);
  expect(mockLibrary.update_progress).not.toHaveBeenCalled();
});
