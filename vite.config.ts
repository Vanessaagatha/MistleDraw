import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

type HeaderRule = { source: string; headers: { key: string; value: string }[] };

/**
 * The security headers Vercel sends (vercel.json), so `vite preview` — and with it every e2e test —
 * runs under the same Content-Security-Policy as production. The e2e build also talks to the
 * local test hosts (fake Supabase, local PeerJS server) over plain http.
 */
function productionHeaders(mode: string): Record<string, string> {
  const rules: HeaderRule[] = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8")).headers;
  const out: Record<string, string> = {};
  for (const { key, value } of rules.find((r) => r.source === "/(.*)")!.headers) out[key] = value;
  delete out["Strict-Transport-Security"];
  if (mode === "e2e") {
    out["Content-Security-Policy"] = out["Content-Security-Policy"]
      .replace("connect-src 'self'", "connect-src 'self' http://supabase.test http://localhost:9000 ws://localhost:9000")
      .replace("; upgrade-insecure-requests", "");
  }
  return out;
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  preview: { headers: productionHeaders(mode) },
}));
