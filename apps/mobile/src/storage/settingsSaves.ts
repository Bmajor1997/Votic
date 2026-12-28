import { useSyncExternalStore } from "react";

/** Settings that could not be saved, by what they belong to, until a later save of the same succeeds. */
const failed = new Set<string>();
const listeners = new Set<() => void>();

/** Says so on screen when a settings save fails: the choice still works, but is gone after a restart. */
export function track_settings_save(name: string, save: Promise<unknown>) {
  const tell = (change: boolean) => {
    if (change) for (const listener of listeners) listener();
  };
  return save.then(
    () => tell(failed.delete(name)),
    () => {
      const first = !failed.has(name);
      failed.add(name);
      tell(first);
    },
  );
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSettingsSaveFailed() {
  return useSyncExternalStore(
    subscribe,
    () => failed.size > 0,
    () => false,
  );
}
