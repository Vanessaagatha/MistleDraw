import { useCallback, useEffect, useState } from "react";

export type Route = "home" | "studio";

const read = (): Route => (window.location.hash.replace(/^#\/?/, "") === "studio" ? "studio" : "home");

/** Tiny hash router: two screens don't need a routing library, and back/forward still work. */
export function useHashRoute() {
  const [route, setRoute] = useState<Route>(read);

  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const navigate = useCallback((to: Route) => {
    window.location.hash = to === "studio" ? "/studio" : "/";
  }, []);

  return { route, navigate };
}
