/**
 * What Home shows, decided from data Votic already keeps: the library (documents, progress, notes) and the
 * activity log (reading and listening time). Nothing here stores anything of its own.
 */
import { ActivityLog, period_for, summarize } from "../activity/activityModel";
import { SavedPassage, VoticDocument } from "../documents/types";

export type ResumeMode = "listen" | "read";

/** The last hour a document was read or listened to, and which it mostly was then. */
export function last_session(log: ActivityLog, documentId: string): { mode: ResumeMode; at: number } | null {
  let latestKey = "";
  for (const [key, hour] of Object.entries(log.buckets)) {
    const split = hour[documentId];
    if (split && split.reading + split.listening > 0 && key > latestKey) latestKey = key;
  }
  if (!latestKey) return null;
  const split = log.buckets[latestKey][documentId];
  const [year, month, day] = latestKey.slice(0, 10).split("-").map(Number);
  return {
    mode: split.listening > split.reading ? "listen" : "read",
    at: new Date(year, month - 1, day, Number(latestKey.slice(11))).getTime(),
  };
}

/**
 * How to resume a document: the way it was last used. A document never measured falls back to how the
 * person has used Votic over the last 30 days, and to reading when there's nothing to go on.
 */
export function resume_mode_for(log: ActivityLog, documentId: string, now = new Date()): ResumeMode {
  const last = last_session(log, documentId);
  if (last) return last.mode;
  const since = new Date(now.getTime() - 30 * 86_400_000);
  const recent = summarize(log, since, now);
  return recent.total > 0 && recent.listening > recent.reading ? "listen" : "read";
}

/** Reading and listening from Monday to now. */
export function this_week(log: ActivityLog, now = new Date()) {
  const week = period_for("week", 0, now);
  return summarize(log, week.start, week.end);
}

export type NoteItem = { document: VoticDocument; passage: SavedPassage };

/** Notes worth revisiting from Home: pinned first, then the most recently changed. */
export function home_notes(documents: VoticDocument[], limit = 6): NoteItem[] {
  return documents
    .flatMap((document) => (document.savedPassages || []).map((passage) => ({ document, passage })))
    .sort(
      (a, b) =>
        Number(Boolean(b.passage.pinned)) - Number(Boolean(a.passage.pinned)) ||
        b.passage.updatedAt - a.passage.updatedAt,
    )
    .slice(0, limit);
}

/** "Today", "Yesterday", "3 days ago", or a short date. */
export function relative_day(time: number, now = new Date()) {
  const start = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((start(now) - start(new Date(time))) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
