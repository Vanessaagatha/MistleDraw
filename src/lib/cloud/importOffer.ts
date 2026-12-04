/**
 * Bookkeeping for "bring your device photos into your account" (no React).
 * Per account and per device we remember which photos (by content hash) were already offered,
 * so the prompt opens by itself only when there's something new, never over and over.
 */

const key = (userId: string) => `mistledraw:import-offered:${userId}`;

export function offeredHashes(userId: string): Set<string> {
  try {
    const raw = localStorage.getItem(key(userId));
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function markOffered(userId: string, hashes: Iterable<string>) {
  try {
    const all = offeredHashes(userId);
    for (const h of hashes) all.add(h);
    localStorage.setItem(key(userId), JSON.stringify([...all].slice(-2000)));
  } catch {
    // storage blocked: the prompt may simply show again
  }
}

// "Move photos from this device" buttons open the prompt from anywhere.
const openers = new Set<() => void>();
export function onImportRequest(fn: () => void) {
  openers.add(fn);
  return () => {
    openers.delete(fn);
  };
}
export function requestImport() {
  openers.forEach((fn) => fn());
}
