import { AnimatePresence, motion } from "framer-motion";
import { lazy, Suspense, useState } from "react";
import { AlbumPage } from "./components/album/AlbumPage";
import { ImportPrompt } from "./components/album/ImportPrompt";
import { SharedAlbumPage } from "./components/share/SharedAlbumPage";
import { AccountPage } from "./components/auth/AccountPage";
import { AuthProvider } from "./components/auth/AuthProvider";
import { BoothHome } from "./components/home/BoothHome";
import type { NavTarget } from "./components/ui/MainNav";
import { Curtains } from "./components/home/Curtains";
import { useHashRoute } from "./hooks/useHashRoute";

// The booth (and MediaPipe with it) only downloads when someone actually steps in.
const BoothPage = lazy(() => import("./components/booth/BoothPage").then((m) => ({ default: m.BoothPage })));

function BoothFallback() {
  return (
    <div className="booth-stripes fixed inset-0 grid place-items-center">
      <p className="hand animate-pulse text-4xl font-bold text-berry">warming up the booth…</p>
    </div>
  );
}

export default function App() {
  const { route, params, navigate } = useHashRoute();
  const room = params.get("room");
  const [curtain, setCurtain] = useState<"closed" | "open">("open");

  // "enter": close the curtains, swap scenes behind them, open again.
  const enterBooth = (params?: Record<string, string>) => {
    setCurtain("closed");
    setTimeout(() => {
      navigate("booth", params);
      setTimeout(() => setCurtain("open"), 350);
    }, 700);
  };

  // Main navigation. The booth and "Draw Together" go through the curtains; "together" opens the invite panel.
  const go = (to: NavTarget) => {
    if (to === "booth") enterBooth();
    else if (to === "together") enterBooth({ invite: "1" });
    else navigate(to);
  };

  return (
    <AuthProvider>
      <AnimatePresence mode="wait">
        <motion.div key={route} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
          {route === "booth" ? (
            <Suspense fallback={<BoothFallback />}>
              <BoothPage
                onHome={() => navigate("home")}
                onAlbum={(id) => navigate("album", id ? { a: id } : undefined)}
                roomParam={room}
                openInvite={params.get("invite") === "1"}
                clearRoomParam={() => navigate("booth")}
              />
            </Suspense>
          ) : route === "shared" ? (
            <SharedAlbumPage token={params.get("t") ?? ""} onHome={() => navigate("home")} />
          ) : route === "account" ? (
            <AccountPage onGo={go} />
          ) : route === "album" ? (
            <AlbumPage
              albumId={params.get("a")}
              where={params.get("in") === "account" ? "account" : "device"}
              onGo={go}
              onOpenAlbum={(id, where) => navigate("album", { ...(id ? { a: id } : {}), ...(where === "account" ? { in: "account" } : {}) })}
            />
          ) : (
            <BoothHome onEnter={() => enterBooth()} onGo={go} />
          )}
        </motion.div>
      </AnimatePresence>
      <Curtains state={curtain} />
      <ImportPrompt autoOpen={route !== "booth" && route !== "shared"} onOpenAccount={() => navigate("album", { in: "account" })} />
    </AuthProvider>
  );
}
