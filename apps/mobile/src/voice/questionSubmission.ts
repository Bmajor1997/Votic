/** Spoken text may arrive before the microphone's final idle phase reaches its composer. */
export function can_submit_question(text: string, busy: boolean, voiceBusy: boolean, spoken?: string) {
  return Boolean(text.trim()) && !busy && (!voiceBusy || spoken !== undefined);
}
