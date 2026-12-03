import { AnimatePresence, motion } from "framer-motion";
import { lazy, Suspense, useState } from "react";
import { BoothHome } from "./components/home/BoothHome";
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
  const enterBooth = () => {
    setCurtain("closed");
    setTimeout(() => {
      navigate("booth");
      setTimeout(() => setCurtain("open"), 350);
    }, 700);
  };

  return (
    <>
      <AnimatePresence mode="wait">
        <motion.div key={route} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
          {route === "booth" ? (
            <Suspense fallback={<BoothFallback />}>
              <BoothPage onHome={() => navigate("home")} roomParam={room} clearRoomParam={() => navigate("booth")} />
            </Suspense>
          ) : (
            <BoothHome onEnter={enterBooth} />
          )}
        </motion.div>
      </AnimatePresence>
      <Curtains state={curtain} />
    </>
  );
}
