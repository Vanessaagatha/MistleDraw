// MistleDraw · Edge Function "shared-photos" (Phase 6).
// Given a share link's token, returns short-lived signed URLs for that album's full-size photos.
// The service-role key stays on the server (Supabase gives it to Edge Functions); the browser only sends the token.
//
// Deploy: Supabase → Edge Functions → Deploy a new function → name "shared-photos" → add both files
// (index.ts and handler.ts). Then switch OFF "Verify JWT" for it (people opening a link aren't signed in).
// See docs/SUPABASE_SETUP.md.
import { createClient } from "npm:@supabase/supabase-js@2.119.1";
import { handle } from "./handler.ts";

declare const Deno: { env: { get(name: string): string | undefined }; serve(fn: (req: Request) => Promise<Response>): void };

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve((req) =>
  handle(req, {
    paths: (token) => admin.rpc("shared_album_paths", { p_token: token }),
    sign: (paths, seconds) => admin.storage.from("photos").createSignedUrls(paths, seconds),
  }),
);
