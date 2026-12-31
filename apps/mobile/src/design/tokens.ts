import { editorial } from "./editorial";

/**
 * One spacing scale for the whole app. `screen` is every screen's side margin and `sectionGap` the space
 * between sections, so pages line up with each other.
 */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  section: 36,
  screen: 20,
  sectionGap: 24,
} as const;
/** `card` is the one corner radius every standard card (documents, notes, tiles, settings groups) shares. */
export const radii = { sm: 10, md: 14, card: 16, lg: 20, sheet: 28, pill: 999 } as const;
/** The standard card: `radii.card` corners, no shadow and this inner padding. Its 1px edge is only drawn on the Reader's pages. */
export const card = { borderWidth: 1, borderRadius: radii.card, padding: spacing.lg } as const;
export const controlSizes = { minimumTouch: 48, icon: 52, play: 72 } as const;
/** Legacy type names some screens still use; new work uses `type` below. */
export const typography = {
  eyebrow: { fontSize: 12 as const, fontWeight: "700" as const, letterSpacing: 0.8 },
  screenTitle: { fontSize: 30 as const, fontWeight: "800" as const, letterSpacing: -0.5 },
  sectionTitle: { fontSize: 20 as const, fontWeight: "700" as const, letterSpacing: -0.2 },
  body: { fontSize: 17 as const, lineHeight: 27 as const, fontWeight: "400" as const },
  control: { fontSize: 16 as const, fontWeight: "700" as const },
  sheetTitle: { fontSize: 21 as const, fontWeight: "800" as const, letterSpacing: -0.2 },
} as const;

/**
 * The type scale, in the app's one font (see design/Text). Titles are bold and large; weights below 600 are regular,
 * because the font has two files.
 */
export const type = {
  /** The title at the top of a main tab. */
  pageTitle: { ...editorial, fontSize: 38, lineHeight: 46 },
  /** A pushed screen's title, a little smaller because it shares its row with the back arrow. */
  pushedTitle: { ...editorial, fontSize: 34, lineHeight: 41 },
  /** A section heading inside a page ("Recent files", "Highlight while listening"). */
  sectionTitle: { fontSize: 18, lineHeight: 24, fontWeight: "700" as const, letterSpacing: -0.1 },
  /** A document's or notebook's title on a card or row. */
  cardTitle: { ...editorial, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  /** Running interface text. */
  body: { fontSize: 16, lineHeight: 23, fontWeight: "400" as const },
  /** Buttons and row labels. */
  label: { fontSize: 15, lineHeight: 20, fontWeight: "700" as const },
  /** Secondary details: type · progress · date. */
  meta: { fontSize: 13, lineHeight: 18, fontWeight: "500" as const },
  /** Small uppercase group labels. */
  eyebrow: { fontSize: 12, lineHeight: 16, fontWeight: "700" as const, letterSpacing: 0.8 },
} as const;
