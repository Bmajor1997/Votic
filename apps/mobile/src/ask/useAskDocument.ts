import { useState } from "react";
import { readable_documents, VoticDocument } from "../documents/types";

/** What someone picked in Ask Votic, and which opening of which document was the last one then. */
type Choice = {
  /** Null for help with Votic. */
  id: string | null;
  opening: string;
};

/**
 * The document Ask Votic asks about: the one picked here, else the one opened last. Opening a document moves Ask
 * Votic to it. Picking one here only points Ask Votic at it: it is not opened, and its place and dates stay.
 */
export function useAskDocument(documents: VoticDocument[]) {
  const [choice, setChoice] = useState<Choice | null>(null);
  const latest = documents_to_ask(documents)[0] ?? null;
  const opening = `${latest?.id}:${latest?.lastOpenedAt}`;
  const picked = documents.find((document) => document.id === choice?.id) ?? null;
  const standing = choice?.opening === opening && (picked || choice.id === null);
  return {
    document: standing ? picked : latest,
    choose: (id: string | null) => setChoice({ id, opening }),
  };
}

/** The documents to choose from, the ones opened last first. */
export function documents_to_ask(documents: VoticDocument[]) {
  return readable_documents(documents).sort(
    (a, b) => (b.lastOpenedAt || b.updatedAt) - (a.lastOpenedAt || a.updatedAt),
  );
}
