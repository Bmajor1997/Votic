import { RetryableError } from "./retryableError";
import { AI_CONTENT_PATHS, AI_CONSENT_VERSION, require_ai_consent } from "./aiConsent";
import { allowance_notifier } from "../subscription/allowanceNotice";
import { AI_USAGE_PATHS, AiUsage, notify_ai_usage_changed, parse_ai_usage } from "../subscription/aiUsage";
import type { FounderOffer } from "../subscription/subscriptionTypes";
import { founder_offer_from } from "../subscription/founderText";
import Constants from "expo-constants";
import { client_headers, resolve_api_url } from "./apiConfig";
import { auth_headers } from "./authToken";
import { remote_account_deletion_notifier } from "../storage/accountDeletion";

import { assert_help_request_size, help_request_body, type ExplanationStyle } from "./helpRequest";
export type { ExplanationStyle } from "./helpRequest";

const API_TIMEOUT_MS = 20_000;
function development_host_uri(constants: typeof Constants = Constants) {
  const legacy = constants as typeof Constants & {
    expoGoConfig?: { debuggerHost?: string };
    manifest2?: { extra?: { expoClient?: { hostUri?: string } } };
  };
  return (
    constants.expoConfig?.hostUri ||
    legacy.expoGoConfig?.debuggerHost ||
    legacy.manifest2?.extra?.expoClient?.hostUri
  );
}
export function votic_api_url() {
  return resolve_api_url({
    isDevelopment: __DEV__,
    configuredUrl: process.env.EXPO_PUBLIC_VOTIC_API_URL,
    developmentHostUri: development_host_uri(),
  });
}

async function api_fetch(
  path: string,
  init: RequestInit,
  timeoutMs = API_TIMEOUT_MS,
  signal?: AbortSignal,
  requireSignIn: boolean | string = false,
) {
  // Before credentials are refreshed, a body is uploaded, or a provider request can start.
  if (AI_CONTENT_PATHS.includes(path)) await require_ai_consent(signal);
  const signInMessage = typeof requireSignIn === "string" ? requireSignIn : "Sign in to use voice questions.";
  const notify_allowance = allowance_notifier();
  const notify_deletion = remote_account_deletion_notifier();
  const url = votic_api_url() + path;
  const controller = new AbortController();
  let reject_cancellation: (error: Error) => void = () => {};
  const cancellation = new Promise<never>((_resolve, reject) => {
    reject_cancellation = reject;
  });
  const abort = () => {
    controller.abort();
    reject_cancellation(Object.assign(new Error("Aborted"), { name: "AbortError" }));
  };
  signal?.addEventListener("abort", abort);
  if (signal?.aborted) abort();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
    }, timeoutMs);
  });
  // Race the whole operation: refreshing credentials and reading the body must also finish in time.
  const request = async () => {
    const auth = await auth_headers();
    if (requireSignIn && !auth.Authorization) throw new Error(signInMessage);
    if (controller.signal.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
    const response = await fetch(url, {
      ...init,
      headers: {
        ...client_headers(process.env.EXPO_PUBLIC_VOTIC_CLIENT_KEY),
        ...auth,
        ...(AI_CONTENT_PATHS.includes(path) ? { "X-Votic-AI-Consent": AI_CONSENT_VERSION } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
      signal: controller.signal,
    });
    const result = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (response.status === 403 && result.code === "ACCOUNT_DELETED") notify_deletion();
    if (!response.ok) notify_allowance(result);
    if (AI_USAGE_PATHS.includes(path)) notify_ai_usage_changed();
    return { ok: response.ok, status: response.status, result };
  };
  try {
    return await Promise.race([request(), timeout, cancellation]);
  } catch (error) {
    if (signal?.aborted) throw Object.assign(new Error("Voice input canceled."), { name: "AbortError" });
    if (error instanceof Error && error.message === signInMessage) throw error;
    if (error instanceof Error && error.name === "AbortError")
      throw new RetryableError("Votic took too long to respond. Check your connection and try again.");
    // Test builds say which address failed and why, so a setup problem takes one look to find.
    const detail =
      __DEV__ && process.env.NODE_ENV !== "test"
        ? ` (${url}: ${error instanceof Error ? error.message : String(error)})`
        : "";
    throw new RetryableError(`Votic could not connect. Check your connection and try again.${detail}`);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
function server_error(result: Record<string, unknown>, fallback: string) {
  return typeof result.error === "string" && result.error.trim() ? result.error : fallback;
}
/**
 * A refused request. A fault on the server (any 5xx) can pass, and so does an earlier try that is still being
 * finished, so the same request can be sent again.
 */
function service_error(response: { status: number; result: Record<string, unknown> }, fallback: string) {
  const message = server_error(response.result, fallback);
  return response.status >= 500 || response.result.code === "AI_REQUEST_PENDING"
    ? new RetryableError(message)
    : new Error(message);
}
/** `reference` names one file. Sending it again with the file keeps a result that got lost from being charged twice. */
function upload_headers(name: string, reference?: string) {
  return {
    "Content-Type": "application/octet-stream",
    "X-Votic-Filename": encodeURIComponent(name),
    ...(reference ? { "X-Votic-Request-Id": reference } : {}),
  };
}

export async function account_deletion_request(phase: "prepare" | "complete", token?: string) {
  const response = await api_fetch(
    "/api/delete-account",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ phase }),
    },
    API_TIMEOUT_MS,
    undefined,
    "Sign in before deleting your account.",
  );
  if (!response.ok) {
    const error = new Error(
      server_error(response.result, "Votic could not finish deleting your account. Please retry."),
    ) as Error & { code?: string };
    if (response.result.code === "REAUTH_REQUIRED") error.code = "auth/requires-recent-login";
    throw error;
  }
  if (response.result[phase === "prepare" ? "ready" : "deleted"] !== true)
    throw new Error("Votic could not confirm account deletion. Please retry.");
}

export type ServerAccess = {
  uid: string;
  allowed: boolean;
  beta: boolean;
  founderOffer?: FounderOffer | null;
};

export async function check_server_access(): Promise<ServerAccess> {
  const response = await api_fetch("/api/access", { method: "POST" }, API_TIMEOUT_MS, undefined, true);
  if (!response.ok) throw new Error(server_error(response.result, "Access could not be checked."));
  if (
    typeof response.result.uid !== "string" ||
    typeof response.result.allowed !== "boolean" ||
    typeof response.result.beta !== "boolean"
  )
    throw new Error("Access could not be checked.");
  return {
    uid: response.result.uid,
    allowed: response.result.allowed,
    beta: response.result.beta,
    founderOffer: founder_offer_from(response.result.founderOffer),
  };
}

export async function check_account_status() {
  await api_fetch("/api/account-status", { method: "POST" });
}

/** `on_picture_pages` is given how many pages have pictures whose words, if any, are not in the text. */
export async function extract_document(
  name: string,
  bytes: ArrayBuffer,
  signal?: AbortSignal,
  on_picture_pages?: (pages: number) => void,
  reference?: string,
) {
  const response = await api_fetch(
    "/api/extract",
    {
      method: "POST",
      headers: upload_headers(name, reference),
      body: bytes,
    },
    45_000,
    signal,
  );
  const result = response.result;
  if (!response.ok) throw service_error(response, "Votic could not read this document.");
  if (typeof result.text !== "string" || !result.text.trim())
    throw new Error("This document does not contain readable text.");
  const pages = result.picturePages;
  if (typeof pages === "number" && Number.isSafeInteger(pages) && pages > 0) on_picture_pages?.(pages);
  return result.text;
}

export async function report_ai_answer(
  answer: string,
  reason: string,
  details?: { note: string; requestId: string },
): Promise<void> {
  const response = await api_fetch(
    "/api/report-answer",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        answer: answer.slice(0, 8000),
        reason,
        consent: true,
        ...(details ? { ...details, appVersion: Constants.expoConfig?.version ?? "unknown" } : {}),
      }),
    },
    API_TIMEOUT_MS,
    undefined,
    "Sign in to report an answer.",
  );
  if (!response.ok)
    throw new Error(server_error(response.result, "Votic could not send your report. Please try again."));
  if (typeof response.result.id !== "string")
    throw new Error("Votic could not confirm your report. Please try again.");
}

/** Only a bounded failure counter; no error text, stack, screen contents, or identifiers. */
export async function send_client_diagnostic(count: number) {
  const response = await api_fetch(
    "/api/client-event",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: "screen-render", count, consent: true }),
    },
    5000,
    undefined,
    true,
  );
  if (!response.ok || response.result.received !== true) throw new Error("Diagnostics could not be sent.");
}

export async function scan_document_image(
  name: string,
  bytes: ArrayBuffer,
  signal?: AbortSignal,
  reference?: string,
) {
  const response = await api_fetch(
    "/api/scan",
    {
      method: "POST",
      headers: upload_headers(name, reference),
      body: bytes,
    },
    45_000,
    signal,
  );
  const result = response.result;
  if (!response.ok)
    throw Object.assign(service_error(response, "Votic could not read this scanned page."), {
      code: typeof result.code === "string" ? result.code : undefined,
    });
  if (typeof result.text !== "string" || !result.text.trim())
    throw new Error("Votic could not find readable text in this scanned page.");
  return result.text.trim();
}

export type VoticAnswer = {
  answer: string;
  mode: string;
  sectionIndex: number | null;
  sectionTitle: string | null;
  /** The sentence the answer rests on, copied from the document and checked by the server; null when there isn't one. */
  quote?: string | null;
  /** The AI service failed, so the same question may be answered on another try. A limit notice never sets this. */
  retryable?: boolean;
};
export async function ask_votic(
  question: string,
  document?: { title: string; sections: { heading: string; text: string }[] },
  history: { role: "user" | "assistant"; text: string }[] = [],
  explanationStyle: ExplanationStyle = "adaptive",
  feature: "ask-votic" | "catch-me-up" | "summary" = "ask-votic",
  requestId?: string,
): Promise<VoticAnswer> {
  const body = help_request_body(question, document, history, explanationStyle, feature, requestId);
  assert_help_request_size(body);
  const response = await api_fetch("/api/help", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  const result = response.result;
  if (!response.ok) throw service_error(response, "Votic could not answer right now.");
  if (typeof result.answer !== "string" || !result.answer.trim())
    throw new Error("Votic returned an empty answer.");
  return {
    answer: result.answer.trim(),
    mode: String(result.mode || "built-in"),
    sectionIndex: Number.isInteger(result.sectionIndex) ? (result.sectionIndex as number) : null,
    sectionTitle: typeof result.sectionTitle === "string" ? result.sectionTitle : null,
    quote: typeof result.quote === "string" && result.quote.trim() ? result.quote.trim().slice(0, 300) : null,
    ...(result.retryable === true ? { retryable: true } : {}),
  };
}

export type ImportedWebPage = { title: string; text: string; url: string };
/** Foundation for a recorder: caller obtains consent and records <=60 s PCM WAV.
 * The transcript can be edited before submitting it through askVotic. Spoken output stays on device TTS.
 */
export async function check_voice_question_availability(signal?: AbortSignal): Promise<void> {
  const response = await api_fetch(
    "/api/voice-question-status",
    { method: "POST" },
    API_TIMEOUT_MS,
    signal,
    true,
  );
  if (!response.ok)
    throw new Error(server_error(response.result, "Voice questions are unavailable on this Votic server."));
  if (response.result.ready !== true) throw new Error("Update the Votic server to enable voice questions.");
}

export async function transcribe_voice_question(bytes: ArrayBuffer, signal?: AbortSignal): Promise<string> {
  const response = await api_fetch(
    "/api/transcribe-question",
    {
      method: "POST",
      headers: { "Content-Type": "audio/wav" },
      body: bytes,
    },
    45_000,
    signal,
    true,
  );
  const result = response.result;
  if (!response.ok) throw new Error(server_error(result, "Votic could not transcribe this voice question."));
  if (typeof result.text !== "string" || !result.text.trim() || result.text.length > 1000)
    throw new Error("Try a shorter voice question, or type it instead.");
  return result.text.trim();
}

export async function import_web_page(url: string, signal?: AbortSignal): Promise<ImportedWebPage> {
  const response = await api_fetch(
    "/api/import-url",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: url.trim() }),
    },
    30_000,
    signal,
  );
  const result = response.result;
  if (!response.ok) throw new Error(server_error(result, "Votic could not import that webpage."));
  if (typeof result.text !== "string" || !result.text.trim())
    throw new Error("Votic could not find readable text on that webpage.");
  return {
    title: typeof result.title === "string" && result.title.trim() ? result.title.trim() : "Web article",
    text: result.text.trim(),
    url: typeof result.url === "string" ? result.url : url.trim(),
  };
}

export type FeedbackInput = {
  category: "feature" | "bug";
  requestId: string;
  title: string;
  description: string;
  steps?: string;
  expected?: string;
  actual?: string;
};
/**
 * Why feedback wasn't accepted. `code` says what will help: AUTH_REQUIRED or AUTH_EXPIRED (signing in again),
 * AUTH_UNAVAILABLE (nothing the person can do; the service is unavailable), or undefined for other failures.
 */
export class FeedbackSubmitError extends Error {
  constructor(
    message: string,
    readonly code?: "AUTH_REQUIRED" | "AUTH_EXPIRED" | "AUTH_UNAVAILABLE",
  ) {
    super(message);
    this.name = "FeedbackSubmitError";
  }
}
const FEEDBACK_CODES = ["AUTH_REQUIRED", "AUTH_EXPIRED", "AUTH_UNAVAILABLE"] as const;
export async function submit_feedback(input: FeedbackInput) {
  const response = await api_fetch(
    "/api/feedback",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    API_TIMEOUT_MS,
    undefined,
    "Sign in to submit feedback.",
  );
  if (!response.ok) {
    const code = FEEDBACK_CODES.find((known) => known === response.result.code);
    throw new FeedbackSubmitError(
      server_error(response.result, "Feedback could not be sent. Please try again."),
      code,
    );
  }
  if (typeof response.result.id !== "string")
    throw new Error("Votic could not confirm your feedback. Please try again.");
  return response.result.id;
}

/** Server-verified product identity and optional higher-capacity products. Prices always come from the SDK. */
export type SubscriptionOptions = {
  current: { name: string; productId: string; store: "app_store" | "play_store" } | null;
  upgrades: { productId: string; name: string; capacityMultiplier: number | null }[];
};
export async function subscription_options(): Promise<SubscriptionOptions> {
  const response = await api_fetch(
    "/api/subscription-options",
    { method: "POST" },
    API_TIMEOUT_MS,
    undefined,
    "Sign in to view subscription options.",
  );
  if (!response.ok)
    throw new Error(server_error(response.result, "Subscription options are unavailable. Please try again."));
  const result = response.result;
  if (!Array.isArray(result.upgrades))
    throw new Error("Subscription options are unavailable. Please try again.");
  return result as SubscriptionOptions;
}

/** The signed-in account's AI usage, read from Votic's server. Never computed on the phone. */
export async function ai_usage(): Promise<AiUsage> {
  const response = await api_fetch(
    "/api/ai-usage",
    { method: "POST" },
    API_TIMEOUT_MS,
    undefined,
    "Sign in to see your AI usage.",
  );
  if (!response.ok)
    throw new Error(server_error(response.result, "Votic couldn't load your AI usage. Please try again."));
  return parse_ai_usage(response.result);
}
