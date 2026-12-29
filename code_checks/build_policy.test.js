import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { build_policy } from "../build_policy.js";
import { create_votic_handler } from "../votic_server.js";
import { fetch_offer, next_offer, update_offer, reminder_due } from "../apps/mobile/src/buildPolicy.ts";

test("updates are numeric, confirmed, optional at minimum and fail open", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "builds-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, "policy");
  assert.equal(update_offer(null, "android", "9"), null);
  assert.deepEqual(build_policy(file), {});
  writeFileSync(file, "{", {mode: 0o600});
  assert.deepEqual(build_policy(file), {});
  const android = { minimum: 10, recommended: 11, confirmed_public: 11 };
  writeFileSync(file, JSON.stringify({ android, ios: {...android, apple_id:"123456789"} }));
  const settings = build_policy(file);
  assert.equal(update_offer(settings, "android", "9").required, true);
  assert.equal(update_offer(settings, "ios", "10").required, false);
  assert.equal(update_offer(settings, "android", "11"), null);
  assert.equal(update_offer(settings, "android", "9beta"), null);
  assert.equal(reminder_due("100", 101), false);
  assert.equal(reminder_due("100", 100 + 7*86400000), true);
  writeFileSync(file, JSON.stringify({ android: {...android, confirmed_public: 9} }));
  assert.deepEqual(build_policy(file), {});
});

test("offline, unavailable or malformed responses never require an update", async () => {
  for (const request of [
    async () => { throw new Error("offline"); },
    async () => ({ ok: false }),
    async () => ({ ok: true, json: async () => { throw new Error("invalid JSON"); } }),
  ]) {
    assert.equal(await fetch_offer("https://example.invalid", "android", "9", undefined, request), undefined);
  }
});

test("the app reads the policy without signing in, and gets nothing to enforce when none is set", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "builds-"));
  const file = join(dir, "policy");
  const android = { minimum: 10, recommended: 11, confirmed_public: 11 };
  writeFileSync(file, JSON.stringify({ android }), { mode: 0o600 });
  const read = async (env) => {
    const handler = create_votic_handler({ env, authorize: (_request, path) => !path.startsWith("/api/") });
    const server = createServer(handler);
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    try {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/mobile-builds`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      return await response.json();
    } finally { await new Promise((done) => server.close(done)); handler.close(); }
  };
  t.after(() => rmSync(dir, { recursive: true }));
  assert.equal((await read({ MOBILE_BUILD_POLICY: file })).android.minimum, 10);
  assert.deepEqual(await read({}), {});
});

test("a failed check keeps a reminder already on screen but never a required update", () => {
  const optional = { required: false, store: "s", version: 11 }, required = { ...optional, required: true };
  assert.equal(next_offer(optional, undefined), optional);
  assert.equal(next_offer(required, undefined), null);
  assert.equal(next_offer(null, undefined), null);
  assert.equal(next_offer(optional, { ...optional }), optional);
  assert.equal(next_offer(optional, null), null);
  assert.deepEqual(next_offer(optional, required), required);
});

test("refreshing a required iOS update adopts a corrected store address for the same build", async () => {
  const policy = (id) => ({ ios: { minimum: 10, recommended: 11, confirmed_public: 11, store: "https://apps.apple.com/app/id" + id } });
  const check = (id) => fetch_offer("https://example.invalid", "ios", "9", undefined, async () => ({ ok: true, json: async () => policy(id) }));
  const shown = await check("123456");
  const corrected = await check("654321");
  assert.equal(next_offer(shown, corrected).store, "https://apps.apple.com/app/id654321");
  assert.equal(next_offer(corrected, await check("654321")), corrected);
});
