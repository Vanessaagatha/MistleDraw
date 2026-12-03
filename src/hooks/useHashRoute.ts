import { useCallback, useEffect, useState } from "react";

export type Route = "home" | "booth";

interface Location {
  route: Route;
  params: URLSearchParams;
}

function read(): Location {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [path, query = ""] = raw.split("?");
  // "studio" is the old name of the booth: keep old invite links working.
  return { route: path === "booth" || path === "studio" ? "booth" : "home", params: new URLSearchParams(query) };
}

/** Tiny hash router (#/ and #/booth?room=…): two screens don't need a routing library. */
export function useHashRoute() {
  const [loc, setLoc] = useState<Location>(read);

  useEffect(() => {
    const onChange = () => setLoc(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const navigate = useCallback((to: Route, params?: Record<string, string>) => {
    const q = params ? `?${new URLSearchParams(params)}` : "";
    window.location.hash = to === "booth" ? `/booth${q}` : "/";
  }, []);

  return { route: loc.route, params: loc.params, navigate };
}

export function inviteLink(roomId: string) {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/booth?room=${encodeURIComponent(roomId)}`;
}
