import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { RetryableError } from "../api/retryableError";
import { ask_votic, type ExplanationStyle } from "../api/voticApi";
import type { AskRequest } from "./askVoticContext";

type Feature = "ask-votic" | "summary";
/** The question or conversation stays on screen with Try again, like one that never reached the server. */
export const NO_ANSWER_MESSAGES: Record<Feature, string> = {
  "ask-votic": "Votic couldn't answer. The problem is on our side, and your question is still here.",
  summary: "Votic couldn't summarize this. The problem is on our side, and your conversation is still here.",
};
type Attempt = {
  question: string;
  request: AskRequest;
  style: ExplanationStyle;
  feature: Feature;
  id: string;
};
/** A summary that failed: "again" when another try may work, "final" when it would only fail the same way. */
export type SummaryFailure = "again" | "final" | null;

export function summary_failure(error: unknown): SummaryFailure {
  return error instanceof RetryableError ? "again" : "final";
}

/** Asks a question or for a summary. A retry sends the very same request, so a lost answer isn't charged again. */
export function useAskOnce() {
  /** The question that got no answer, so it can be asked again without typing it. */
  const [unanswered, setUnanswered] = useState("");
  /** Set while the last failure was a summary, so trying again never asks the last question instead. */
  const [summaryFailed, setSummaryFailed] = useState<SummaryFailure>(null);
  const kept = useRef<Attempt | null>(null);
  async function ask_once(
    question: string,
    retry: boolean,
    prepare: () => AskRequest,
    style: ExplanationStyle,
    feature: Feature = "ask-votic",
  ) {
    const attempt =
      retry && kept.current?.question === question && kept.current.feature === feature
        ? kept.current
        : { question, request: prepare(), style, feature, id: randomUUID() };
    kept.current = attempt;
    const { request } = attempt;
    const answer = await ask_votic(
      question,
      request.document,
      request.history,
      attempt.style,
      feature,
      attempt.id,
    );
    if (answer.retryable) throw new RetryableError(NO_ANSWER_MESSAGES[feature]);
    if (kept.current === attempt) kept.current = null;
    return { request, answer };
  }
  return { unanswered, setUnanswered, summaryFailed, setSummaryFailed, ask_once };
}
