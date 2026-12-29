import { test } from "node:test";
import assert from "node:assert/strict";
import { crash_event } from "../apps/mobile/src/crashEvent.ts";
import { createServer } from "node:http";
import { create_votic_handler } from "../votic_server.js";
import { watch_failures } from "../crash_events.js";

test("screen failures keep numeric bundle positions and discard sensitive context", () => {
  const secret = "person@example.invalid private question password token photo document answer";
  const event = crash_event(secret+"\n at hidden (address at index.android.bundle:1:456)\n at "+secret,"screen","android","15","1.0","9",false);
  assert.equal(event.exception.values[0].stacktrace.frames[0].colno,456);
  assert.doesNotMatch(JSON.stringify(event), /person|private|password|token|photo|document|answer|hidden/);
  assert.equal(event.contexts.app.app_build,"9");
});
test("server sends first and spike signals without repeated alerts or response bodies", () => {
  const events=[];
  const observe=watch_failures({SERVER_CRASH_DSN:"https://"+"a".repeat(32)+"@o1.ingest.sentry.io/1"},
    async (_url,init)=>events.push(JSON.parse(init.body)),()=>1000);
  observe(400);
  for(let i=0;i<15;i++)observe(502);
  assert.deepEqual(events.map(e=>e.tags.frequency),["new","spike"]);
});

test("a real failed response is reported by its status alone", async (t) => {
  const sent = [], real_fetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = real_fetch; });
  globalThis.fetch = async (_url, init) => { sent.push(init.body); return { ok: true }; };
  const handler = create_votic_handler({
    env: { SERVER_CRASH_DSN: "https://" + "b".repeat(32) + "@o1.ingest.sentry.io/1" },
    authorize: () => { throw new Error("private detail"); }, logger: { warn() {}, error() {} },
  });
  const server = createServer(handler);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/access`;
    assert.equal((await real_fetch(url, { method: "POST" })).status, 500);
    await new Promise((done) => setTimeout(done, 20));
    assert.equal(sent.length, 1);
    assert.equal(JSON.parse(sent[0]).message, "HTTP 500");
    assert.doesNotMatch(sent[0], /private|access/);
  } finally { await new Promise((done) => server.close(done)); handler.close(); }
});
