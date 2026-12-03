import { Camera, Hand, Pointer, ShieldCheck, Sparkles, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Dialog } from "../studio/Dialog";

export type InfoTab = "how" | "together" | "privacy";

const TABS: { id: InfoTab; label: string }[] = [
  { id: "how", label: "How it works" },
  { id: "together", label: "Draw together" },
  { id: "privacy", label: "Privacy" },
];

function Row({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-ink bg-paper text-berry">{icon}</span>
      <span>
        <b className="block font-semibold">{title}</b>
        <span className="text-sm text-ink/70">{children}</span>
      </span>
    </li>
  );
}

export function InfoSheet({ tab, onTab, onClose }: { tab: InfoTab | null; onTab: (t: InfoTab) => void; onClose: () => void }) {
  return (
    <Dialog open={tab !== null} onClose={onClose} title="MistleDraw" wide testId="info-sheet">
      <div role="tablist" className="mt-4 flex gap-1 rounded-full border-2 border-ink/70 bg-paper p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => onTab(t.id)}
            className={`focus-ring flex-1 rounded-full px-2 py-1.5 text-sm font-medium ${tab === t.id ? "bg-berry text-paper-light" : "text-ink/70"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <ul className="mt-6 space-y-5" role="tabpanel">
        {tab === "how" && (
          <>
            <Row icon={<Camera className="size-5" />} title="Step into the booth">Press enter and allow your camera. Video never leaves your device.</Row>
            <Row icon={<Pointer className="size-5" />} title="Point to draw">Index finger up paints glowing light around you, right on the camera picture.</Row>
            <Row icon={<Hand className="size-5" />} title="Open hand to lift">Open your hand (or any other pose) to move without drawing.</Row>
            <Row icon={<Sparkles className="size-5" />} title="Strike your poses">Pick 3 or 4 shots and press the red shutter: each shot gets a countdown, and together they become one photo strip you can download.</Row>
          </>
        )}
        {tab === "together" && (
          <>
            <Row icon={<Users className="size-5" />} title="Invite up to 5 friends">In the booth, press Draw together and send the link. Everyone draws live on the same canvas, each from their own camera.</Row>
            <Row icon={<Sparkles className="size-5" />} title="Everyone gets their own strip">Your friends' doodles appear in your photos and yours in theirs.</Row>
            <Row icon={<ShieldCheck className="size-5" />} title="Only doodles travel">Strokes, cursors and names are sent directly between browsers. Camera video is never shared.</Row>
          </>
        )}
        {tab === "privacy" && (
          <>
            <Row icon={<ShieldCheck className="size-5" />} title="Your camera stays on your device">Hand tracking (MediaPipe) runs inside your browser. No video or photo is uploaded.</Row>
            <Row icon={<Camera className="size-5" />} title="Strips are yours">Strips are created in your browser and saved to your downloads. A tiny preview of your latest strips is kept on this device for the booth window.</Row>
            <Row icon={<Users className="size-5" />} title="No accounts, no tracking">There's no sign-up, no database and no analytics.</Row>
          </>
        )}
      </ul>
    </Dialog>
  );
}
