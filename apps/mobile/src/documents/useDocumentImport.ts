import { useImportSave } from "./useImportSave";
import { randomUUID } from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { RefObject, useEffect, useRef, useState } from "react";
import { Alert, Text, View } from "react-native";
import { RetryableError } from "../api/retryableError";
import { useDocumentTransition } from "../navigation/DocumentTransitionProvider";
import { useVoticPurpose } from "../personalization/PurposeProvider";
import { IMPORT_TYPES, is_page_photo, validate_import } from "./importDocument";
import { read_imported_text } from "./readImportedText";
import { show_pictures_notice } from "./picturesNotice";
import { UnfinishedScanError, useOcrReview } from "./OcrReviewProvider";
import { useImportSession } from "./useImportSession";
import { remove_import_temp } from "./importCache";
import { FreeDocumentLimitError, useDocumentLibrary } from "./DocumentLibraryProvider";

/** `can_retry`: the file is fine as far as Votic knows, so the same one can be sent again. */
export type ImportFailure = { name: string | null; message: string; can_retry: boolean };
/** `reference` stays with the file, so a page that was read but whose text got lost is not paid for twice. */
type PickedFile = DocumentPicker.DocumentPickerAsset & { reference: string };

function drop_copy(file: PickedFile | null) {
  if (!file) return;
  try {
    remove_import_temp(file.uri);
  } catch {
    /* Retried by account cache cleanup. */
  }
}

/**
 * Picks a file, reads it, adds it to the library, and opens it in the Reader from `sourceRef`.
 * By default a failure shows an alert; screens that show failures inline pass `inlineErrors`.
 */
export function useDocumentImport(sourceRef: RefObject<View | null>, { inlineErrors = false } = {}) {
  const saveImported = useImportSave();
  const { ensure_can_add_document } = useDocumentLibrary();
  const ocrReview = useOcrReview();
  const session = useImportSession();
  const { defaultPlaybackRate } = useVoticPurpose();
  const transition = useDocumentTransition();
  const [importing, setImporting] = useState(false);
  /** The file being read, shown while Votic extracts its text. */
  const [processingName, setProcessingName] = useState<string | null>(null);
  const [failure, setFailure] = useState<ImportFailure | null>(null);
  /** The copy of a file that failed for a reason that can pass, kept so it can be sent again without the picker. */
  const kept = useRef<PickedFile | null>(null);
  function release_kept() {
    drop_copy(kept.current);
    kept.current = null;
  }
  useEffect(
    () => () => {
      drop_copy(kept.current);
      kept.current = null;
    },
    [],
  );

  /** Keeps a copy that can be sent again, and leaves nothing for the caller to clean up. */
  function keep_for_retry(copy: PickedFile | null) {
    if (!inlineErrors) return copy;
    kept.current = copy;
    return null;
  }

  /** Tells the person why an import failed; reaching the Free document limit already showed its own sheet. */
  function report_failure(error: unknown, name: string | null) {
    if (error instanceof FreeDocumentLimitError) return;
    const message = error instanceof Error ? error.message : "Votic could not read this document.";
    if (inlineErrors) setFailure({ name, message, can_retry: kept.current !== null });
    else if (error instanceof UnfinishedScanError)
      Alert.alert("Finish your saved scan first", message, [
        { text: "Not now", style: "cancel" },
        { text: "Resume review", onPress: ocrReview.resume },
      ]);
    else Alert.alert("Could not import document", message);
  }

  /** Asks for a file, or sends `again`, the one that failed. */
  async function import_document(again?: PickedFile) {
    const job = session.start();
    if (!job) return;
    // From here the file is this attempt's to clean up; one that was kept for another try is no longer needed.
    if (again) kept.current = null;
    else release_kept();
    setImporting(true);
    setFailure(null);
    let name: string | null = null;
    let copy: PickedFile | null = null;
    try {
      const asset = again ?? (await job.away(pick_file));
      if (!asset) return;
      copy = asset;
      if (!job.current()) return;
      name = asset.name;
      setProcessingName(asset.name);
      validate_import({ name: asset.name, size: asset.size, uri: asset.uri, mimeType: asset.mimeType });
      ensure_can_add_document();
      // A photo needs a text review afterwards; check that one can open before paying for text recognition.
      if (is_page_photo(asset.name)) ocrReview.ensure_available();
      const response = await fetch(asset.uri, { signal: job.signal });
      if (!response.ok)
        throw new Error("Votic could not access this file. Please choose it again from your device.");
      let picture_pages = 0;
      const text = await read_imported_text(
        asset.name,
        await response.arrayBuffer(),
        job.signal,
        (pages) => {
          picture_pages = pages;
        },
        asset.reference,
      );
      if (!job.current()) return;
      const saved = await saveImported(asset.name, text, defaultPlaybackRate);
      if (saved && job.current()) {
        open_from(sourceRef, transition);
        show_pictures_notice(picture_pages);
      }
    } catch (error) {
      if (!job.current()) return;
      if (error instanceof RetryableError) copy = keep_for_retry(copy);
      report_failure(error, name);
    } finally {
      drop_copy(copy);
      job.finish();
      setImporting(false);
      setProcessingName(null);
    }
  }

  return {
    importing,
    processingName,
    failure,
    dismiss_failure: () => {
      release_kept();
      setFailure(null);
    },
    retry_import: () => (kept.current ? import_document(kept.current) : Promise.resolve()),
    importDocument: () => import_document(),
  };
}

async function pick_file(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: Object.keys(IMPORT_TYPES),
    copyToCacheDirectory: true,
    multiple: false,
  });
  return result.canceled ? null : { ...result.assets[0], reference: randomUUID() };
}

/** Grows the Reader out of `sourceRef`, or opens it directly when there is nothing on screen to grow from. */
export function open_from(
  sourceRef: RefObject<View | null>,
  transition: ReturnType<typeof useDocumentTransition>,
  params?: Record<string, string>,
  heading?: { text: string; node: Text | null },
) {
  const target = params ? { pathname: "/reader" as const, params } : "/reader";
  const source = sourceRef.current;
  if (!source) {
    router.push(target);
    return;
  }
  source.measureInWindow((x, y, width, height) => {
    if (!heading?.node) {
      transition.open_reader({ x, y, width, height }, () => router.push(target));
      return;
    }
    heading.node.measureInWindow((tx, ty, tw, th) =>
      transition.open_reader(
        { x, y, width, height, heading: { text: heading.text, x: tx, y: ty, width: tw, height: th } },
        () => router.push(target),
      ),
    );
  });
}
