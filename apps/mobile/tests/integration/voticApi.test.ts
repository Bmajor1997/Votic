import { AI_CONSENT_VERSION, register_ai_consent } from "../../src/api/aiConsent";
import { beforeEach, afterEach, describe, expect, it, jest } from "@jest/globals";
import { set_auth_token_provider } from "../../src/api/authToken";
import { on_remote_account_deletion } from "../../src/storage/accountDeletion";
import {
  ask_votic,
  extract_document,
  report_ai_answer,
  check_voice_question_availability,
  transcribe_voice_question,
  check_account_status,
  scan_document_image,
} from "../../src/api/voticApi";
import { RetryableError } from "../../src/api/retryableError";

const realFetch = global.fetch;
beforeEach(() => register_ai_consent(async () => true));
afterEach(() => {
  register_ai_consent(null);
  global.fetch = realFetch;
  set_auth_token_provider(null);
  on_remote_account_deletion(null);
});

describe("Votic API requests", () => {
  it("does not apply a delayed deletion response to a replacement account session", async () => {
    const oldSession = jest.fn();
    const newSession = jest.fn();
    on_remote_account_deletion(oldSession);
    set_auth_token_provider(async () => "account-a-token");
    let complete!: (response: Response) => void;
    global.fetch = jest.fn(
      async () =>
        new Promise<Response>((resolve) => {
          complete = resolve;
        }),
    ) as typeof fetch;
    const pending = check_account_status();
    await jest.advanceTimersByTimeAsync(0);
    on_remote_account_deletion(null);
    on_remote_account_deletion(newSession);
    set_auth_token_provider(async () => "account-b-token");
    complete(new Response(JSON.stringify({ code: "ACCOUNT_DELETED" }), { status: 403 }));
    await pending;
    expect(oldSession).not.toHaveBeenCalled();
    expect(newSession).not.toHaveBeenCalled();
  });
  it("still notifies the same account session of its confirmed remote deletion", async () => {
    const session = jest.fn();
    on_remote_account_deletion(session);
    set_auth_token_provider(async () => "current-token");
    global.fetch = jest.fn(
      async () => new Response(JSON.stringify({ code: "ACCOUNT_DELETED" }), { status: 403 }),
    ) as typeof fetch;
    await check_account_status();
    expect(session).toHaveBeenCalledTimes(1);
  });
  it("allows PDF OCR to finish after 30 seconds and cancels at 45 seconds", async () => {
    let signal: AbortSignal | null | undefined;
    let finish!: (value: Response) => void;
    global.fetch = jest.fn(async (_url: unknown, init?: RequestInit) => {
      signal = init?.signal;
      return new Promise<Response>((resolve) => {
        finish = resolve;
      });
    }) as typeof fetch;
    const pending = extract_document("mixed.pdf", new ArrayBuffer(4));
    await jest.advanceTimersByTimeAsync(40_000);
    expect(signal?.aborted).toBe(false);
    finish(new Response(JSON.stringify({ text: "Both pages" })));
    expect(await pending).toBe("Both pages");
    const outcome = expect(extract_document("mixed.pdf", new ArrayBuffer(4))).rejects.toThrow(
      "took too long",
    );
    await jest.advanceTimersByTimeAsync(45_000);
    await outcome;
    expect(signal?.aborted).toBe(true);
  });

  it("tells a refusal that may pass from one that will not", async () => {
    const refuse = (status: number, code?: string) => {
      global.fetch = jest.fn(
        async () => new Response(JSON.stringify({ error: "Refused.", code }), { status }),
      ) as typeof fetch;
    };
    const requests = [
      () => ask_votic("Summarize"),
      () => extract_document("scan.pdf", new ArrayBuffer(4)),
      () => scan_document_image("page.jpg", new ArrayBuffer(4)),
    ];
    for (const request of requests) {
      for (const [status, code] of [[503], [429, "AI_REQUEST_PENDING"]] as [number, string?][]) {
        refuse(status, code);
        await expect(request()).rejects.toBeInstanceOf(RetryableError);
      }
      refuse(429, "AI_CREDITS_EXHAUSTED");
      const refused = await request().catch((error: unknown) => error);
      expect(refused).toBeInstanceOf(Error);
      expect(refused).not.toBeInstanceOf(RetryableError);
    }
  });

  it("reports how many PDF pages have pictures that weren't read, and nothing for a PDF without any", async () => {
    const seen = jest.fn();
    for (const extra of [{ picturePages: 3 }, {}, { picturePages: "3" }]) {
      global.fetch = jest.fn(
        async () => new Response(JSON.stringify({ text: "Words", ...extra })),
      ) as typeof fetch;
      expect(await extract_document("report.pdf", new ArrayBuffer(4), undefined, seen)).toBe("Words");
    }
    expect(seen.mock.calls).toEqual([[3]]);
  });

  it("authenticates reports and sends only the bounded answer, reason and consent", async () => {
    const fetchMock = jest.fn(
      async (_url: unknown, _init?: RequestInit) =>
        new Response(JSON.stringify({ id: "report-id" }), { status: 201 }),
    );
    global.fetch = fetchMock as typeof fetch;
    await expect(report_ai_answer("Answer", "other")).rejects.toThrow("Sign in to report");
    expect(fetchMock).not.toHaveBeenCalled();
    set_auth_token_provider(async () => "id-token");
    await report_ai_answer("a".repeat(9000), "harmful");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/api/report-answer");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer id-token");
    expect(JSON.parse(String(init?.body))).toEqual({
      answer: "a".repeat(8000),
      reason: "harmful",
      consent: true,
    });
  });

  it("rejects oversized multibyte context before refreshing credentials or sending it", async () => {
    const token = jest.fn(async () => "id-token");
    set_auth_token_provider(token);
    const fetchMock = jest.fn(async () => new Response("{}"));
    global.fetch = fetchMock as typeof fetch;
    await expect(
      ask_votic("Summarize", {
        title: "Conversation",
        sections: [{ heading: "Transcript", text: "漢".repeat(200_000) }],
      }),
    ).rejects.toThrow("too long");
    expect(token).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("times out a stalled token refresh and never sends a late request", async () => {
    let finish!: (token: string) => void;
    set_auth_token_provider(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    const fetchMock = jest.fn(async () => new Response("{}"));
    global.fetch = fetchMock as typeof fetch;
    const outcome = expect(ask_votic("Hello")).rejects.toThrow("Votic took too long to respond");
    await jest.advanceTimersByTimeAsync(20_000);
    await outcome;
    finish("late-token");
    await jest.advanceTimersByTimeAsync(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("times out a stalled response body and can make another request afterwards", async () => {
    let signal: AbortSignal | null | undefined;
    global.fetch = jest.fn(async (_url: unknown, init?: RequestInit) => {
      signal = init?.signal;
      return { ok: true, json: () => new Promise(() => {}) } as unknown as Response;
    }) as typeof fetch;
    const outcome = expect(ask_votic("Hello")).rejects.toThrow("Votic took too long to respond");
    await jest.advanceTimersByTimeAsync(20_000);
    await outcome;
    expect(signal?.aborted).toBe(true);
    global.fetch = jest.fn(async () => new Response(JSON.stringify({ answer: "Recovered" }))) as typeof fetch;
    expect((await ask_votic("Try again")).answer).toBe("Recovered");
  });

  it("labels Catch Me Up on the existing authenticated Ask Votic route", async () => {
    const fetchMock = jest.fn(
      async (_url: unknown, _init?: RequestInit) =>
        new Response(JSON.stringify({ answer: "Overview" }), { status: 200 }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    await ask_votic("Catch me up", undefined, [], "adaptive", "catch-me-up");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ feature: "catch-me-up" });
  });

  it("sends voice bytes only to the authenticated backend and reports allowance errors", async () => {
    set_auth_token_provider(async () => "id-token");
    const fetchMock = jest.fn(
      async (_url: unknown, _init?: RequestInit) =>
        new Response(JSON.stringify({ text: "What does this mean?" }), { status: 200 }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    const bytes = new ArrayBuffer(44);
    try {
      expect(await transcribe_voice_question(bytes)).toBe("What does this mean?");
      const [url, init] = fetchMock.mock.calls[0];
      expect(String(url)).toContain("/api/transcribe-question");
      expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer id-token");
      expect((init?.headers as Record<string, string>)["Content-Type"]).toBe("audio/wav");
      expect(init?.body).toBe(bytes);
      global.fetch = jest.fn(
        async () => new Response(JSON.stringify({ error: "Monthly allowance reached" }), { status: 429 }),
      ) as typeof fetch;
      await expect(transcribe_voice_question(bytes)).rejects.toThrow("Monthly allowance reached");
    } finally {
      set_auth_token_provider(null);
    }
  });
  it("requires sign-in before voice upload and checks backend readiness", async () => {
    const fetchMock = jest.fn(async () => new Response(JSON.stringify({ ready: true })));
    global.fetch = fetchMock as typeof fetch;
    await expect(transcribe_voice_question(new ArrayBuffer(44))).rejects.toThrow("Sign in");
    expect(fetchMock).not.toHaveBeenCalled();
    set_auth_token_provider(async () => "id-token");
    await check_voice_question_availability();
    expect(fetchMock.mock.calls).toHaveLength(1);
  });

  it("cancels during stalled credential refresh without uploading later", async () => {
    let finish!: (token: string) => void;
    set_auth_token_provider(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const fetchMock = jest.fn(async () => new Response("{}"));
    global.fetch = fetchMock as typeof fetch;
    const controller = new AbortController();
    const outcome = expect(
      transcribe_voice_question(new ArrayBuffer(44), controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
    await jest.advanceTimersByTimeAsync(0);
    controller.abort();
    await outcome;
    finish("late-token");
    await jest.advanceTimersByTimeAsync(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gives up with a clear message when the server never responds", async () => {
    let signal: AbortSignal | undefined;
    global.fetch = jest.fn((_url: unknown, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) =>
        signal?.addEventListener("abort", () =>
          reject(Object.assign(new Error("Aborted"), { name: "AbortError" })),
        ),
      );
    }) as typeof fetch;
    const outcome = expect(ask_votic("How do I upload?")).rejects.toThrow("Votic took too long to respond");
    // The async variant lets the request read its sign-in token before fetch starts.
    await jest.advanceTimersByTimeAsync(19_999);
    expect(signal?.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await outcome;
    expect(signal?.aborted).toBe(true);
  });

  it("sends the signed-in person's token and a non-default explanation style", async () => {
    set_auth_token_provider(async () => "id-token");
    const fetchMock = jest.fn(
      async (_url: unknown, _init?: RequestInit) =>
        new Response(JSON.stringify({ answer: "Here you go." }), { status: 200 }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    await ask_votic("Explain this", undefined, [], "simple");
    set_auth_token_provider(null);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer id-token");
    expect(JSON.parse(String(init.body))).toMatchObject({ explanationStyle: "simple" });
  });

  it("reports a connection failure without leaking the raw error", async () => {
    global.fetch = jest.fn(() => Promise.reject(new TypeError("Network request failed"))) as typeof fetch;
    await expect(ask_votic("How do I upload?")).rejects.toThrow(
      "Votic could not connect. Check your connection and try again.",
    );
  });
});

it("blocks content transmission while consent is pending or declined, and carries the accepted version", async () => {
  const network = jest.fn(async () => new Response(JSON.stringify({ answer: "ok" })));
  global.fetch = network as typeof fetch;
  const credentials = jest.fn(async () => "token");
  set_auth_token_provider(credentials);
  let decide!: (value: boolean) => void;
  register_ai_consent(
    () =>
      new Promise((resolve) => {
        decide = resolve;
      }),
  );
  const request = ask_votic("Private question");
  expect(network).not.toHaveBeenCalled();
  expect(credentials).not.toHaveBeenCalled();
  decide(false);
  await expect(request).rejects.toThrow(/declined/);
  expect(network).not.toHaveBeenCalled();
  register_ai_consent(async () => true);
  await ask_votic("Allowed question");
  expect((network.mock.calls[0] as unknown as [string, RequestInit])[1].headers).toMatchObject({
    "X-Votic-AI-Consent": AI_CONSENT_VERSION,
  });
  register_ai_consent(null);
  await expect(extract_document("scan.pdf", new ArrayBuffer(4))).rejects.toThrow(/declined/);
  expect(network).toHaveBeenCalledTimes(1);
});
