export type TurnItem<View> = {
  /** A question, a "Where you left off" card or a summary begins a turn; what answers it stays in that turn. */
  starts: boolean;
  view: View;
};

/** Groups a conversation into turns, so each question stays together with what answers it. */
export function conversation_turns<View>(items: TurnItem<View>[]): View[][] {
  const turns: View[][] = [];
  for (const { starts, view } of items) {
    if (starts || !turns.length) turns.push([view]);
    else turns[turns.length - 1].push(view);
  }
  return turns;
}
