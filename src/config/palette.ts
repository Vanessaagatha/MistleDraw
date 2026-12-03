export const PALETTE = {
  forest: "#09241B",
  gold: "#DDBB79",
  ivory: "#F5EBD8",
  red: "#A13942",
  frost: "#A1D4E4",
} as const;

/** Ink colors offered in the studio toolbar. */
export const INKS = [
  { id: "gold", name: "Champagne Gold", color: PALETTE.gold },
  { id: "ivory", name: "Warm Ivory", color: PALETTE.ivory },
  { id: "red", name: "Christmas Red", color: "#C8505B" },
  { id: "frost", name: "Frost Blue", color: PALETTE.frost },
  { id: "pine", name: "Evergreen", color: "#6FBF8E" },
] as const;

export type InkId = (typeof INKS)[number]["id"];
