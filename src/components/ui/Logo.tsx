export function StarMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="drop-shadow-[0_0_10px_rgba(221,187,121,0.55)]">
      <path d="M16 2.5l3.4 8.2 8.8.8-6.7 5.9 2 8.6L16 21.4 8.5 26l2-8.6L3.8 11.5l8.8-.8z" fill="#DDBB79" />
      <circle cx="16" cy="15" r="2.2" fill="#F5EBD8" />
    </svg>
  );
}

export function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  const text = size === "lg" ? "text-3xl" : "text-xl";
  return (
    <span className="inline-flex items-center gap-2">
      <StarMark size={size === "lg" ? 34 : 24} />
      <span className={`font-display font-semibold tracking-wide text-ivory ${text}`}>
        Mistle<em className="gold-text font-medium">Draw</em>
      </span>
    </span>
  );
}
