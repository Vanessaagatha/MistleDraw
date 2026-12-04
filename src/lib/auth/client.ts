import type { SupabaseClient } from "@supabase/supabase-js";

const URL_ = import.meta.env.VITE_SUPABASE_URL?.trim() ?? "";
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";

// A secret key must never reach the browser. Refuse to run with one rather than leak it further.
if (KEY.startsWith("sb_secret_")) throw new Error("VITE_SUPABASE_PUBLISHABLE_KEY holds a secret key. Use the publishable key (sb_publishable_…).");

/** Accounts are on when both public Supabase values are set at build time. */
export const authConfigured = !!URL_ && !!KEY;

let clientPromise: Promise<SupabaseClient> | null = null;

/**
 * The Supabase client, loaded on first use so the booth doesn't pay for it up front.
 * PKCE flow: sign-in redirects come back as `?code=…`, which coexists with the hash router
 * (the implicit flow's `#access_token=…` would clash with it). The code is exchanged by
 * `useAuth` itself (detectSessionInUrl is off) so failures can be explained to the person.
 */
export function getSupabase(): Promise<SupabaseClient> {
  if (!authConfigured) return Promise.reject(new Error("Accounts aren't set up."));
  clientPromise ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(URL_, KEY, {
      auth: {
        flowType: "pkce",
        detectSessionInUrl: false,
        persistSession: true,
        autoRefreshToken: true,
        storageKey: "mistledraw-auth",
      },
    }),
  );
  return clientPromise;
}

/** Where sign-in emails and Google send people back to: this page, without hash or query. */
export function returnUrl(flow?: "signup" | "recovery") {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}${flow ? `?flow=${flow}` : ""}`;
}

/**
 * Whether a sign-in provider is switched on in Supabase (public settings endpoint).
 * Unknown (offline, unexpected answer) counts as "on", so a hiccup never blocks sign-in.
 */
export async function providerEnabled(provider: "google" | "email"): Promise<boolean> {
  try {
    const res = await fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } });
    if (!res.ok) return true;
    const settings = (await res.json()) as { external?: Record<string, boolean> };
    return settings.external?.[provider] !== false;
  } catch {
    return true;
  }
}
