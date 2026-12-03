/**
 * MistleDraw colours: the one place they are defined.
 *
 * Brand palette: Pine #173B32 · Warm Cream #F7F1E7 · Cranberry #A6464F ·
 * Champagne Gold #C6A66B · Frost Blue #B8D1D5, plus a few shades of each.
 *
 * - Canvas and JS code import `COLORS` from here.
 * - CSS, Tailwind classes and inline SVG use the matching `--color-*` tokens in
 *   `src/index.css` (`bg-ink`, `fill="var(--color-gold)"`, …). The token for a key
 *   is its kebab-case name: `paperLight` → `--color-paper-light`.
 * - CSS cannot import TypeScript, so the values are written twice. The e2e test
 *   `tests/e2e/palette.spec.ts` fails if the two ever drift apart.
 */
export const COLORS = {
  /** Pine: text, outlines, ink of the doodles. */
  ink: "#173B32",
  forest: "#173B32",
  forestDeep: "#0E2620",
  forestLight: "#24503F",
  leaf: "#4E8466",
  /** Warm Cream: paper surfaces. */
  paper: "#F7F1E7",
  paperLight: "#FCF8F1",
  snow: "#FFFCF6",
  /** Cranberry: primary actions, the curtain, warnings. */
  berry: "#A6464F",
  berryLight: "#C25F68",
  berryDeep: "#843540",
  /** Champagne Gold: highlights, stars, the default ink. */
  gold: "#C6A66B",
  goldLight: "#DCC395",
  goldDeep: "#8A6C35",
  /** Frost Blue: snow, cool accents. */
  frost: "#B8D1D5",
  frostDeep: "#3D6F78",
  /** Status green (tracking "good", success toasts). */
  mint: "#86C6A0",
} as const;

export type ColorName = keyof typeof COLORS;

/** Ink colours offered in the booth toolbar. Ids are kept stable; names follow the palette. */
export const INKS = [
  { id: "gold", name: "Champagne Gold", color: COLORS.gold },
  { id: "ivory", name: "Warm Cream", color: COLORS.paper },
  { id: "red", name: "Cranberry", color: COLORS.berryLight },
  { id: "frost", name: "Frost Blue", color: COLORS.frost },
  { id: "pine", name: "Evergreen", color: COLORS.mint },
] as const;

export type InkId = (typeof INKS)[number]["id"];

/** Name-tag colours for people drawing together (bright enough to read on video). */
export const PEOPLE_COLORS = [COLORS.gold, "#E8858D", COLORS.frost, COLORS.mint, "#C9B2E8", "#EBB07E"] as const;

/** WhatsApp's own brand green, only for the "Share on WhatsApp" button. */
export const WHATSAPP_GREEN = "#25D366";
