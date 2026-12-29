import { beforeEach, expect, it, jest } from "@jest/globals";

const mockAllowed = jest.fn<() => Promise<boolean>>();
jest.mock("../../src/storage/diagnostics", () => ({ can_report_crash: () => mockAllowed() }));
const DSN = `https://${"a".repeat(32)}@o1.ingest.sentry.io/2`;
const request = jest.fn<(url: string, init: { body: string }) => Promise<unknown>>();
const original = jest.fn();
type Handler = (error: unknown, fatal?: boolean) => void;
let handler: Handler = original;

function load(dsn: string) {
  process.env.EXPO_PUBLIC_CRASH_DSN = dsn;
  handler = original;
  Object.assign(globalThis, {
    fetch: request,
    ErrorUtils: { getGlobalHandler: () => handler, setGlobalHandler: (next: Handler) => (handler = next) },
  });
  let loaded!: typeof import("../../src/crashReporting");
  jest.isolateModules(() => {
    loaded = jest.requireActual<typeof loaded>("../../src/crashReporting");
  });
  return loaded;
}
beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({ ok: true });
  original.mockReset();
  mockAllowed.mockReset();
  mockAllowed.mockResolvedValue(true);
});

it("sends nothing without a valid project address or without the person's consent", async () => {
  for (const dsn of ["", "https://example.com/collect"])
    await load(dsn).report_crash(new Error("x"), "screen");
  mockAllowed.mockResolvedValue(false);
  await load(DSN).report_crash(new Error("x"), "screen");
  expect(request).not.toHaveBeenCalled();
});

it("still runs the app's own handler, sends no message text, and swallows a failed send", async () => {
  request.mockRejectedValue(new Error("offline"));
  const { report_crash } = load(DSN);
  const error = new Error("private document text");
  await expect(report_crash(error, "screen")).resolves.toBeUndefined();
  const [url, init] = request.mock.calls[0];
  expect(url).toContain("https://o1.ingest.sentry.io/api/2/store/");
  expect(init.body).not.toContain("private document text");
  handler(error, true);
  expect(original).toHaveBeenCalledWith(error, true);
});
