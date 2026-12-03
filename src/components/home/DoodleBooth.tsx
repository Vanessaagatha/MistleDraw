import { COLORS } from "../../config/palette";
import { motion } from "framer-motion";
import { LogIn } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

/**
 * An original hand-drawn Christmas photobooth. Every line draws itself on load
 * (pathLength=1 + stroke-dashoffset), then the "enter" sign pops in.
 * Your latest strips are shown in the "featured strips" window.
 */

const INK = COLORS.ink;
const P = { pathLength: 1 } as const;

function Group({ delay, children, className = "draw" }: { delay: number; children: ReactNode; className?: string }) {
  return (
    <g className={className} style={{ "--d": `${delay}s` } as CSSProperties}>
      {children}
    </g>
  );
}

/** Small five-point star centred on (x, y). */
const starPath = (x: number, y: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    return `${i ? "L" : "M"}${(x + rr * Math.cos(a)).toFixed(1)} ${(y + rr * Math.sin(a)).toFixed(1)}`;
  }).join(" ") + "Z";

const BULBS = [COLORS.berryLight, COLORS.gold, COLORS.frost, COLORS.berryLight, COLORS.gold, COLORS.frost, COLORS.berryLight, COLORS.gold, COLORS.frost, COLORS.berryLight, COLORS.gold, COLORS.frost, COLORS.berryLight, COLORS.gold];

export function DoodleBooth({ strips, onEnter }: { strips: string[]; onEnter: () => void }) {
  const slots = [0, 1, 2, 3, 4];
  return (
    <div className="relative mx-auto w-full max-w-[760px]">
      <svg viewBox="0 0 800 700" className="block h-auto w-full" role="img" aria-label="A hand-drawn Christmas photobooth">
        <defs>
          <filter id="rough" x="-2%" y="-2%" width="104%" height="104%">
            <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="11" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" />
          </filter>
          <clipPath id="window">
            <rect x="112" y="237" width="216" height="116" />
          </clipPath>
        </defs>

        <g filter="url(#rough)" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          {/* Stars in the night sky */}
          <Group delay={2.6} className="fade">
            {[
              [610, 62, 13],
              [690, 118, 9],
              [752, 52, 7],
              [575, 128, 6],
            ].map(([x, y, r]) => (
              <path key={x} d={starPath(x, y, r)} fill={COLORS.gold} strokeWidth={2} className="animate-twinkle" />
            ))}
          </Group>

          {/* Sign */}
          <Group delay={0}>
            <rect {...P} x="70" y="40" width="470" height="104" />
            <rect {...P} x="83" y="53" width="444" height="78" />
          </Group>
          <Group delay={0.5} className="fade">
            <text x="305" y="110" textAnchor="middle" fill={INK} stroke="none" style={{ font: "500 54px Fredoka, sans-serif", letterSpacing: "5px" }}>
              MISTLEDRAW
            </text>
          </Group>
          {/* Snow on the sign */}
          <Group delay={0.6}>
            <path {...P} fill={COLORS.paperLight} d="M66 44 q10 -16 26 -8 q12 -12 28 -2 q8 -10 22 -4 q6 4 4 14 L66 44Z" />
            <path {...P} fill={COLORS.paperLight} d="M430 40 q14 -14 30 -6 q16 -10 30 0 q14 -6 22 4 q8 2 8 8 L430 40Z" />
          </Group>
          {/* Holly */}
          <Group delay={0.9}>
            <path {...P} fill={COLORS.leaf} d="M512 136 q18 -26 46 -14 q-8 8 -4 18 q-12 -2 -16 8 q-10 -10 -26 -12Z" />
            <path {...P} fill={COLORS.leaf} d="M512 136 q-6 -30 18 -44 q2 12 12 14 q-8 8 -2 18 q-14 -2 -28 12Z" />
            <circle {...P} cx="512" cy="136" r="7" fill={COLORS.berryLight} />
            <circle {...P} cx="502" cy="146" r="6" fill={COLORS.berryLight} />
            <circle {...P} cx="522" cy="148" r="6" fill={COLORS.berryLight} />
          </Group>

          {/* Posts */}
          <Group delay={0.7}>
            <path {...P} d="M118 144 V172 M130 144 V172 M480 144 V172 M492 144 V172" />
          </Group>

          {/* Booth body */}
          <Group delay={0.9}>
            <rect {...P} x="56" y="172" width="688" height="470" />
            <path {...P} d="M56 188 H744" />
            <path {...P} d="M380 188 V642 M578 188 V642" />
          </Group>
          {/* Snow on the roof */}
          <Group delay={1.3}>
            <path {...P} fill={COLORS.paperLight} d="M50 176 q14 -20 34 -8 q16 -16 36 -2 q18 -12 34 0 q20 -14 38 2 q10 -6 18 6 L50 176Z" />
            <path {...P} fill={COLORS.paperLight} d="M560 176 q16 -18 36 -6 q14 -14 32 -2 q20 -12 36 2 q18 -10 34 0 q8 0 8 6 L560 176Z" />
          </Group>
          {/* String of lights */}
          <Group delay={1.5}>
            <path {...P} strokeWidth={2} d="M60 194 Q130 222 200 196 T340 196 T480 196 T620 196 T740 196" />
          </Group>
          <Group delay={1.9} className="fade">
            {BULBS.map((c, i) => {
              const x = 82 + i * 48;
              const y = 196 + Math.sin(((x - 60) / 140) * Math.PI) * 13 + 9;
              return (
                <g key={i} className="animate-twinkle" style={{ animationDelay: `${(i * 0.37) % 2.6}s` }}>
                  <ellipse cx={x} cy={y} rx="6" ry="8.5" fill={c} strokeWidth={2} />
                </g>
              );
            })}
          </Group>

          {/* Featured strips window */}
          <Group delay={1.6}>
            <rect {...P} x="100" y="225" width="240" height="140" />
            <rect {...P} x="112" y="237" width="216" height="116" fill={COLORS.forestLight} />
          </Group>
          <Group delay={2.2} className="fade">
            <g clipPath="url(#window)">
              {slots.map((i) => {
                const x = 127 + i * 38;
                const src = strips[i];
                return src ? (
                  <image key={i} href={src} x={x} y={247} width={30} height={96} preserveAspectRatio="xMidYMid slice" style={{ filter: "none" }} />
                ) : (
                  <g key={i} transform={`rotate(${[-4, 3, -2, 5, -3][i]} ${x + 15} 295)`}>
                    <rect x={x} y={249} width={30} height={92} fill={COLORS.paperLight} strokeWidth={1.5} />
                    {[0, 1, 2, 3].map((k) => (
                      <rect key={k} x={x + 4} y={253 + k * 21.5} width={22} height={17} fill={[COLORS.frost, COLORS.gold, COLORS.berryLight, COLORS.frost][(i + k) % 4]} opacity={0.55} stroke="none" />
                    ))}
                  </g>
                );
              })}
            </g>
          </Group>
          {/* Annotation */}
          <Group delay={2.4}>
            <path {...P} strokeWidth={2.4} d="M258 428 C 246 414, 242 398, 254 378 M254 378 L242 388 M254 378 L262 391" />
          </Group>
          <Group delay={2.5} className="fade">
            <text x="262" y="458" textAnchor="middle" fill={INK} stroke="none" transform="rotate(-4 262 458)" style={{ font: "600 30px Caveat, cursive" }}>
              {strips.length ? "your strips" : "featured strips"}
            </text>
          </Group>

          {/* Strip printer slot */}
          <Group delay={1.8}>
            <rect {...P} x="110" y="420" width="44" height="38" />
            <circle {...P} cx="119" cy="429" r="2.5" />
            <circle {...P} cx="145" cy="429" r="2.5" />
            <circle {...P} cx="119" cy="449" r="2.5" />
            <circle {...P} cx="145" cy="449" r="2.5" />
            <path {...P} d="M126 439 H138 M132 433 L132 445" strokeWidth={2} />
            <rect {...P} x="112" y="468" width="40" height="120" />
            <rect {...P} x="122" y="478" width="20" height="100" />
            <path {...P} d="M127 488 V570 M137 488 V570" strokeWidth={1.6} />
          </Group>

          {/* Wreath */}
          <Group delay={2.0}>
            <circle {...P} cx="290" cy="530" r="38" fill={COLORS.leaf} />
            <circle {...P} cx="290" cy="530" r="19" fill={COLORS.paper} />
            <path {...P} strokeWidth={2} d="M260 512 l8 4 M318 518 l-8 3 M272 558 l6 -6 M310 556 l-6 -5 M290 494 v8 M254 536 l8 -2 M326 542 l-8 -2" />
          </Group>
          <Group delay={2.3}>
            <path {...P} fill={COLORS.berryLight} d="M290 566 l-18 -10 q-4 12 4 20Z M290 566 l18 -10 q4 12 -4 20Z" />
            <path {...P} fill={COLORS.berryLight} d="M286 568 l-9 18 M294 568 l9 18" />
            <circle {...P} cx="290" cy="566" r="5" fill={COLORS.berryLight} />
          </Group>

          {/* Curtain */}
          <Group delay={1.2}>
            <path {...P} strokeWidth={3.4} d="M380 204 H578" />
            <path
              {...P}
              fill={COLORS.berryLight}
              fillOpacity={0.22}
              d="M386 206 C 398 280, 384 360, 398 452 Q 412 470 426 452 Q 440 476 456 456 Q 470 476 486 458 Q 500 478 516 458 Q 530 476 546 456 Q 560 470 572 452 C 562 360, 576 280, 572 206Z"
            />
            {[410, 436, 462, 490, 518, 546].map((x, i) => (
              <path key={x} {...P} strokeWidth={2.4} d={`M${x} 210 C ${x + (i % 2 ? 10 : -10)} 290, ${x + (i % 2 ? -8 : 8)} 370, ${x + (i % 2 ? 4 : -4)} 456`} />
            ))}
          </Group>
          {/* Stool */}
          <Group delay={1.7}>
            <ellipse {...P} cx="478" cy="514" rx="50" ry="14" fill={COLORS.paperLight} />
            <path {...P} d="M428 514 v10 q50 22 100 0 v-10" />
            <path {...P} d="M470 534 V606 M486 534 V606" />
            <ellipse {...P} cx="478" cy="612" rx="38" ry="10" />
          </Group>

          {/* Mirror */}
          <Group delay={1.4}>
            <rect {...P} x="600" y="228" width="118" height="170" fill={COLORS.frost} fillOpacity={0.3} />
            <path {...P} strokeWidth={2.4} d="M616 250 l22 -14 M618 264 l30 -20 M690 388 l20 -14 M700 392 l14 -10" />
          </Group>
          {/* Candy cane */}
          <Group delay={2.1}>
            <path {...P} strokeWidth={9} stroke={COLORS.paper} d="M622 632 V520 q0 -24 22 -24 q22 0 22 22" />
            <path {...P} strokeWidth={2} d="M617 632 V520 q0 -30 27 -30 q27 0 27 28 M627 632 V522 q0 -18 17 -18 q17 0 17 16" />
          </Group>
          <Group delay={2.5} className="fade">
            <path strokeWidth={8} stroke={COLORS.berryLight} strokeDasharray="9 11" d="M622 630 V520 q0 -24 22 -24 q22 0 22 22" />
          </Group>
          {/* Hot cocoa */}
          <Group delay={2.3}>
            <path {...P} fill={COLORS.paperLight} d="M680 588 h44 l-4 48 h-36z" />
            <path {...P} d="M722 598 q16 0 14 14 q-2 12 -16 10" />
            <path {...P} fill={COLORS.berryLight} d="M682 606 h40 l-1 10 h-38z" />
            <path {...P} strokeWidth={2.2} d="M692 578 q-6 -10 2 -18 q8 -8 0 -16 M708 578 q-6 -10 2 -18 q8 -8 0 -16" />
          </Group>

          {/* Snowy ground */}
          <Group delay={2.4}>
            <path {...P} strokeWidth={2.4} d="M14 650 q40 -10 80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t66 0" />
          </Group>
          <Group delay={2.6} className="fade">
            <text x="74" y="626" fill={INK} stroke="none" style={{ font: "600 24px Caveat, cursive" }}>
              draw your christmas magic ✦
            </text>
          </Group>
        </g>
      </svg>

      {/* The "enter" sign is a real button, placed over the curtain */}
      <motion.button
        onClick={onEnter}
        initial={{ opacity: 0, scale: 0.6, rotate: -8 }}
        animate={{ opacity: 1, scale: 1, rotate: -2 }}
        transition={{ delay: 2.4, type: "spring", stiffness: 260, damping: 14 }}
        whileHover={{ rotate: 0, scale: 1.06 }}
        whileTap={{ scale: 0.96 }}
        className="focus-ring absolute flex items-center gap-2 border-[3px] border-ink bg-paper-light px-[2.2%] py-[1.1%] text-[clamp(1rem,3.2vw,1.6rem)] font-medium text-ink shadow-[4px_4px_0_var(--color-ink)] hover:bg-white"
        style={{ left: "49.5%", top: "54%", transform: "translate(-50%, -50%)" }}
        aria-label="Enter the photobooth"
        data-testid="enter-booth"
      >
        enter <LogIn className="size-[1.1em]" strokeWidth={2.4} />
      </motion.button>
    </div>
  );
}
