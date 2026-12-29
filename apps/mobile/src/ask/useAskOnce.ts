import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { ask_votic, type ExplanationStyle } from "../api/voticApi";
import type { prepare_ask_request } from "./askVoticContext";

type AskRequest = ReturnType<typeof prepare_ask_request>;
type Attempt = { question: string; request: AskRequest; style: ExplanationStyle; id: string };

/** Asks a question. A retry sends the very same request, so an answer that got lost isn't charged again. */
export function useAskOnce() {
  /** The question that got no answer, so it can be asked again without typing it. */
  const [unanswered, setUnanswered] = useState("");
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
    if (kept.current === attempt) kept.current = null;
    return { request, answer };
  }
  return { unanswered, setUnanswered, ask_once };
}
