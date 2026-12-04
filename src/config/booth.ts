export const TIMERS = [0, 3, 5, 10] as const;
export type TimerSeconds = (typeof TIMERS)[number];

/** How many photos make one strip. */
export const SHOT_COUNTS = [3, 4] as const;
export type ShotCount = (typeof SHOT_COUNTS)[number];

const SHOTS_KEY = "mistledraw:shots";

export function loadShotCount(): ShotCount {
  try {
    return localStorage.getItem(SHOTS_KEY) === "3" ? 3 : 4;
  } catch {
    return 4;
  }
}

export function saveShotCount(n: ShotCount) {
  try {
    localStorage.setItem(SHOTS_KEY, String(n));
  } catch {
    /* not remembered in private mode — fine */
  }
}

const DRAW_KEY = "mistledraw:draw";

/** Air drawing on/off (off = a plain photobooth: no hand tracking, no pen). Remembered on this device. */
export function loadDrawingOn(): boolean {
  try {
    return localStorage.getItem(DRAW_KEY) !== "off";
  } catch {
    return true;
  }
}

export function saveDrawingOn(on: boolean) {
  try {
    localStorage.setItem(DRAW_KEY, on ? "on" : "off");
  } catch {
    /* not remembered in private mode — fine */
  }
}

const STYLE_KEY = "mistledraw:strip-style";
export const STRIP_STYLES = ["original", "doodle"] as const;
export type StripStyle = (typeof STRIP_STYLES)[number];

/** Original photos or the doodle look for new strips. Remembered on this device. */
export function loadStripStyle(): StripStyle {
  try {
    return localStorage.getItem(STYLE_KEY) === "doodle" ? "doodle" : "original";
  } catch {
    return "original";
  }
}

export function saveStripStyle(style: StripStyle) {
  try {
    localStorage.setItem(STYLE_KEY, style);
  } catch {
    /* not remembered in private mode — fine */
  }
}
