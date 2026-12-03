import { Check, Copy, Crown, Loader2, LogOut, MessageCircle, ShieldCheck, Users } from "lucide-react";
import { useState } from "react";
import type { CollabState } from "../../hooks/useCollab";
import { inviteLink } from "../../hooks/useHashRoute";
import { ROOM_ERROR_TEXT } from "../../lib/collab/errors";
import { GhostButton, GoldButton } from "../ui/Buttons";
import { Dialog } from "./Dialog";
import { Avatar } from "./Participants";


export function NameField({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">Your name</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={24}
        autoFocus={autoFocus}
        placeholder="e.g. Gatha"
        className="focus-ring w-full rounded-xl border border-ivory/15 bg-forest-deep/70 px-3.5 py-2.5 text-sm placeholder:text-ivory/35"
      />
    </label>
  );
}

export function InvitePanel({
  open,
  onClose,
  collab,
  name,
  onName,
  onHost,
  onLeave,
}: {
  open: boolean;
  onClose: () => void;
  collab: CollabState;
  name: string;
  onName: (n: string) => void;
  onHost: () => void;
  onLeave: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const link = collab.roomId && collab.role === "host" ? inviteLink(collab.roomId) : "";
  const host = collab.participants.find((p) => p.host);

  return (
    <Dialog open={open} onClose={onClose} title={collab.status === "joined" ? "Drawing together" : "Draw together"} testId="invite-panel">
      {(collab.status === "idle" || collab.status === "error" || collab.status === "ended") && (
        <div className="mt-3 space-y-5">
          <p className="text-sm leading-relaxed text-ivory/70">
            Invite up to 5 friends with a link. Everyone draws on their own camera and sees each other's strokes live.
          </p>
          <p className="flex items-start gap-2 rounded-2xl bg-ivory/5 px-3.5 py-3 text-xs leading-relaxed text-ivory/65">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-frost" />
            Only strokes, cursor positions and your name are shared — never your camera video.
          </p>
          <NameField value={name} onChange={onName} autoFocus />
          {collab.status === "error" && collab.error && (
            <p role="alert" className="text-sm text-[#E8737E]">
              {ROOM_ERROR_TEXT[collab.error]}
            </p>
          )}
          <GoldButton onClick={onHost} disabled={!name.trim()} className="w-full !py-3.5 !text-sm">
            <Users className="size-4" /> Create invite link
          </GoldButton>
        </div>
      )}

      {collab.status === "connecting" && (
        <p className="mt-6 flex items-center gap-3 text-sm text-ivory/75">
          <Loader2 className="size-5 animate-spin text-gold" /> Opening your canvas to friends…
        </p>
      )}

      {collab.status === "hosting" && (
        <div className="mt-4 space-y-5">
          <p className="text-sm text-ivory/70">Send this link. It works while you keep this tab open.</p>
          <div className="flex gap-2">
            <input
              readOnly
              value={link}
              aria-label="Invite link"
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 rounded-xl border border-ivory/15 bg-forest-deep/70 px-3 py-2.5 font-mono text-xs"
            />
            <GhostButton
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy"}
            </GhostButton>
          </div>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`Come draw Christmas magic with me on MistleDraw ✨ ${link}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="focus-ring flex w-full items-center justify-center gap-2 rounded-full bg-[#25d366] px-5 py-3 text-sm font-semibold text-white hover:brightness-95"
          >
            <MessageCircle className="size-4" /> Share on WhatsApp
          </a>
        </div>
      )}

      {(collab.status === "hosting" || collab.status === "joined") && (
        <div className="mt-6 border-t border-ivory/10 pt-5">
          <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold/80">
            On the canvas ({collab.participants.length})
          </h3>
          <ul className="space-y-2">
            {collab.participants.map((p) => (
              <li key={p.id} className="flex items-center gap-3 text-sm">
                <Avatar p={p} size={30} />
                <span className="flex-1 truncate">{p.name}</span>
                {p.host && <Crown className="size-4 text-gold" aria-label="Host" />}
              </li>
            ))}
          </ul>
          <GhostButton onClick={onLeave} className="mt-5 w-full !border-[#A13942]/60 !text-[#E8737E] hover:!border-[#E8737E]">
            <LogOut className="size-4" /> {collab.role === "host" ? "End session for everyone" : `Leave ${host?.name ?? "the"}'s canvas`}
          </GhostButton>
        </div>
      )}
    </Dialog>
  );
}
