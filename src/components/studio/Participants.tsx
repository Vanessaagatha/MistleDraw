import type { Participant } from "../../lib/collab/protocol";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

export function Avatar({ p, size = 32 }: { p: Participant; size?: number }) {
  return (
    <span
      title={p.host ? `${p.name} (host)` : p.name}
      className="inline-grid shrink-0 place-items-center rounded-full font-semibold text-forest ring-2 ring-paper-light"
      style={{ width: size, height: size, background: p.color, fontSize: size * 0.38 }}
    >
      {initials(p.name)}
    </span>
  );
}

/** Small stack of everyone in the session, shown in the top bar. */
export function ParticipantStack({ participants, onClick }: { participants: Participant[]; onClick: () => void }) {
  if (participants.length === 0) return null;
  const shown = participants.slice(0, 4);
  return (
    <button
      onClick={onClick}
      aria-label={`${participants.length} people drawing: ${participants.map((p) => p.name).join(", ")}`}
      className="focus-ring paper-soft flex h-11 items-center rounded-full pl-1.5 pr-3"
      data-testid="participants"
    >
      <span className="flex">
        {shown.map((p, i) => (
          <span key={p.id} style={{ marginLeft: i ? -10 : 0 }}>
            <Avatar p={p} size={30} />
          </span>
        ))}
      </span>
      <span className="ml-2 text-sm font-medium">{participants.length}</span>
    </button>
  );
}
