import { COLORS } from "../../config/palette";
export function StarMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path d="M16 2.5l3.4 8.2 8.8.8-6.7 5.9 2 8.6L16 21.4 8.5 26l2-8.6L3.8 11.5l8.8-.8z" fill={COLORS.gold} stroke={COLORS.ink} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-1.5">
      <StarMark />
      <span className="text-xl font-semibold tracking-wide text-ink">
        Mistle<span className="text-berry">Draw</span>
      </span>
    </span>
  );
}
