import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { Alert, StyleSheet } from "react-native";
import Documents from "../../app/(tabs)/documents";
import { RetryableError } from "../../src/api/retryableError";
import { remove_import_temp } from "../../src/documents/importCache";
import { extract_document, scan_document_image } from "../../src/api/voticApi";
import { router } from "../mocks/expoRouter";
import { create_document_store } from "../../src/documents/documentStorage";
import { render_with_providers } from "../renderWithProviders";

jest.mock("expo-crypto", () => ({
  ...jest.requireActual<typeof import("expo-crypto")>("expo-crypto"),
  randomUUID: jest.requireActual<typeof import("node:crypto")>("node:crypto").randomUUID,
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("../../src/api/voticApi", () => ({ extract_document: jest.fn(), scan_document_image: jest.fn() }));
jest.mock("../../src/documents/importCache", () => ({
  ...jest.requireActual<typeof import("../../src/documents/importCache")>("../../src/documents/importCache"),
  remove_import_temp: jest.fn(),
}));
const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});

describe("document import", () => {
  it("rejects a document that is too large even when the picker reports no size", async () => {
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [{ name: "big.pdf", uri: "file:///big.pdf", mimeType: "application/pdf", lastModified: 1 }],
    } as DocumentPicker.DocumentPickerResult);
    global.fetch = jest.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(26_000_000),
    })) as unknown as typeof fetch;
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await render_with_providers(<Documents />);
    await fireEvent.press(screen.getByRole("button", { name: "Add document" }));
    await fireEvent.press(screen.getByRole("button", { name: "Choose file or cloud storage" }));
    // The Documents page explains the failure in place, with a way to try again.
    expect(await screen.findByText("Couldn't add big.pdf")).toBeTruthy();
    expect(screen.getByText("Document is too large. The current limit is 25 MB.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Choose another file" })).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
    expect(extract_document).not.toHaveBeenCalled();
  });

  it("lets Android pick an RTF file labelled text/rtf, without opening the picker to every file type", async () => {
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
      canceled: false,
      assets: [
        {
          name: "Votic test.rtf",
          uri: "file:///notes.rtf",
          mimeType: "text/rtf",
          size: 202,
          lastModified: 1,
        },
      ],
    } as DocumentPicker.DocumentPickerResult);
    global.fetch = jest.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new TextEncoder().encode("{\\rtf1 Tides}").buffer,
    })) as unknown as typeof fetch;
    jest.mocked(extract_document).mockResolvedValue("The Moon's gravity causes two high tides each day.");
    await render_with_providers(<Documents />);
    await fireEvent.press(screen.getByRole("button", { name: "Add document" }));
    await fireEvent.press(screen.getByRole("button", { name: "Choose file or cloud storage" }));
    const { type } = jest.mocked(DocumentPicker.getDocumentAsync).mock.calls[0][0] as { type: string[] };
    expect(type).toEqual(expect.arrayContaining(["application/rtf", "text/rtf"]));
    // The filter still names each supported type rather than allowing anything.
    expect(type).not.toContain("*/*");
    expect(type.every((mime) => !mime.includes("*"))).toBe(true);
    await waitFor(() =>
      expect(extract_document).toHaveBeenCalledWith(
        "Votic test.rtf",
        expect.anything(),
        expect.anything(),
        expect.any(Function),
        expect.any(String),
      ),
    );
    await waitFor(() => expect(screen.getByText("Added to your library")).toBeTruthy());
  });
});

it("keeps import choices scrollable with bottom safe-area clearance and working destinations", async () => {
  await render_with_providers(<Documents />);
  await fireEvent.press(screen.getByRole("button", { name: "Add document" }));
  expect(screen.getByTestId("document-import-options")).toBeTruthy();
  expect(
    StyleSheet.flatten(screen.getByTestId("document-import-sheet").props.style).paddingBottom,
  ).toBeGreaterThan(34);
  expect(screen.getByRole("button", { name: "Import webpage" })).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Scan with camera" }));
  expect(router.push).toHaveBeenLastCalledWith("/scan");
  await fireEvent.press(screen.getByRole("button", { name: "Add document" }));
  await fireEvent.press(screen.getByRole("button", { name: "Import webpage" }));
  expect(router.push).toHaveBeenLastCalledWith("/import-web");
});

it("finishes the import even though the Android file picker sends Votic to the background", async () => {
  const { AppState } = jest.requireActual<typeof import("react-native")>("react-native");
  const app_state = (state: string) => {
    for (const [event, listener] of jest.mocked(AppState.addEventListener).mock.calls)
      if (event === "change") (listener as (next: string) => void)(state);
  };
  // While the system picker is open Android reports "background", then "active" once a file is chosen.
  jest.mocked(DocumentPicker.getDocumentAsync).mockImplementation(async () => {
    app_state("background");
    app_state("active");
    return {
      canceled: false,
      assets: [
        { name: "notes.txt", uri: "file:///notes.txt", mimeType: "text/plain", size: 40, lastModified: 1 },
      ],
    } as DocumentPicker.DocumentPickerResult;
  });
  global.fetch = jest.fn(async () => ({
    ok: true,
    arrayBuffer: async () => new TextEncoder().encode("Chapter one. The picker came and went.").buffer,
  })) as unknown as typeof fetch;
  await render_with_providers(<Documents />);
  await fireEvent.press(screen.getByRole("button", { name: "Add document" }));
  await fireEvent.press(screen.getByRole("button", { name: "Choose file or cloud storage" }));
  await waitFor(async () =>
    expect((await create_document_store("test-user").load_documents()).map((d) => d.plainText)).toEqual([
      "Chapter one. The picker came and went.",
    ]),
  );
  await waitFor(() => expect(screen.getByText("Added to your library")).toBeTruthy());
  expect(screen.queryByText(/Couldn't add/)).toBeNull();
});

it("imports BOM UTF-16 text through the picker without silently replacing Unicode", async () => {
  const expected = "Résumé — 日本語 😀\n\nSecond paragraph.";
  const bytes = new Uint8Array(2 + expected.length * 2);
  bytes.set([255, 254]);
  for (let at = 0; at < expected.length; at++) {
    bytes[2 + at * 2] = expected.charCodeAt(at) & 255;
    bytes[3 + at * 2] = expected.charCodeAt(at) >> 8;
  }
  jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
    canceled: false,
    assets: [
      {
        name: "unicode.txt",
        uri: "file:///unicode.txt",
        mimeType: "text/plain",
        size: bytes.length,
        lastModified: 1,
      },
    ],
  } as DocumentPicker.DocumentPickerResult);
  global.fetch = jest.fn(async () => ({
    ok: true,
    arrayBuffer: async () => bytes.buffer,
  })) as unknown as typeof fetch;
  await render_with_providers(<Documents />);
  await fireEvent.press(screen.getByRole("button", { name: "Add document" }));
  await fireEvent.press(screen.getByRole("button", { name: "Choose file or cloud storage" }));
  await waitFor(async () =>
    expect((await create_document_store("test-user").load_documents())[0]?.plainText).toBe(expected),
  );
});

it("does not send a picked photo for text recognition while a scan review is unfinished", async () => {
  const { store_ocr_review } = jest.requireActual<typeof import("../../src/documents/ocrReviewStorage")>(
    "../../src/documents/ocrReviewStorage",
  );
  await store_ocr_review("test-user", {
    id: "scan-review-saved",
    name: "Earlier scan.txt",
    pages: ["Earlier page."],
    playbackRate: 1,
    origin: "scan",
  });
  jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
    canceled: false,
    assets: [{ name: "page.jpg", uri: "file:///page.jpg", mimeType: "image/jpeg", size: 8, lastModified: 1 }],
  } as DocumentPicker.DocumentPickerResult);
  global.fetch = jest.fn(async () => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(8),
  })) as unknown as typeof fetch;
  await render_with_providers(<Documents />);
  await fireEvent.press(screen.getByRole("button", { name: "Add document" }));
  await fireEvent.press(screen.getByRole("button", { name: "Choose file or cloud storage" }));
  expect(await screen.findByText(/unfinished scan review/)).toBeTruthy();
  expect(scan_document_image).not.toHaveBeenCalled();
});

it("adds a text PDF and says when words in its pictures weren't read", async () => {
  jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({
    canceled: false,
    assets: [{ name: "report.pdf", uri: "file:///report.pdf", mimeType: "application/pdf", lastModified: 1 }],
  } as DocumentPicker.DocumentPickerResult);
  global.fetch = jest.fn(async () => ({
    ok: true,
    arrayBuffer: async () => new TextEncoder().encode("%PDF-1.4").buffer,
  })) as unknown as typeof fetch;
  jest.mocked(extract_document).mockImplementation(async (_name, _bytes, _signal, on_picture_pages) => {
    on_picture_pages?.(2);
    return "The quarterly report explains the plan.";
  });
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  await render_with_providers(<Documents />);
  await fireEvent.press(screen.getByRole("button", { name: "Add document" }));
  await fireEvent.press(screen.getByRole("button", { name: "Choose file or cloud storage" }));
  await waitFor(() =>
    expect(alert).toHaveBeenCalledWith(
      "Pictures weren't read",
      expect.stringContaining("2 pages have pictures"),
    ),
  );
  expect(screen.getByText("Added to your library")).toBeTruthy();
});

describe("a file that could not be imported", () => {
  const FILE = {
    name: "report.pdf",
    uri: "file:///report.pdf",
    mimeType: "application/pdf",
    lastModified: 1,
  };
  async function import_report() {
    jest.mocked(remove_import_temp).mockClear();
    jest.mocked(extract_document).mockReset();
    jest.mocked(DocumentPicker.getDocumentAsync).mockClear();
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValue({ canceled: false, assets: [FILE] });
    global.fetch = jest.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new TextEncoder().encode("%PDF-1.4").buffer,
    })) as unknown as typeof fetch;
  }
  async function pick() {
    await render_with_providers(<Documents />);
    await fireEvent.press(screen.getByRole("button", { name: "Add document" }));
    await fireEvent.press(screen.getByRole("button", { name: "Choose file or cloud storage" }));
  }

  it("is sent again without choosing it twice when the fault was Votic's", async () => {
    await import_report();
    jest
      .mocked(extract_document)
      .mockRejectedValueOnce(new RetryableError("Votic's document reader stopped before it finished."))
      .mockResolvedValueOnce("The quarterly report explains the plan.");
    await pick();
    await screen.findByText("Votic's document reader stopped before it finished.");
    expect(remove_import_temp).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByText("Added to your library")).toBeTruthy());
    expect(DocumentPicker.getDocumentAsync).toHaveBeenCalledTimes(1);
    expect(extract_document).toHaveBeenCalledTimes(2);
    // The same reference both times, so pages that were read but whose text got lost are not charged twice.
    const [first, second] = jest.mocked(extract_document).mock.calls.map((call) => call[4]);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).toBe(first);
    expect(remove_import_temp).toHaveBeenCalledWith(FILE.uri);
  });

  it("offers only another file when this one can't be read, and keeps no copy of it", async () => {
    await import_report();
    jest.mocked(extract_document).mockRejectedValueOnce(new Error("This document is password-protected."));
    await pick();
    await screen.findByText("This document is password-protected.");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("button", { name: "Choose another file" })).toBeTruthy();
    expect(remove_import_temp).toHaveBeenCalledWith(FILE.uri);
  });

  it("lets go of the kept copy when the message is dismissed", async () => {
    await import_report();
    jest.mocked(extract_document).mockRejectedValueOnce(new RetryableError("Votic could not connect."));
    await pick();
    await screen.findByText("Votic could not connect.");
    await fireEvent.press(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("Votic could not connect.")).toBeNull();
    expect(remove_import_temp).toHaveBeenCalledWith(FILE.uri);
  });
});
