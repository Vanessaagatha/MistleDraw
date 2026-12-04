import { Camera, CircleUserRound, Home, Images, Users } from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import type { ReactNode } from "react";
import { StarMark } from "./Logo";

export type NavTarget = "home" | "booth" | "album" | "together" | "account";

interface Item {
  id: NavTarget;
  label: string;
  short: string;
  icon: ReactNode;
}

const ITEMS: Item[] = [
  { id: "home", label: "Home", short: "Home", icon: <Home className="size-[18px]" /> },
  { id: "booth", label: "Enter the Booth", short: "Booth", icon: <Camera className="size-[18px]" /> },
  { id: "album", label: "My Album", short: "Album", icon: <Images className="size-[18px]" /> },
  { id: "together", label: "Draw Together", short: "Together", icon: <Users className="size-[18px]" /> },
];

/**
 * The main navigation outside the booth: a hand-drawn pill bar at the top on wide screens (lg+),
 * and a paper tab bar along the bottom on phones and tablets. The last item is "Sign in", or "Profile"
 * once signed in (hidden when accounts aren't configured).
 */
export function MainNav({ current, onGo }: { current: NavTarget; onGo: (to: NavTarget) => void }) {
  const { status, profile } = useAuth();
  const items: Item[] =
    status === "disabled"
      ? ITEMS
      : [
          ...ITEMS,
          status === "signed-in"
            ? {
                id: "account",
                label: "Profile",
                short: "Profile",
                icon: profile?.avatarUrl ? (
                  <img src={profile.avatarUrl} alt="" referrerPolicy="no-referrer" className="size-[18px] rounded-full object-cover" />
                ) : (
                  <CircleUserRound className="size-[18px]" />
                ),
              }
            : { id: "account", label: "Sign in", short: "Sign in", icon: <CircleUserRound className="size-[18px]" /> },
        ];
  return (
    <>
      <nav aria-label="Main" className="relative z-20 mx-auto hidden w-full max-w-5xl items-center justify-between gap-4 px-6 pt-5 lg:flex">
        <button onClick={() => onGo("home")} className="focus-ring flex items-center gap-2 rounded-full pr-2 text-2xl font-semibold text-berry">
          <StarMark size={26} /> MistleDraw
        </button>
        <ul className="paper flex items-center gap-0.5 rounded-full p-1 lg:gap-1">
          {items.map((it) => {
            const active = it.id === current;
            return (
              <li key={it.id}>
                <button
                  onClick={() => onGo(it.id)}
                  aria-current={active ? "page" : undefined}
                  data-testid={`nav-${it.id}`}
                  className={`focus-ring flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-sm font-semibold transition lg:px-3.5 ${
                    active ? "bg-ink text-paper-light" : "text-ink/75 hover:bg-gold/25 hover:text-ink"
                  }`}
                >
                  {it.icon}
                  {it.label}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Phones and tablets: a tab bar you can reach with a thumb. */}
      <nav aria-label="Main" className="fixed inset-x-2 bottom-2 z-40 mx-auto max-w-lg lg:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <ul className={`paper grid rounded-[22px] p-1 ${items.length === 5 ? "grid-cols-5" : "grid-cols-4"}`}>
          {items.map((it) => {
            const active = it.id === current;
            return (
              <li key={it.id}>
                <button
                  onClick={() => onGo(it.id)}
                  aria-current={active ? "page" : undefined}
                  aria-label={it.label}
                  className={`focus-ring flex w-full flex-col items-center gap-0.5 rounded-[18px] py-1.5 text-[11px] font-semibold ${
                    active ? "bg-ink text-paper-light" : "text-ink/75"
                  }`}
                >
                  {it.icon}
                  {it.short}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
