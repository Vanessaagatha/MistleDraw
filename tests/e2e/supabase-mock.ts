import type { BrowserContext, Route } from "@playwright/test";

/**
 * A small stand-in for Supabase Auth + the profiles table, answering the e2e build's fake host
 * (VITE_SUPABASE_URL=http://supabase.test). Enough of GoTrue/PostgREST for the app's flows:
 * sign up (email confirmation), password sign in, PKCE code exchange, Google redirect,
 * password reset, update user, sign out, read/update own profile.
 * It's a test double for the network service only: the app code under test is the real one.
 */
export const SUPABASE = "http://supabase.test";

interface MockUser {
  id: string;
  email: string;
  password: string;
  confirmed: boolean;
  provider: "email" | "google";
  meta: Record<string, string>;
  displayName: string;
}

export interface MockOptions {
  /** Pretend the profiles table hasn't been created yet. */
  noProfilesTable?: boolean;
  /** Pretend Google isn't switched on in Supabase. */
  googleDisabled?: boolean;
}

export class SupabaseMock {
  users = new Map<string, MockUser>();
  /** one-time codes → user id (what an email link or Google would hand back) */
  codes = new Map<string, string>();
  emails: { to: string; kind: "signup" | "recovery"; code: string }[] = [];
  private seq = 0;
  private opts: MockOptions;

  constructor(opts: MockOptions = {}) {
    this.opts = opts;
  }

  addUser(u: Partial<MockUser> & { email: string; password?: string }) {
    const id = `00000000-0000-4000-8000-${String(++this.seq).padStart(12, "0")}`;
    const user: MockUser = {
      id,
      password: "",
      confirmed: true,
      provider: "email",
      meta: {},
      displayName: u.email.split("@")[0],
      ...u,
    };
    this.users.set(id, user);
    return user;
  }

  private byEmail(email: string) {
    return [...this.users.values()].find((u) => u.email === email.toLowerCase());
  }

  private newCode(userId: string) {
    const code = `code-${++this.seq}`;
    this.codes.set(code, userId);
    return code;
  }

  private userJson(u: MockUser) {
    return {
      id: u.id,
      aud: "authenticated",
      role: "authenticated",
      email: u.email,
      email_confirmed_at: u.confirmed ? new Date().toISOString() : null,
      app_metadata: { provider: u.provider, providers: [u.provider] },
      user_metadata: u.meta,
      identities: [{ id: u.id, user_id: u.id, provider: u.provider, identity_data: { email: u.email, sub: u.id } }],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  private session(u: MockUser) {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, exp, aud: "authenticated", role: "authenticated", email: u.email })}.c2ln`;
    return { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: `refresh-${u.id}`, user: this.userJson(u) };
  }

  private fromToken(route: Route) {
    const auth = route.request().headers()["authorization"] ?? "";
    const token = auth.replace(/^Bearer /, "");
    try {
      const sub = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub as string;
      return this.users.get(sub) ?? null;
    } catch {
      return null;
    }
  }

  private static json(route: Route, status: number, body: unknown) {
    return route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
  }

  private static err(route: Route, status: number, code: string, msg: string) {
    return SupabaseMock.json(route, status, { code: status, error_code: code, msg });
  }

  async install(context: BrowserContext) {
    await context.route(`${SUPABASE}/**`, (route) => this.handle(route));
  }

  private async handle(route: Route) {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();
    if (method === "OPTIONS")
      return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    const body = (() => {
      try {
        return (req.postDataJSON() ?? {}) as Record<string, string>;
      } catch {
        return {} as Record<string, string>;
      }
    })();

    // ---- Auth
    if (path === "/auth/v1/settings") return SupabaseMock.json(route, 200, { external: { email: true, google: !this.opts.googleDisabled } });
    if (path === "/auth/v1/signup" && method === "POST") {
      const existing = this.byEmail(body.email);
      if (existing) {
        // Real GoTrue with confirmations on: looks like success, but no identities (prevents email probing).
        return SupabaseMock.json(route, 200, { ...this.userJson(existing), identities: [] });
      }
      const u = this.addUser({ email: body.email.toLowerCase(), password: body.password, confirmed: false });
      this.emails.push({ to: u.email, kind: "signup", code: this.newCode(u.id) });
      return SupabaseMock.json(route, 200, this.userJson(u));
    }
    if (path === "/auth/v1/resend" && method === "POST") {
      const u = this.byEmail(body.email);
      if (u) this.emails.push({ to: u.email, kind: "signup", code: this.newCode(u.id) });
      return SupabaseMock.json(route, 200, {});
    }
    if (path === "/auth/v1/recover" && method === "POST") {
      const u = this.byEmail(body.email);
      if (u) this.emails.push({ to: u.email, kind: "recovery", code: this.newCode(u.id) });
      return SupabaseMock.json(route, 200, {});
    }
    if (path === "/auth/v1/token" && method === "POST") {
      const grant = url.searchParams.get("grant_type");
      if (grant === "password") {
        const u = this.byEmail(body.email);
        if (!u || u.password !== body.password) return SupabaseMock.err(route, 400, "invalid_credentials", "Invalid login credentials");
        if (!u.confirmed) return SupabaseMock.err(route, 400, "email_not_confirmed", "Email not confirmed");
        return SupabaseMock.json(route, 200, this.session(u));
      }
      if (grant === "pkce") {
        const id = this.codes.get(body.auth_code);
        if (!id || !body.code_verifier) return SupabaseMock.err(route, 404, "flow_state_not_found", "invalid flow state, no valid flow state found");
        this.codes.delete(body.auth_code);
        const u = this.users.get(id)!;
        u.confirmed = true;
        return SupabaseMock.json(route, 200, this.session(u));
      }
      if (grant === "refresh_token") {
        const u = this.users.get(String(body.refresh_token).replace("refresh-", ""));
        return u ? SupabaseMock.json(route, 200, this.session(u)) : SupabaseMock.err(route, 400, "refresh_token_not_found", "Invalid Refresh Token");
      }
    }
    if (path === "/auth/v1/authorize" && method === "GET") {
      if (this.opts.googleDisabled) return SupabaseMock.err(route, 400, "validation_failed", "Unsupported provider: provider is not enabled");
      let u = this.byEmail("noel@gmail.test");
      u ??= this.addUser({
        email: "noel@gmail.test",
        provider: "google",
        meta: { full_name: "Noel Snow", avatar_url: "https://lh3.googleusercontent.test/a/noel" },
        displayName: "Noel Snow",
      });
      const back = new URL(url.searchParams.get("redirect_to")!);
      back.searchParams.set("code", this.newCode(u.id));
      return route.fulfill({ status: 302, headers: { location: back.toString() } });
    }
    if (path === "/auth/v1/user") {
      const u = this.fromToken(route);
      if (!u) return SupabaseMock.err(route, 401, "bad_jwt", "invalid JWT");
      if (method === "PUT") {
        if (body.password) {
          if (body.password === u.password) return SupabaseMock.err(route, 422, "same_password", "New password should be different from the old password.");
          u.password = body.password;
        }
      }
      return SupabaseMock.json(route, 200, this.userJson(u));
    }
    if (path === "/auth/v1/logout") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });

    // ---- REST: profiles (RLS: only your own row)
    if (path === "/rest/v1/profiles") {
      if (this.opts.noProfilesTable)
        return SupabaseMock.json(route, 404, { code: "PGRST205", message: "Could not find the table 'public.profiles' in the schema cache" });
      const u = this.fromToken(route);
      const id = url.searchParams.get("id")?.replace(/^eq\./, "");
      const mine = u && id === u.id ? u : null;
      if (method === "GET") {
        const rows = mine ? [{ display_name: mine.displayName, avatar_url: mine.meta.avatar_url ?? null }] : [];
        const single = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
        return SupabaseMock.json(route, 200, single ? (rows[0] ?? null) : rows);
      }
      if (method === "PATCH") {
        if (mine && typeof body.display_name === "string") mine.displayName = body.display_name;
        return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
      }
    }
    return SupabaseMock.json(route, 404, { message: `mock: no handler for ${method} ${path}` });
  }
}
