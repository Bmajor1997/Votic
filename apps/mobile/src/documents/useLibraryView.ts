import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { account_storage_key } from "../storage/accountStorage";

export type LibraryView = "grid" | "list";
const VIEW_KEY = "votic.mobile.library-view.v1";

export function library_view_key(uid?: string) {
  return account_storage_key(VIEW_KEY, uid);
}

/**
 * Whether Documents shows a grid of covers or a list of wide cards, remembered for each signed-in person. Wide cards
 * until they choose.
 */
export function useLibraryView(): [LibraryView, (view: LibraryView) => void] {
  const uid = useAuth().user?.uid;
  // Keyed by account, so switching people never shows the last person's choice.
  const [saved, setSaved] = useState<{ uid?: string; view: LibraryView } | null>(null);
  const view = saved && saved.uid === uid ? saved.view : "list";
  useEffect(() => {
    let current = true;
    AsyncStorage.getItem(library_view_key(uid))
      .then((stored) => {
        if (current && (stored === "grid" || stored === "list")) setSaved({ uid, view: stored });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [uid]);
  function choose_view(next: LibraryView) {
    setSaved({ uid, view: next });
    AsyncStorage.setItem(library_view_key(uid), next).catch(() => {});
  }
  return [view, choose_view];
}
