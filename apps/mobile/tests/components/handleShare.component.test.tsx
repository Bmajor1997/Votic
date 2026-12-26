import { afterEach, beforeEach, expect, it, jest } from "@jest/globals";
import { waitFor } from "@testing-library/react-native";
import { useIncomingShare } from "expo-sharing";
import { Alert } from "react-native";
import HandleShare from "../../app/handle-share";
import { extract_document } from "../../src/api/voticApi";
import { create_document_store } from "../../src/documents/documentStorage";
import { router } from "../mocks/expoRouter";
import { render_with_providers } from "../renderWithProviders";

jest.mock("expo-sharing", () => ({ clearSharedPayloads: jest.fn(), useIncomingShare: jest.fn() }));
jest.mock("../../src/api/voticApi", () => ({ extract_document: jest.fn(), scan_document_image: jest.fn() }));
const realFetch = global.fetch;
beforeEach(() => {
  jest.mocked(useIncomingShare).mockReturnValue({
    resolvedSharedPayloads: [
      {
        contentUri: "file:///report.pdf",
        originalName: "report.pdf",
        contentMimeType: "application/pdf",
        contentSize: 8,
      },
    ],
    isResolving: false,
    error: null,
  } as unknown as ReturnType<typeof useIncomingShare>);
  global.fetch = jest.fn(async () => ({
    ok: true,
    arrayBuffer: async () => new TextEncoder().encode("%PDF-1.4").buffer,
  })) as unknown as typeof fetch;
});
afterEach(() => {
  global.fetch = realFetch;
});

it.each([
  [2, 1],
  [0, 0],
])(
  "opens a shared PDF and says when words in its pictures weren't read (%i pages)",
  async (pages, notices) => {
    jest.mocked(extract_document).mockImplementation(async (_name, _bytes, _signal, on_picture_pages) => {
      if (pages) on_picture_pages?.(pages);
      return "The quarterly report explains the plan.";
    });
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await render_with_providers(<HandleShare />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/reader"));
    expect(alert.mock.calls.filter(([title]) => title === "Pictures weren't read")).toHaveLength(notices);
    expect((await create_document_store("test-user").load_documents()).map((d) => d.plainText)).toEqual([
      "The quarterly report explains the plan.",
    ]);
  },
);
