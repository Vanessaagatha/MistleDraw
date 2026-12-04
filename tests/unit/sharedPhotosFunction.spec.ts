import { expect, test } from "@playwright/test";
import { handle, SIGNED_URL_SECONDS, type Deps } from "../../supabase/functions/shared-photos/handler";

// The Edge Function's request handling, with the database and storage faked.

const TOKEN = "a".repeat(43);
const post = (body: unknown) => new Request("https://x/functions/v1/shared-photos", { method: "POST", body: JSON.stringify(body) });

function deps(over: Partial<Deps> = {}) {
  const calls: string[] = [];
  const d: Deps = {
    async paths(token) {
      calls.push(`paths:${token}`);
      return { data: [{ id: "p1", storage_path: "owner/p1.jpg" }, { id: "p2", storage_path: "owner/p2.jpg" }], error: null };
    },
    async sign(paths, seconds) {
      calls.push(`sign:${paths.join(",")}:${seconds}`);
      return { data: paths.map((p) => ({ path: p, signedUrl: `https://signed/${p}?token=t` })), error: null };
    },
    ...over,
  };
  return { d, calls };
}

test("a live token gets short-lived URLs, without paths in the body", async () => {
  const { d, calls } = deps();
  const res = await handle(post({ token: TOKEN }), d);
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  const body = await res.json();
  expect(body).toEqual({ expiresIn: SIGNED_URL_SECONDS, photos: [{ id: "p1", url: "https://signed/owner/p1.jpg?token=t" }, { id: "p2", url: "https://signed/owner/p2.jpg?token=t" }] });
  expect(SIGNED_URL_SECONDS).toBeLessThanOrEqual(600);
  expect(calls).toEqual([`paths:${TOKEN}`, `sign:owner/p1.jpg,owner/p2.jpg:${SIGNED_URL_SECONDS}`]);
});

test("malformed, unknown, expired tokens and bad requests", async () => {
  const { d, calls } = deps();
  expect((await handle(post({ token: "short" }), d)).status).toBe(404);
  expect((await handle(post({ token: 42 }), d)).status).toBe(404);
  expect((await handle(new Request("https://x", { method: "POST", body: "{nope" }), d)).status).toBe(400);
  expect((await handle(new Request("https://x", { method: "GET" }), d)).status).toBe(405);
  expect(calls).toEqual([]); // never reached the database

  const notFound = deps({ paths: async () => ({ data: null, error: { message: "share_not_found" } }) });
  expect((await handle(post({ token: TOKEN }), notFound.d)).status).toBe(404);
  const expired = deps({ paths: async () => ({ data: null, error: { message: "share_expired" } }) });
  const res = await handle(post({ token: TOKEN }), expired.d);
  expect(res.status).toBe(410);
  expect(await res.json()).toEqual({ error: "share_expired" });
  expect(expired.calls.some((c) => c.startsWith("sign"))).toBe(false);

  const broken = deps({ sign: async () => ({ data: null, error: { message: "boom" } }) });
  expect((await handle(post({ token: TOKEN }), broken.d)).status).toBe(500);
});

test("CORS preflight and an empty album", async () => {
  const pre = await handle(new Request("https://x", { method: "OPTIONS" }), deps().d);
  expect(pre.status).toBe(204);
  expect(pre.headers.get("access-control-allow-headers")).toContain("apikey");
  const empty = deps({ paths: async () => ({ data: [], error: null }) });
  expect(await (await handle(post({ token: TOKEN }), empty.d)).json()).toEqual({ expiresIn: SIGNED_URL_SECONDS, photos: [] });
  expect(empty.calls).toEqual([]);
});
