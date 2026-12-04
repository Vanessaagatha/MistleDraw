import { AlbumError } from "../album/albumStore";
import { authConfigured, getSupabase } from "../auth/client";
import { cloudError } from "./cloudStore";

/**
 * Album share links (Phase 6). The link holds a random 256-bit token after the `#`, so it never
 * reaches a server log; the database only stores the token's SHA-256. Links expire (1–30 days)
 * and can be turned off for good. Opening a link needs no account.
 */

export const SHARE_DAYS = [1, 7, 30] as const;
export type ShareDays = (typeof SHARE_DAYS)[number];

export interface Share {
  id: string;
  albumId: string;
  createdAt: number;
  expiresAt: number;
  revokedAt: number | null;
}

export interface SharedPhoto {
  id: string;
  caption: string;
  thumb: string;
  shots: number;
  width: number;
  height: number;
  takenAt: number;
}

export interface SharedAlbum {
  album: string;
  from: string;
  expiresAt: number;
  photos: SharedPhoto[];
}

export class ShareError extends AlbumError {
  kind: "not-found" | "expired" | "offline" | "not-set-up";
  constructor(kind: ShareError["kind"], message: string) {
    super(message);
    this.kind = kind;
  }
}

const URL_ = import.meta.env.VITE_SUPABASE_URL?.trim() ?? "";
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function shareLink(token: string) {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/shared?t=${token}`;
}

export const isLive = (s: Share, now = Date.now()) => !s.revokedAt && s.expiresAt > now;

interface ShareRow {
  id: string;
  album_id: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
}
const toShare = (r: ShareRow): Share => ({
  id: r.id,
  albumId: r.album_id,
  createdAt: Date.parse(r.created_at),
  expiresAt: Date.parse(r.expires_at),
  revokedAt: r.revoked_at ? Date.parse(r.revoked_at) : null,
});
const COLS = "id,album_id,created_at,expires_at,revoked_at";

function shareError(err: unknown, fallback: string) {
  const msg = String((err as { message?: string } | null)?.message ?? "");
  if (msg.includes("share_limit_reached")) return new AlbumError("This album already has 10 live links. Turn one off first.");
  if ((err as { code?: string } | null)?.code === "PGRST205" || msg.includes("album_shares"))
    return new AlbumError("Sharing isn't set up on the server yet.");
  return cloudError(err, fallback);
}

// ---------------------------------------------------------------- owner side (signed in)

/** Makes a new link. The full link exists only in this answer: it can't be shown again later. */
export async function createShare(albumId: string, days: ShareDays): Promise<{ share: Share; link: string }> {
  const sb = await getSupabase();
  const token = newToken();
  const { data, error } = await sb
    .from("album_shares")
    .insert({ album_id: albumId, token_hash: await sha256Hex(token), expires_at: new Date(Date.now() + days * 86_400_000).toISOString() })
    .select(COLS);
  if (error || !data?.[0]) throw shareError(error, "Couldn't make a link. Try again.");
  return { share: toShare(data[0] as ShareRow), link: shareLink(token) };
}

export async function listShares(albumId: string): Promise<Share[]> {
  const sb = await getSupabase();
  const { data, error } = await sb.from("album_shares").select(COLS).eq("album_id", albumId).order("created_at", { ascending: false });
  if (error) throw shareError(error, "Couldn't load your links.");
  return (data as ShareRow[]).map(toShare);
}

/** Turns a link off for good (the server sets the time). */
export async function revokeShare(id: string) {
  const sb = await getSupabase();
  const { data, error } = await sb.from("album_shares").update({ revoked_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error || !data?.length) throw shareError(error, "Couldn't turn the link off. Try again.");
}

// ---------------------------------------------------------------- viewer side (anyone with the link)

function viewerError(err: unknown): ShareError {
  const e = (err ?? {}) as { message?: string; code?: string; name?: string };
  const msg = String(e.message ?? "");
  if (msg.includes("share_expired")) return new ShareError("expired", "This link has expired or was turned off.");
  if (msg.includes("share_not_found") || e.code === "P0002") return new ShareError("not-found", "This link doesn't open an album. Check you copied all of it.");
  if (e.code === "PGRST202" || e.code === "PGRST205") return new ShareError("not-set-up", "Shared albums aren't set up on this site yet.");
  return new ShareError("offline", "Couldn't open the album. Check your connection and try again.");
}

export async function getSharedAlbum(token: string): Promise<SharedAlbum> {
  if (!authConfigured) throw new ShareError("not-set-up", "Shared albums aren't set up on this site yet.");
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new ShareError("not-found", "This link doesn't open an album. Check you copied all of it.");
  const sb = await getSupabase();
  const { data, error } = await sb.rpc("shared_album", { p_token: token });
  if (error || !data) throw viewerError(error);
  const d = data as { album: string; from: string; expires_at: string; photos: { id: string; caption: string; thumb: string; shots: number; width: number; height: number; taken_at: string }[] };
  return {
    album: d.album,
    from: d.from,
    expiresAt: Date.parse(d.expires_at),
    photos: d.photos.map((p) => ({ ...p, takenAt: Date.parse(p.taken_at) })),
  };
}

/** Short-lived (5-minute) URLs for the full-size photos, from the `shared-photos` Edge Function. */
export async function getSharedPhotoUrls(token: string): Promise<{ urls: Map<string, string>; expiresAt: number }> {
  let res: Response;
  try {
    res = await fetch(`${URL_}/functions/v1/shared-photos`, {
      method: "POST",
      headers: { apikey: KEY, "content-type": "application/json" },
      body: JSON.stringify({ token }),
    });
  } catch (err) {
    throw viewerError(err);
  }
  if (res.status === 410) throw new ShareError("expired", "This link has expired or was turned off.");
  if (res.status === 404) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    // 404 without our error code = the function isn't deployed: previews still work.
    if (body.error === "share_not_found") throw new ShareError("not-found", "This link doesn't open an album.");
    throw new ShareError("not-set-up", "Full-size photos aren't available on this site yet.");
  }
  if (!res.ok) throw new ShareError("offline", "Couldn't load the full-size photos. Try again.");
  const body = (await res.json()) as { expiresIn: number; photos: { id: string; url: string }[] };
  return { urls: new Map(body.photos.map((p) => [p.id, p.url])), expiresAt: Date.now() + (body.expiresIn - 30) * 1000 };
}
