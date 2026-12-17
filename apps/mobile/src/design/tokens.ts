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
/** The standard card: a 1px neutral border, `radii.card` corners, no shadow, this inner padding. */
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
 * The type scale. Serif for page titles, document and notebook titles, and document text; sans for every
 * interface label, button, piece of metadata and setting.
 */
export const type = {
  /** Serif. The title at the top of a main tab or pushed screen. */
  pageTitle: { ...editorial, fontSize: 32, lineHeight: 40 },
  /** Serif. A pushed screen's title beside its back arrow. */
  pushedTitle: { ...editorial, fontSize: 26, lineHeight: 33 },
  /** Sans. A section heading inside a page ("Recent files", "Highlight while listening"). */
  sectionTitle: { fontSize: 18, lineHeight: 24, fontWeight: "700" as const, letterSpacing: -0.1 },
  /** Serif. A document's or notebook's title on a card or row. */
  cardTitle: { ...editorial, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  /** Sans. Running interface text. */
  body: { fontSize: 16, lineHeight: 23, fontWeight: "400" as const },
  /** Sans. Buttons and row labels. */
  label: { fontSize: 15, lineHeight: 20, fontWeight: "700" as const },
  /** Sans. Secondary details: type · progress · date. */
  meta: { fontSize: 13, lineHeight: 18, fontWeight: "500" as const },
  /** Sans. Small uppercase group labels. */
  eyebrow: { fontSize: 12, lineHeight: 16, fontWeight: "700" as const, letterSpacing: 0.8 },
} as const;
