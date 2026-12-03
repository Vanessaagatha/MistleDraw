import { Loader2, ShieldCheck, Sparkles } from "lucide-react";
import type { CollabState } from "../../hooks/useCollab";
import { SecondaryButton, PrimaryButton } from "../ui/Buttons";
import { Dialog } from "./Dialog";
import { ROOM_ERROR_TEXT } from "../../lib/collab/errors";
import { NameField } from "./InvitePanel";

/** Shown when someone opens an invite link. */
export function JoinDialog({
  open,
  collab,
  name,
  onName,
  onJoin,
  onDismiss,
  hasDrawing,
}: {
  open: boolean;
  collab: CollabState;
  name: string;
  onName: (n: string) => void;
  onJoin: () => void;
  onDismiss: () => void;
  hasDrawing: boolean;
}) {
  const connecting = collab.status === "connecting";
  return (
    <Dialog open={open} onClose={onDismiss} title="You're invited ✨" testId="join-dialog">
      <div className="mt-3 space-y-5">
        <p className="text-sm leading-relaxed text-ink/80">A friend wants to draw Christmas magic with you. Pick a name they'll see next to your brush.</p>
        <p className="flex items-start gap-2 rounded-2xl bg-ink/5 px-3.5 py-3 text-xs leading-relaxed text-ink/80">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-frost-deep" />
          Your camera stays private. Only strokes and your cursor are shared.
        </p>
        <NameField value={name} onChange={onName} autoFocus />
        {hasDrawing && <p className="text-xs text-berry">Joining replaces your current drawing with the shared canvas.</p>}
        {collab.status === "error" && collab.error && (
          <p role="alert" className="text-sm text-berry">
            {ROOM_ERROR_TEXT[collab.error]}
          </p>
        )}
        <div className="flex flex-col gap-3 sm:flex-row">
          <PrimaryButton onClick={onJoin} disabled={!name.trim() || connecting} className="flex-1 !py-3.5 !text-sm">
            {connecting ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {connecting ? "Connecting…" : collab.status === "error" ? "Try again" : "Join the canvas"}
          </PrimaryButton>
          <SecondaryButton onClick={onDismiss}>Draw on my own</SecondaryButton>
        </div>
      </div>
    </Dialog>
  );
}
