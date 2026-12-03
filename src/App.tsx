import { AnimatePresence, motion } from "framer-motion";
import { lazy, Suspense } from "react";
import { LandingPage } from "./components/landing/LandingPage";
import { useHashRoute } from "./hooks/useHashRoute";

// The studio (and MediaPipe with it) only downloads when someone actually opens it.
const StudioPage = lazy(() => import("./components/studio/StudioPage").then((m) => ({ default: m.StudioPage })));

function StudioFallback() {
  return (
    <div className="fixed inset-0 grid place-items-center bg-forest">
      <p className="animate-pulse font-display text-2xl text-gold">Opening the studio…</p>
    </div>
  );
}

export default function App() {
  const { route, params, navigate } = useHashRoute();
  const room = params.get("room");

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={route}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.45 }}
      >
        {route === "studio" ? (
          <Suspense fallback={<StudioFallback />}>
            <StudioPage onHome={() => navigate("home")} roomParam={room} clearRoomParam={() => navigate("studio")} />
          </Suspense>
        ) : (
          <LandingPage onStart={() => navigate("studio")} />
        )}
      </motion.div>
    </AnimatePresence>
  );
}
