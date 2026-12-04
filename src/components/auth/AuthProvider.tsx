import type { Session, SupabaseClient, User } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AuthContext, DISABLED_AUTH, MAX_DISPLAY_NAME, MIN_PASSWORD, type AccountUser, type AuthApi, type AuthNotice, type AuthStatus, type Profile } from "../../hooks/useAuth";
import { authConfigured, getSupabase, providerEnabled, returnUrl } from "../../lib/auth/client";
import { AuthActionError, friendlyAuthError } from "../../lib/auth/errors";

const AFTER_AUTH_KEY = "mistledraw:after-auth";

function fail(err: unknown): never {
  const f = friendlyAuthError(err);
  throw new AuthActionError(f.message, f.code);
}

const toUser = (u: User): AccountUser => ({ id: u.id, email: u.email ?? null, provider: String(u.app_metadata?.provider ?? "email") });

function metaProfile(u: User): Profile {
  const m = u.user_metadata ?? {};
  const name = String(m.full_name || m.name || (u.email ?? "").split("@")[0] || "Friend").slice(0, MAX_DISPLAY_NAME);
  const avatar = typeof m.avatar_url === "string" && m.avatar_url.startsWith("https://") ? m.avatar_url : null;
  return { displayName: name, avatarUrl: avatar, stored: false };
}

async function loadProfile(sb: SupabaseClient, u: User): Promise<Profile> {
  const { data, error } = await sb.from("profiles").select("display_name, avatar_url").eq("id", u.id).maybeSingle();
  if (error || !data) return metaProfile(u); // table not set up yet, or offline: fall back to the account's own data
  return { displayName: data.display_name, avatarUrl: data.avatar_url, stored: true };
}

/**
 * Accounts (Supabase Auth). Guests never need this: without the env vars, or signed out,
 * everything else works as before. Handles the return from Google and email links:
 * `?code=…` (PKCE) is exchanged here, `?flow=recovery` asks for a new password, and the
 * address is cleaned back to a hash route.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  if (!authConfigured) return <AuthContext.Provider value={DISABLED_AUTH}>{children}</AuthContext.Provider>;
  return <LiveAuthProvider>{children}</LiveAuthProvider>;
}

function LiveAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [recovery, setRecovery] = useState(false);
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  const sbRef = useRef<SupabaseClient | null>(null);

  const applySession = useCallback(async (session: Session | null) => {
    const sb = sbRef.current;
    if (!session || !sb) {
      setUser(null);
      setProfile(null);
      setStatus("signed-out");
      return;
    }
    setUser(session.user);
    setProfile(metaProfile(session.user));
    setStatus("signed-in");
    setProfile(await loadProfile(sb, session.user));
  }, []);

  useEffect(() => {
    let alive = true;
    let unsubscribe = () => {};

    (async () => {
      const sb = await getSupabase();
      if (!alive) return;
      sbRef.current = sb;

      // 1. Coming back from Google or an email link?
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      const flow = url.searchParams.get("flow");
      const urlError = url.searchParams.get("error_description") ?? url.searchParams.get("error");
      const errorCode = url.searchParams.get("error_code");
      if (code || urlError || flow) {
        const after = sessionStorage.getItem(AFTER_AUTH_KEY) || "#/account";
        sessionStorage.removeItem(AFTER_AUTH_KEY);
        // Clean the address first, so a reload never re-uses the one-time code.
        window.history.replaceState(null, "", `${url.pathname}${flow === "recovery" || !code ? "#/account" : after}`);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
        if (urlError) {
          setNotice({ tone: "bad", text: friendlyAuthError({ code: errorCode ?? undefined, message: urlError }).message });
        } else if (code) {
          const { error } = await sb.auth.exchangeCodeForSession(code);
          if (error) setNotice({ tone: "bad", text: friendlyAuthError(error).message });
          else if (flow === "recovery") setRecovery(true);
          else if (flow === "signup") setNotice({ tone: "good", text: "Your email is confirmed. Welcome to MistleDraw! ✦" });
        }
      }

      // 2. Current session + future changes (sign in/out here or in another tab, token refresh).
      const { data } = await sb.auth.getSession();
      if (!alive) return;
      await applySession(data.session);
      const sub = sb.auth.onAuthStateChange((event, session) => {
        if (event === "PASSWORD_RECOVERY") setRecovery(true);
        if (event === "SIGNED_OUT") setRecovery(false);
        if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
          // Don't call Supabase inside the callback itself (it holds a lock): defer.
          setTimeout(() => alive && void applySession(session), 0);
        }
      });
      unsubscribe = () => sub.data.subscription.unsubscribe();
    })().catch((err: unknown) => {
      if (!alive) return;
      setStatus("signed-out");
      setNotice({ tone: "bad", text: friendlyAuthError(err).message });
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, [applySession]);

  const api = useMemo<AuthApi>(() => {
    const sb = async () => sbRef.current ?? (sbRef.current = await getSupabase());
    const checkPassword = (p: string) => {
      if (p.length < MIN_PASSWORD) throw new AuthActionError(`Use at least ${MIN_PASSWORD} characters.`, "weak_password");
    };
    const checkEmail = (e: string) => {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())) throw new AuthActionError("That email address doesn't look right.", "email_address_invalid");
    };
    return {
      status,
      user: user ? toUser(user) : null,
      profile,
      recovery,
      notice,
      clearNotice: () => setNotice(null),

      async signInWithGoogle() {
        // Leaving for Google when it's switched off would land on a bare error page: check first.
        if (!(await providerEnabled("google"))) throw new AuthActionError("Google sign-in isn't switched on yet. Use email for now.", "provider_disabled");
        const hash = window.location.hash;
        sessionStorage.setItem(AFTER_AUTH_KEY, hash && !hash.startsWith("#/account") ? hash : "#/account");
        const { error } = await (await sb()).auth.signInWithOAuth({ provider: "google", options: { redirectTo: returnUrl() } });
        if (error) fail(error);
      },
      async signInWithEmail(email, password) {
        checkEmail(email);
        const { error } = await (await sb()).auth.signInWithPassword({ email: email.trim(), password });
        if (error) fail(error);
      },
      async signUp(email, password) {
        checkEmail(email);
        checkPassword(password);
        const { data, error } = await (await sb()).auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: returnUrl("signup") } });
        if (error) fail(error);
        return data.session ? "signed-in" : "confirm";
      },
      async resendConfirmation(email) {
        checkEmail(email);
        const { error } = await (await sb()).auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: returnUrl("signup") } });
        if (error) fail(error);
      },
      async sendPasswordReset(email) {
        checkEmail(email);
        const { error } = await (await sb()).auth.resetPasswordForEmail(email.trim(), { redirectTo: returnUrl("recovery") });
        if (error) fail(error);
      },
      async updatePassword(password) {
        checkPassword(password);
        const { error } = await (await sb()).auth.updateUser({ password });
        if (error) fail(error);
        setRecovery(false);
        setNotice({ tone: "good", text: "Your new password is set." });
      },
      async updateDisplayName(name) {
        const clean = name.replace(/\s+/g, " ").trim();
        if (!clean) throw new AuthActionError("Your name can't be empty.", "validation_failed");
        if (clean.length > MAX_DISPLAY_NAME) throw new AuthActionError(`Up to ${MAX_DISPLAY_NAME} characters.`, "validation_failed");
        if (!user) throw new AuthActionError("Sign in first.", null);
        // RLS: only the owner's row can change, and only these columns.
        const { error } = await (await sb()).from("profiles").update({ display_name: clean }).eq("id", user.id);
        if (error) throw new AuthActionError("Couldn't save your name. Try again in a moment.", error.code ?? null);
        setProfile((p) => (p ? { ...p, displayName: clean } : p));
      },
      async signOut() {
        const { error } = await (await sb()).auth.signOut({ scope: "local" });
        if (error) fail(error);
        setRecovery(false);
      },
    };
  }, [status, user, profile, recovery, notice]);

  return <AuthContext.Provider value={api}>{children}</AuthContext.Provider>;
}
