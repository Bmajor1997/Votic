export type TurnItem<View> = {
  /** A question, a "Where you left off" card or a summary begins a turn; what answers it stays in that turn. */
  starts: boolean;
  /** Names the turn this item begins, wherever the turn moves to in the conversation. */
  id: string;
  view: View;
};
export type Turn<View> = { id: string; views: View[] };

/** Groups a conversation into turns, so each question stays together with what answers it. */
export function conversation_turns<View>(items: TurnItem<View>[]): Turn<View>[] {
  const turns: Turn<View>[] = [];
  for (const { starts, id, view } of items) {
    if (starts || !turns.length) turns.push({ id, views: [view] });
    else turns[turns.length - 1].views.push(view);
  }
  return turns;
}
