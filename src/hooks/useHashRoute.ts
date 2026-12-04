import { useCallback, useEffect, useState } from "react";

export type Route = "home" | "booth" | "album" | "account" | "shared";

interface Location {
  route: Route;
  params: URLSearchParams;
}

function read(): Location {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [path, query = ""] = raw.split("?");
  // "studio" is the old name of the booth: keep old invite links working.
  const route: Route = path === "booth" || path === "studio" ? "booth" : path === "album" ? "album" : path === "account" ? "account" : path === "shared" ? "shared" : "home";
  return { route, params: new URLSearchParams(query) };
}

/** Tiny hash router (#/, #/booth?room=…, #/album, #/account): a few screens don't need a routing library. */
export function useHashRoute() {
  const [loc, setLoc] = useState<Location>(read);

  useEffect(() => {
    const onChange = () => setLoc(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const navigate = useCallback((to: Route, params?: Record<string, string>) => {
    const qs = params ? String(new URLSearchParams(params)) : "";
    const q = qs ? `?${qs}` : "";
    window.location.hash = to === "home" ? "/" : `/${to}${q}`;
  }, []);

  return { route: loc.route, params: loc.params, navigate };
}

export function inviteLink(roomId: string) {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/booth?room=${encodeURIComponent(roomId)}`;
}
