import { spacing } from "../design/tokens";

/** The widest a page gets, on tablets. The same as in Screen. */
const WIDEST = 760;
/** The space between two covers. */
const GAP = spacing.md;

/**
 * How wide each card in the library is. The page leaves out the sides that a camera cut-out covers when the phone is
 * turned, so the cards do too. The grid has two covers side by side, or one where they would be too narrow for their
 * words.
 */
export function library_card_width({
  width,
  insets,
  fontScale,
  wide,
}: {
  width: number;
  insets: { left: number; right: number };
  fontScale: number;
  wide: boolean;
}) {
  const available = width - insets.left - insets.right;
  const page = Math.min(available, WIDEST) - 2 * spacing.screen;
  return wide || available < 360 || fontScale > 1.3 ? page : Math.floor((page - GAP) / 2);
}
