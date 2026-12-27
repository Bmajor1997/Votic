import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { create_device_server } from "../security/device_server.mjs";
import { PASSWORD } from "../security/sign_in_service.mjs";

async function start(t, state) {
  const server = create_device_server(() => state);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => new Promise((done) => server.close(done)));
  return `http://127.0.0.1:${server.address().port}`;
}

test("the journeys' stand-ins sign a person in and drive the real server", async (t) => {
  const state = { plans: {}, answers: false };
  const origin = await start(t, state);
  const token = async (password) => (await (await fetch(`${origin}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "ada@example.com", password }) })).json()).idToken;
  assert.equal(await token("wrong"), undefined);
  const ada = await token(PASSWORD);
  const ask = async (path, body, headers = {}) => {
    const answer = await fetch(origin + path, { method: "POST", body, headers: { Authorization: `Bearer ${ada}`, ...headers } });
    return { status: answer.status, body: await answer.json() };
  };
  assert.equal((await fetch(`${origin}/api/ai-usage`, { method: "POST" })).status, 401);
  const usage = async () => (await ask("/api/ai-usage")).body;
  assert.equal((await usage()).plan.name, "Votic Free");

  const pdf = await ask("/api/extract", readFileSync(new URL("fixtures/pdf/two-column-mixed-fonts.pdf", import.meta.url)), {
    "Content-Type": "application/octet-stream", "X-Votic-Filename": "report.pdf" });
  assert.equal(pdf.status, 200, JSON.stringify(pdf.body));
  assert.match(JSON.stringify(pdf.body), /Section 1/);

  const question = JSON.stringify({ question: "How does it begin?", document: { title: "Notes", sections: [{ heading: "Start", text: "The first sentence. The second one." }] } });
  const json = { "Content-Type": "application/json" };
  const whole = (await usage()).monthly.percentRemaining;
  assert.doesNotMatch(JSON.stringify((await ask("/api/help", question, json)).body), /The first sentence/);
  assert.equal((await usage()).monthly.percentRemaining, whole);
  state.answers = true;
  assert.match((await ask("/api/help", question, json)).body.answer, /The first sentence\./);
  assert.ok((await usage()).monthly.percentRemaining < whole);
  state.plans["ada@example.com"] = "plus";
  assert.equal((await usage()).plan.name, "Votic Plus");
  const remove = async () => (await ask("/api/delete-account", JSON.stringify({ phase: "complete" }), json)).status;
  assert.equal(await remove(), 503);
  state.deletes = true;
  assert.equal(await remove(), 200);
});
