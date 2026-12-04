import type { BrowserContext, Route } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { handle as sharedPhotosFunction } from "../../supabase/functions/shared-photos/handler";

/**
 * A small stand-in for Supabase, answering the e2e build's fake host
 * (VITE_SUPABASE_URL=http://supabase.test). Enough of GoTrue/PostgREST/Storage for the app's flows:
 * sign up (email confirmation), password sign in, PKCE code exchange, Google redirect,
 * password reset, update user, sign out, read/update own profile, and albums in the account
 * (albums/photos tables, their RPCs, the private `photos` bucket), with the same ownership rules
 * as the real migrations (each account only reaches its own rows and files; the owner always
 * comes from the token). The real rules are tested on Postgres in supabase/tests.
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
  /** Photos per account (the real database says 100). */
  photoLimit?: number;
  /** Pretend the shared-photos Edge Function isn't deployed. */
  noShareFunction?: boolean;
}

type Row = Record<string, unknown> & { id: string; owner_id: string };

const pgErr = (status: number, code: string, message: string) => ({ status, body: { code, message, details: null, hint: null } });

/** PostgREST-style filters the app uses: col=eq.x, col=in.(a,b). */
function matches(row: Row, params: URLSearchParams) {
  for (const [key, value] of params) {
    if (["select", "order", "limit", "columns", "offset"].includes(key)) continue;
    const v = String(row[key]);
    if (value.startsWith("eq.") && v !== value.slice(3)) return false;
    if (value.startsWith("in.(")) {
      const list = value.slice(4, -1).split(",").map((x) => x.replace(/^"|"$/g, ""));
      if (!list.includes(v)) return false;
    }
  }
  return true;
}

function project(row: Row, select: string | null) {
  if (!select || select === "*") return { ...row };
  return Object.fromEntries(select.split(",").map((c) => [c, row[c]]));
}

export class SupabaseMock {
  users = new Map<string, MockUser>();
  /** one-time codes → user id (what an email link or Google would hand back) */
  codes = new Map<string, string>();
  emails: { to: string; kind: "signup" | "recovery"; code: string }[] = [];
  albums: Row[] = [];
  photos: Row[] = [];
  /** Storage objects in the `photos` bucket: path → bytes. */
  files = new Map<string, Buffer>();
  /** Make the next N uploads fail with a server error (to test retry). */
  failUploads = 0;
  uploads = 0;
  /** Photos per account (the real database says 100). */
  photoLimit: number;
  shares: Row[] = [];
  /** Signed URL tokens → { path, expires }. */
  signed = new Map<string, { path: string; expires: number }>();
  private seq = 0;
  private opts: MockOptions;

  constructor(opts: MockOptions = {}) {
    this.opts = opts;
    this.photoLimit = opts.photoLimit ?? 100;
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
    // ---- Shared albums: open to anyone holding a link
    if (path === "/rest/v1/rpc/shared_album") {
      const r = this.sharedAlbum(String(body.p_token ?? ""));
      return SupabaseMock.json(route, r.status, r.body);
    }
    if (path === "/functions/v1/shared-photos") {
      if (this.opts.noShareFunction) return route.fulfill({ status: 404, contentType: "text/plain", headers: { "access-control-allow-origin": "*" }, body: "Function not found" });
      const res = await sharedPhotosFunction(new Request(req.url(), { method, headers: { "content-type": "application/json" }, body: method === "POST" ? (req.postData() ?? "") : undefined }), {
        paths: async (token) => {
          const r = this.shareFor(token);
          if ("error" in r) return { data: null, error: { message: r.error } };
          return { data: this.photos.filter((p) => p.album_id === r.share.album_id && p.file_ready).map((p) => ({ id: p.id, storage_path: String(p.storage_path) })), error: null };
        },
        sign: async (paths, seconds) => ({
          data: paths.map((p) => {
            const t = randomUUID();
            this.signed.set(t, { path: p, expires: Date.now() + seconds * 1000 });
            return { path: p, signedUrl: `${SUPABASE}/storage/v1/object/sign/photos/${p}?token=${t}` };
          }),
          error: null,
        }),
      });
      return route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
    }
    if (path.startsWith("/storage/v1/object/sign/photos/") && method === "GET") {
      const s = this.signed.get(url.searchParams.get("token") ?? "");
      const p = decodeURIComponent(path.replace("/storage/v1/object/sign/photos/", ""));
      const file = s && s.path === p && s.expires > Date.now() ? this.files.get(p) : undefined;
      if (!file) return SupabaseMock.json(route, 400, { statusCode: "400", error: "InvalidJWT", message: "invalid signature" });
      return route.fulfill({ status: 200, contentType: "image/jpeg", headers: { "access-control-allow-origin": "*" }, body: file });
    }

    // ---- REST + RPC + Storage for albums in the account
    if (path.startsWith("/rest/v1/") || path.startsWith("/storage/v1/")) {
      const u = this.fromToken(route);
      if (!u) return SupabaseMock.json(route, 401, { code: "PGRST301", message: "JWT expired" });
      const res = path.startsWith("/storage/") ? this.storage(u.id, method, path, req.postDataBuffer(), body) : this.rest(u.id, method, path, url.searchParams, body, req.headers());
      if (res.status === 204) return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
      if (res.raw)
        return route.fulfill({ status: res.status, contentType: "image/jpeg", headers: { "access-control-allow-origin": "*" }, body: res.raw });
      return SupabaseMock.json(route, res.status, res.body);
    }
    return SupabaseMock.json(route, 404, { message: `mock: no handler for ${method} ${path}` });
  }

  // ---------------------------------------------------------------- albums in the account

  /** A tiny valid JPEG, for seeding. */
  static readonly JPEG = Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==",
    "base64",
  );

  /** Adds an account album with finished (uploaded) photos, as if backed up earlier. */
  seedAlbum(owner: string, name: string, captions: string[]) {
    const album: Row = { id: randomUUID(), owner_id: owner, name, is_default: false, cover_photo_id: null, created_at: this.now(), updated_at: this.now() };
    this.albums.push(album);
    captions.forEach((caption, i) => {
      const id = randomUUID();
      const path = `${owner}/${id}.jpg`;
      this.photos.push({
        id,
        owner_id: owner,
        album_id: album.id,
        storage_path: path,
        content_hash: createHash("sha256").update(`${name}-${i}`).digest("hex"),
        caption,
        style: "original",
        shots: 3,
        width: 1,
        height: 1,
        bytes: SupabaseMock.JPEG.length,
        thumb: `data:image/jpeg;base64,${SupabaseMock.JPEG.toString("base64")}`,
        taken_at: `2026-12-0${i + 1}T10:00:00.000Z`,
        uploaded_at: this.now(),
        file_ready: true,
      });
      this.files.set(path, SupabaseMock.JPEG);
    });
    return album;
  }

  private now() {
    return new Date(Date.now() + ++this.seq).toISOString();
  }

  private ensureDefault(owner: string) {
    let a = this.albums.find((x) => x.owner_id === owner && x.is_default);
    if (!a) {
      a = { id: crypto.randomUUID(), owner_id: owner, name: "My Christmas Memories", is_default: true, cover_photo_id: null, created_at: this.now(), updated_at: this.now() };
      this.albums.push(a);
    }
    return a;
  }

  /** Same checks as share_for_token() in 0003_album_shares.sql. */
  private shareFor(token: string): { share: Row } | { error: string } {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return { error: "share_not_found" };
    const hash = createHash("sha256").update(token).digest("hex");
    const share = this.shares.find((x) => x.token_hash === hash);
    if (!share) return { error: "share_not_found" };
    if (share.revoked_at || Date.parse(String(share.expires_at)) <= Date.now()) return { error: "share_expired" };
    return { share };
  }

  private sharedAlbum(token: string) {
    const r = this.shareFor(token);
    if ("error" in r) return pgErr(r.error === "share_expired" ? 400 : 404, r.error === "share_expired" ? "P0001" : "P0002", r.error);
    const album = this.albums.find((a) => a.id === r.share.album_id)!;
    const owner = this.users.get(album.owner_id);
    const photos = this.photos
      .filter((p) => p.album_id === album.id && p.file_ready)
      .sort((a, b) => String(b.taken_at).localeCompare(String(a.taken_at)))
      .map((p) => ({ id: p.id, caption: p.caption, thumb: p.thumb, shots: p.shots, width: p.width, height: p.height, taken_at: p.taken_at }));
    return { status: 200, body: { album: album.name, from: owner?.displayName ?? "A friend", expires_at: r.share.expires_at, photos } };
  }

  /** What a signed-in account may see: only its own rows (RLS). */
  private table(name: string, owner: string) {
    const all = name === "albums" ? this.albums : name === "photos" ? this.photos : name === "album_shares" ? this.shares : null;
    return all && { all, mine: all.filter((r) => r.owner_id === owner) };
  }

  private rest(owner: string, method: string, path: string, params: URLSearchParams, body: Record<string, unknown>, headers: Record<string, string>): {
    status: number;
    body?: unknown;
    raw?: Buffer;
  } {
    const name = path.replace("/rest/v1/", "");
    if (name.startsWith("rpc/")) return this.rpc(owner, name.slice(4), body);
    const t = this.table(name, owner);
    if (!t) return pgErr(404, "PGRST205", `Could not find the table 'public.${name}' in the schema cache`);
    const wantRows = (headers["prefer"] ?? "").includes("return=representation");
    const out = (rows: Row[]) => (wantRows ? { status: method === "POST" ? 201 : 200, body: rows.map((r) => project(r, params.get("select"))) } : { status: 204 });

    if (method === "GET") {
      let rows = t.mine.filter((r) => matches(r, params));
      const order = params.get("order");
      if (order) {
        const [col, dir] = order.split(".");
        rows = [...rows].sort((a, b) => String(a[col]).localeCompare(String(b[col])) * (dir === "desc" ? -1 : 1));
      }
      return { status: 200, body: rows.map((r) => project(r, params.get("select"))) };
    }
    if (method === "POST") {
      // owner_id always from the token, whatever the request says
      if (name === "album_shares") {
        if (!this.albums.some((a) => a.id === body.album_id && a.owner_id === owner)) return pgErr(409, "23503", "foreign key violation");
        const exp = Date.parse(String(body.expires_at));
        if (!(exp > Date.now() + 3_500_000 && exp < Date.now() + 30 * 86_400_000 + 60_000)) return pgErr(400, "23514", "share_expiry_invalid");
        if (this.shares.filter((x) => x.album_id === body.album_id && !x.revoked_at && Date.parse(String(x.expires_at)) > Date.now()).length >= 10)
          return pgErr(400, "P0001", "share_limit_reached");
        const row: Row = { id: crypto.randomUUID(), owner_id: owner, album_id: String(body.album_id), token_hash: String(body.token_hash), expires_at: new Date(exp).toISOString(), revoked_at: null, created_at: this.now() };
        this.shares.push(row);
        return out([row]);
      }
      if (name === "albums") {
        const row: Row = { id: crypto.randomUUID(), name: String(body.name), is_default: false, cover_photo_id: null, created_at: this.now(), updated_at: this.now(), owner_id: owner };
        this.albums.push(row);
        return out([row]);
      }
      const album = this.albums.find((a) => a.id === body.album_id && a.owner_id === owner);
      if (!album) return pgErr(409, "23503", "insert or update on table \"photos\" violates foreign key constraint");
      if (t.mine.some((p) => p.content_hash === body.content_hash)) return pgErr(409, "23505", "duplicate key value violates unique constraint");
      if (t.mine.length >= this.photoLimit) return pgErr(400, "P0001", "photo_limit_reached");
      const id = crypto.randomUUID();
      const row: Row = {
        caption: "",
        style: "original",
        ...body,
        id,
        owner_id: owner,
        storage_path: `${owner}/${id}.jpg`,
        uploaded_at: this.now(),
        file_ready: false,
      };
      this.photos.push(row);
      return out([row]);
    }
    if (method === "PATCH") {
      const rows = t.mine.filter((r) => matches(r, params));
      for (const r of rows) {
        if (name === "album_shares") {
          if (body.revoked_at && !r.revoked_at) r.revoked_at = new Date().toISOString();
          continue;
        }
        if (name === "albums") {
          if (typeof body.name === "string") r.name = body.name;
          if ("cover_photo_id" in body) {
            if (body.cover_photo_id && !this.photos.some((p) => p.id === body.cover_photo_id && p.album_id === r.id))
              return pgErr(400, "23514", "The cover must be a photo in this album.");
            r.cover_photo_id = body.cover_photo_id;
          }
          r.updated_at = this.now();
        } else {
          if (typeof body.caption === "string") r.caption = body.caption;
          if (typeof body.album_id === "string") {
            if (!this.albums.some((a) => a.id === body.album_id && a.owner_id === owner)) return pgErr(409, "23503", "foreign key violation");
            for (const a of this.albums) if (a.id === r.album_id && a.cover_photo_id === r.id) a.cover_photo_id = null;
            r.album_id = body.album_id;
          }
        }
      }
      return out(rows);
    }
    if (method === "DELETE") {
      const rows = t.mine.filter((r) => matches(r, params));
      if (name === "albums" && rows.some((r) => r.is_default)) return pgErr(403, "42501", "The default album can't be deleted.");
      if (name === "albums" && rows.some((r) => this.photos.some((p) => p.album_id === r.id))) return pgErr(409, "23503", "still referenced");
      for (const r of rows) t.all.splice(t.all.indexOf(r), 1);
      if (name === "photos") for (const a of this.albums) if (rows.some((r) => r.id === a.cover_photo_id)) a.cover_photo_id = null;
      return out(rows);
    }
    return pgErr(405, "PGRST", "method not allowed");
  }

  private rpc(owner: string, fn: string, body: Record<string, unknown>): { status: number; body?: unknown } {
    if (fn === "ensure_default_album") return { status: 200, body: this.ensureDefault(owner) };
    if (fn === "delete_album") {
      const target = this.albums.find((a) => a.id === body.p_album && a.owner_id === owner);
      if (!target) return pgErr(404, "P0002", "album_not_found");
      if (target.is_default) return pgErr(403, "42501", "The default album can't be deleted.");
      const inside = this.photos.filter((p) => p.album_id === target.id);
      let paths: string[] = [];
      if (body.p_delete_photos) {
        paths = inside.map((p) => String(p.storage_path));
        this.photos = this.photos.filter((p) => !inside.includes(p));
      } else {
        const fallback = this.ensureDefault(owner);
        for (const p of inside) p.album_id = fallback.id;
      }
      this.albums = this.albums.filter((a) => a !== target);
      this.shares = this.shares.filter((x) => x.album_id !== target.id);
      return { status: 200, body: paths };
    }
    if (fn === "mark_photo_uploaded") {
      const p = this.photos.find((x) => x.id === body.p_photo && x.owner_id === owner);
      const ok = !!p && this.files.has(String(p.storage_path));
      if (p && ok) p.file_ready = true;
      return { status: 200, body: ok };
    }
    return pgErr(404, "PGRST202", `Could not find the function public.${fn}`);
  }

  private storage(owner: string, method: string, path: string, data: Buffer | null, body: Record<string, unknown>): { status: number; body?: unknown; raw?: Buffer } {
    const prefix = "/storage/v1/object/photos";
    if (!path.startsWith(prefix)) return { status: 404, body: { statusCode: "404", error: "not_found", message: "Bucket not found" } };
    const objectPath = decodeURIComponent(path.slice(prefix.length + 1));
    const ownFolder = objectPath.split("/")[0] === owner;
    if (method === "POST") {
      this.uploads++;
      if (this.failUploads > 0) {
        this.failUploads--;
        return { status: 500, body: { statusCode: "500", error: "internal", message: "Upstream timeout" } };
      }
      const row = this.photos.find((p) => p.storage_path === objectPath && p.owner_id === owner && !p.file_ready);
      if (!ownFolder || !row) return { status: 403, body: { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" } };
      if (this.files.has(objectPath)) return { status: 409, body: { statusCode: "409", error: "Duplicate", message: "The resource already exists" } };
      this.files.set(objectPath, data ?? Buffer.alloc(0));
      return { status: 200, body: { Key: `photos/${objectPath}`, Id: crypto.randomUUID() } };
    }
    if (method === "GET") {
      const file = ownFolder ? this.files.get(objectPath) : undefined;
      return file ? { status: 200, raw: file } : { status: 400, body: { statusCode: "404", error: "not_found", message: "Object not found" } };
    }
    if (method === "DELETE") {
      const removed = ((body.prefixes as unknown as string[]) ?? []).filter((p) => p.split("/")[0] === owner && this.files.delete(p));
      return { status: 200, body: removed.map((name) => ({ name })) };
    }
    return { status: 405, body: { message: "method not allowed" } };
  }
}
