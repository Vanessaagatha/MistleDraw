const KEY = "mistledraw:strips";
const MAX = 5;

/** Your last few strips, as small thumbnails, for the doodle booth's window. Stays on this device. */
export function loadStripThumbs(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string" && x.startsWith("data:image/")).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function saveStripThumb(dataUrl: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([dataUrl, ...loadStripThumbs()].slice(0, MAX)));
  } catch {
    /* storage full or blocked: the strip was still downloaded */
  }
}
