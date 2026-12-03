import { useCallback, useEffect, useState } from "react";

export type Route = "home" | "studio";

interface Location {
  route: Route;
  params: URLSearchParams;
}

function read(): Location {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [path, query = ""] = raw.split("?");
  return { route: path === "studio" ? "studio" : "home", params: new URLSearchParams(query) };
}

/** Tiny hash router (#/ and #/studio?room=…): two screens don't need a routing library. */
export function useHashRoute() {
  const [loc, setLoc] = useState<Location>(read);

  useEffect(() => {
    const onChange = () => setLoc(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const navigate = useCallback((to: Route, params?: Record<string, string>) => {
    const q = params ? `?${new URLSearchParams(params)}` : "";
    window.location.hash = to === "studio" ? `/studio${q}` : "/";
  }, []);

  return { route: loc.route, params: loc.params, navigate };
}

export function inviteLink(roomId: string) {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/studio?room=${encodeURIComponent(roomId)}`;
}
