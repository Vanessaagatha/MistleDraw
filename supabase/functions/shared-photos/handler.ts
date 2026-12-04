// MistleDraw · Edge Function "shared-photos" (Phase 6): the request handling, kept free of Deno so tests can run it.
// Given a share link's token, returns short-lived signed URLs for that album's full-size photos.
// The service-role key stays here on the server (Supabase provides it to Edge Functions); the browser
// only ever sends the token. The token is checked by the database (shared_album_paths), exactly like
// the album page itself: unknown → 404, expired or turned off → 410.

export const SIGNED_URL_SECONDS = 300;

export interface Deps {
  /** Calls shared_album_paths(token) with the service role. */
  paths(token: string): Promise<{ data: { id: string; storage_path: string }[] | null; error: { message: string } | null }>;
  /** Signs paths in the private `photos` bucket. */
  sign(paths: string[], seconds: number): Promise<{ data: { path: string | null; signedUrl: string }[] | null; error: { message: string } | null }>;
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  let token = "";
  try {
    const body = (await req.json()) as { token?: unknown };
    token = typeof body.token === "string" ? body.token : "";
  } catch {
    return json(400, { error: "bad_request" });
  }
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return json(404, { error: "share_not_found" });

  const { data, error } = await deps.paths(token);
  if (error) {
    if (error.message.includes("share_expired")) return json(410, { error: "share_expired" });
    if (error.message.includes("share_not_found")) return json(404, { error: "share_not_found" });
    return json(500, { error: "server_error" });
  }
  const rows = data ?? [];
  if (!rows.length) return json(200, { expiresIn: SIGNED_URL_SECONDS, photos: [] });

  const signed = await deps.sign(
    rows.map((r) => r.storage_path),
    SIGNED_URL_SECONDS,
  );
  if (signed.error || !signed.data) return json(500, { error: "server_error" });
  const byPath = new Map(signed.data.filter((s) => s.path).map((s) => [s.path as string, s.signedUrl]));
  return json(200, {
    expiresIn: SIGNED_URL_SECONDS,
    // Only photo ids and their URLs: no paths, no owner ids in the body.
    photos: rows.filter((r) => byPath.has(r.storage_path)).map((r) => ({ id: r.id, url: byPath.get(r.storage_path) })),
  });
}

