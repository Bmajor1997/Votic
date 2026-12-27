import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ LogBox: { ignoreAllLogs: vi.fn() }, Platform: { OS: "android" } }));
vi.mock("@react-native-async-storage/async-storage", () => ({ default: {} }));
vi.mock("@firebase/app", () => ({ getApp: vi.fn(), getApps: vi.fn(() => []), initializeApp: vi.fn() }));
vi.mock("@firebase/auth", () => ({
  initializeAuth: vi.fn(() => ({ currentUser: null })),
  getAuth: vi.fn(() => ({ currentUser: null })),
  getReactNativePersistence: undefined,
  connectAuthEmulator: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
}));
vi.mock("../api/voticApi", () => ({ account_deletion_request: vi.fn() }));

const SERVER = "http://10.0.2.2:4173";

describe("the stand-in for the sign-in service", () => {
  const sign_in = async (dev: boolean, address: string) => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubGlobal("__DEV__", dev);
    vi.stubEnv("EXPO_PUBLIC_TEST_AUTH_URL", address);
    for (const name of ["API_KEY", "PROJECT_ID", "APP_ID"]) vi.stubEnv(`EXPO_PUBLIC_FIREBASE_${name}`, "set");
    const { create_auth_backend } = await import("./authBackend");
    await create_auth_backend().sign_in("ada@example.com", "password");
    return vi.mocked((await import("@firebase/auth")).connectAuthEmulator).mock.calls.map((call) => call[1]);
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("is never used by a released build, whatever the setting says", async () => {
    expect(await sign_in(false, SERVER)).toEqual([]);
  });

  it("is used by a development build only when it is asked for", async () => {
    expect(await sign_in(true, "")).toEqual([]);
    expect(await sign_in(true, SERVER)).toEqual([SERVER]);
  });
});
