// The real Votic server for the journeys in security/android_account_journeys.py, with stand-ins for the services it
// calls. The sign-in service, the subscription service and the AI provider are pretend, so a journey never reaches a
// live service. Firebase's own code in the app, and the server's routes, limits, credits and PDF reading, are real.
//
//   node security/device_server.mjs STATE_FILE [PORT]
//
// STATE_FILE holds {"plans": {"name@example.com": "plus"}, "answers": true, "deletes": true} and is read again on every request.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { create_votic_handler } from "../votic_server.js";
import { create_sign_in_service } from "./sign_in_service.mjs";

const DAY = 86_400_000;

export function create_device_server(state) {
  const sign_in = create_sign_in_service();
  const json = (status, value) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
  /** RevenueCat's answer about a customer. */
  const subscriber = async (url) => {
    const email = sign_in.email_of(decodeURIComponent(String(url).split("/").at(-1)));
    if (state().plans?.[email] !== "plus") return json(200, { subscriber: { entitlements: {}, subscriptions: {} } });
    const dates = { purchase_date: new Date(Date.now() - 3 * DAY).toISOString(), expires_date: new Date(Date.now() + 27 * DAY).toISOString() };
    return json(200, { subscriber: { entitlements: { premium: { ...dates, product_identifier: "votic_plus" } }, subscriptions: { votic_plus: { ...dates, store: "play_store", product_plan_identifier: "monthly" } } } });
  };
  /** The subscription service forgets a customer, or can't be reached. */
  const forget = async () => (state().deletes ? json(200, {}) : json(503, {}));
  /** Answers a question about a document with its first sentence. */
  const provider = async (_url, options) => {
    if (!state().answers) return json(503, { error: { code: "server_error" } });
    const { document } = JSON.parse(JSON.parse(options.body).input);
    const quote = document.sections[0].text.split(/(?<=[.!?])\s/)[0];
    const text = JSON.stringify({ answer: `It begins with: ${quote}`, sectionIndex: 0, sectionTitle: document.sections[0].heading, quote });
    return json(200, { status: "completed", output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text }] }], usage: { input_tokens: 10, output_tokens: 10, total_tokens: 20 } });
  };
  const votic = create_votic_handler({
    env: { OPENAI_API_KEY: "stand-in", REVENUECAT_SECRET_API_KEY: "stand-in" },
    authorize: sign_in.authorize,
    revenue_cat_fetch_impl: subscriber,
    account_deletion_fetch_impl: forget,
    fetch_impl: provider,
  });
  const server = createServer((request, response) => {
    const path = String(request.url).split("?")[0];
    response.on("close", () => console.log(request.method, path, response.statusCode));
    if (sign_in.answers(path)) return sign_in.handle(request, response, path);
    return votic(request, response);
  });
  server.on("close", votic.close);
  return server;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = () => JSON.parse(readFileSync(process.argv[2], "utf8"));
  create_device_server(read).listen(Number(process.argv[3] ?? 4173), "127.0.0.1", () => console.log("ready"));
}
