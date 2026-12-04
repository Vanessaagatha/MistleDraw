const KEY = "mistledraw:strips";
const MAX = 5;

/**
 * Legacy: before albums, the booth kept tiny previews of the last 5 strips in localStorage.
 * Nothing writes them any more; they are shown under "Earlier previews" in My Album until removed.
 */
export function loadStripThumbs(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string" && x.startsWith("data:image/")).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function clearStripThumbs() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* blocked storage: nothing to clear */
  }
}
