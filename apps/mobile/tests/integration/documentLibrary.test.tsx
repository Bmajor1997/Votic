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
    expect(() => result.current.ensure_can_add_document()).toThrow(/could not read its saved library/);
    expect(() => result.current.add_text_document("new.txt", "New text.")).toThrow(
      /could not read its saved library/,
    );
    await act(async () => jest.advanceTimersByTime(2000));
    expect(await AsyncStorage.getItem(account_storage_key(LIBRARY_KEY, "test-user"))).toBe("{not json");
  });

  it("never writes an import over a library it could not read", async () => {
    await AsyncStorage.setItem(account_storage_key(LIBRARY_KEY, "test-user"), "{not json");
    const { result } = await render_library();
    await expect(result.current.add_text_document_durably("new.txt", "New text.")).rejects.toThrow(
      /could not read its saved library/,
    );
    expect(await AsyncStorage.getItem(account_storage_key(LIBRARY_KEY, "test-user"))).toBe("{not json");
    // A note could not be kept either, so its editor stays open instead of saying it was saved.
    const note = { id: "note-1", sentenceIndex: 0, text: "", note: "Kept?", createdAt: 1, updatedAt: 1 };
    let saved = true;
    await act(async () => {
      saved = result.current.add_quick_note(note);
    });
    expect(saved).toBe(false);
    expect(result.current.documents).toEqual([]);
  });

  it("asks to wait while the library is still being read, then adds the import beside what was there", async () => {
    const first = await render_library();
    await act(async () => first.result.current.add_text_document("old.txt", "Old text."));
    await act(async () => jest.advanceTimersByTime(1500));
    await act(async () => first.unmount());

    let answer = () => {};
    const read = jest.mocked(AsyncStorage.getItem).getMockImplementation()!;
    jest.mocked(AsyncStorage.getItem).mockImplementation(async (key, ...rest) => {
      if (key === account_storage_key(LIBRARY_KEY, "test-user"))
        await new Promise<void>((done) => (answer = done));
      return read(key, ...rest);
    });
    try {
      const { result } = await render_library();
      const add = result.current.add_text_document_durably;
      await expect(add("new.txt", "New text.")).rejects.toThrow(/still opening your library/);
      await act(async () => answer());
      await waitFor(() => expect(result.current.loaded).toBe(true));
      // The same action, begun before the library had loaded, now sees that it has.
      await act(async () => {
        await add("new.txt", "New text.");
      });
      expect(result.current.documents.map((document) => document.title).sort()).toEqual(["new", "old"]);
    } finally {
      jest.mocked(AsyncStorage.getItem).mockImplementation(read);
    }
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
