import { AppProviders } from "../renderWithProviders";
import { account_storage_key } from "../../src/storage/accountStorage";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { describe, expect, it, jest } from "@jest/globals";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { document_text_key, LIBRARY_KEY } from "../../src/documents/documentStorage";
import { useDocumentLibrary } from "../../src/documents/DocumentLibraryProvider";

async function render_library() {
  const hook = await renderHook(() => useDocumentLibrary(), { wrapper: AppProviders });
  await act(async () => {});
  return hook;
}

describe("document library persistence", () => {
  it("does not overwrite a library it could not read", async () => {
    await AsyncStorage.setItem(account_storage_key(LIBRARY_KEY, "test-user"), "{not json");
    const { result } = await render_library();
    expect(result.current.persistenceError).toMatch(/Your stored data has not been overwritten/);
    await act(async () => result.current.add_text_document("new.txt", "New text."));
    await act(async () => jest.advanceTimersByTime(2000));
    expect(await AsyncStorage.getItem(account_storage_key(LIBRARY_KEY, "test-user"))).toBe("{not json");
  });

  it("shows an error when saving fails", async () => {
    const { result } = await render_library();
    expect(result.current.persistenceError).toBeNull();
    // The AsyncStorage test mock is already a jest.fn, so fail only the next write instead of spying.
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("disk full"));
    await act(async () => result.current.add_text_document("new.txt", "New text."));
    await act(async () => jest.advanceTimersByTime(1500));
    expect(result.current.persistenceError).toMatch(/could not save your library changes/);
  });

  it("titles a new import without its extension but keeps the original filename", async () => {
    const { result } = await render_library();
    await act(async () =>
      result.current.add_text_document("first 25 days CWAT Schedule.PDF", "Schedule text."),
    );
    const [document] = result.current.documents;
    expect(document.title).toBe("first 25 days CWAT Schedule");
    expect(document.sourceName).toBe("first 25 days CWAT Schedule.PDF");
  });

  it("saves changes after the throttle interval", async () => {
    const { result } = await render_library();
    await act(async () => result.current.add_text_document("new.txt", "New text."));
    expect(await AsyncStorage.getItem(account_storage_key(LIBRARY_KEY, "test-user"))).toBeNull();
    // waitFor advances the fake timers until the throttled save has been written.
    await waitFor(async () =>
      expect(
        JSON.parse((await AsyncStorage.getItem(account_storage_key(LIBRARY_KEY, "test-user"))) || "[]"),
      ).toHaveLength(1),
    );
  });

  it("clears a save error once a later save succeeds", async () => {
    const { result } = await render_library();
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("disk full"));
    await act(async () => result.current.add_text_document("new.txt", "New text."));
    await act(async () => jest.advanceTimersByTime(1500));
    expect(result.current.persistenceError).toMatch(/could not save your library changes/);
    await act(async () => result.current.add_text_document("second.txt", "Second text."));
    await act(async () => jest.advanceTimersByTime(1500));
    expect(result.current.persistenceError).toBeNull();
    expect(
      JSON.parse((await AsyncStorage.getItem(account_storage_key(LIBRARY_KEY, "test-user"))) || "[]"),
    ).toHaveLength(2);
  });

  it("keeps a new name and reading position when the app opens again", async () => {
    const first = await render_library();
    await act(async () => first.result.current.add_text_document("new.txt", "One. Two. Three."));
    await act(async () => jest.advanceTimersByTime(1500));
    const { id } = first.result.current.documents[0]!;
    await act(async () => {
      first.result.current.rename_document(id, "My book");
      first.result.current.update_progress(id, 0.5, 1, 0);
    });
    await act(async () => jest.advanceTimersByTime(1500));
    await first.unmount();
    const { result } = await render_library();
    expect(result.current.documents).toMatchObject([
      { id, title: "My book", progress: 0.5, sentenceIndex: 1, plainText: "One. Two. Three." },
    ]);
  });

  it("opens the rest of the library when one document's text cannot be read", async () => {
    const stored = (id: string, title: string) => ({
      id,
      title,
      sourceName: id,
      importedAt: 1,
      updatedAt: 1,
      progress: 0,
      sentenceIndex: 0,
      wordIndex: 0,
      playbackRate: 1,
    });
    await AsyncStorage.setItem(
      account_storage_key(LIBRARY_KEY, "test-user"),
      JSON.stringify([stored("a", "Lost Book"), stored("b", "Kept Book")]),
    );
    await AsyncStorage.setItem(document_text_key("b", 0, "test-user"), "Kept text.");
    const { result } = await render_library();
    expect(result.current.documents.map((document) => document.title)).toEqual(["Kept Book"]);
    expect(result.current.persistenceError).toMatch(/“Lost Book” could not be opened/);
    // Library changes still save, and the unreadable document is kept.
    await act(async () => result.current.add_text_document("new.txt", "New text."));
    await act(async () => jest.advanceTimersByTime(1500));
    const saved = JSON.parse(
      (await AsyncStorage.getItem(account_storage_key(LIBRARY_KEY, "test-user"))) || "[]",
    );
    expect(saved.map((document: { title: string }) => document.title)).toEqual([
      "new",
      "Kept Book",
      "Lost Book",
    ]);
    expect(result.current.persistenceError).toMatch(/“Lost Book” could not be opened/);
  });
});
