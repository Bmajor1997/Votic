import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { ask_votic, type ExplanationStyle } from "../api/voticApi";
import type { prepare_ask_request } from "./askVoticContext";

type AskRequest = ReturnType<typeof prepare_ask_request>;
/** The question stays on screen with Try again, like a question that never reached the server. */
export const NO_ANSWER_MESSAGE =
  "Votic couldn't answer. The problem is on our side, and your question is still here.";
type Attempt = { question: string; request: AskRequest; style: ExplanationStyle; id: string };

/** Asks a question. A retry sends the very same request, so an answer that got lost isn't charged again. */
export function useAskOnce() {
  /** The question that got no answer, so it can be asked again without typing it. */
  const [unanswered, setUnanswered] = useState("");
  /** The last failure was a summary, so trying again summarizes instead of asking the last question. */
  const [summaryFailed, setSummaryFailed] = useState(false);
  const kept = useRef<Attempt | null>(null);
  async function ask_once(
    question: string,
    retry: boolean,
    prepare: () => AskRequest,
    style: ExplanationStyle,
  ) {
    const attempt =
      retry && kept.current?.question === question
        ? kept.current
        : { question, request: prepare(), style, id: randomUUID() };
    kept.current = attempt;
    const { request } = attempt;
    const answer = await ask_votic(
      question,
      request.document,
      request.history,
      attempt.style,
      "ask-votic",
      attempt.id,
    );
    if (answer.retryable) throw new Error(NO_ANSWER_MESSAGE);
    if (kept.current === attempt) kept.current = null;
    return { request, answer };
  }
  return { unanswered, setUnanswered, summaryFailed, setSummaryFailed, ask_once };
}
