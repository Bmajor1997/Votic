// The workloads of check_performance.mjs. Only this repository's sample files, and no provider is contacted.
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Starts a server of this repository and waits for its first answer. */
async function start(file, port, path, env) {
  const began = performance.now();
  const child = spawn(process.execPath, [file], {
    env: { ...process.env, ...env },
    stdio: "ignore",
  });
  const ended = new Promise((done) => child.once("exit", done));
  for (;;) {
    if (child.exitCode !== null) throw new Error(`${file} did not start`);
    const answer = await fetch(`http://127.0.0.1:${port}${path}`).catch(
      () => null,
    );
    if (answer?.ok) break;
    await new Promise((done) => setTimeout(done, 5));
  }
  const took = performance.now() - began;
  return {
    took,
    stop: () => {
      child.kill();
      return ended;
    },
  };
}
const folder = () => mkdtempSync(join(tmpdir(), "performance-"));
const remove = (path) => rmSync(path, { recursive: true, force: true });
const PORT = 14390;
const WORDS = 100_000;

export const workloads = [
  {
    name: "The server starts and answers",
    capability: "VOTIC-IMPORT-001",
    data: "no stored data",
    unit: "ms",
    method: "Start votic_server.js and wait for /healthz",
    repeats: 12,
    prepare: async () => ({
      once: async () => {
        const server = await start("votic_server.js", PORT, "/healthz", { PORT: String(PORT), VOTIC_HOST: "127.0.0.1" });
        await server.stop();
        return server.took;
      },
    }),
  },
  {
    name: "A PDF is read",
    capability: "VOTIC-IMPORT-001",
    data: "code_checks/fixtures/pdf/two-column-mixed-fonts.pdf",
    unit: "ms",
    method: "parse_document_isolated, in its own process as on the server",
    repeats: 12,
    prepare: async () => {
      const { parse_document_isolated } = await import("../app_parts/document_parser.js");
      const file = readFileSync("code_checks/fixtures/pdf/two-column-mixed-fonts.pdf");
      return {
        once: async () => {
          const began = performance.now();
          await parse_document_isolated("sample.pdf", file);
          return performance.now() - began;
        },
      };
    },
  },
  {
    name: "A long book is prepared for reading",
    capability: "VOTIC-READ-001",
    data: "100,000 words in sentences of 12",
    unit: "ms",
    method: "split_passages, as the app does when a document opens",
    repeats: 20,
    warm: 3,
    prepare: async () => {
      const { split_passages } = await import("../apps/mobile/src/documents/passages.ts");
      const text = Array.from({ length: WORDS / 12 }, (_, i) => `Sentence ${i} has exactly twelve plain words so the reader can follow.`).join(" ");
      return {
        once: () => {
          const began = performance.now();
          split_passages(text);
          return performance.now() - began;
        },
      };
    },
  },
];
