import { COLORS } from "../../config/palette";
import { cameraToSelfie } from "./geometry";
import type { DrawOp } from "./types";
import type { HandFrame } from "../vision/types";

const MIN_STEP = 0.0035; // ignore sub-pixel jitter while the pen is down
const FLUSH_MS = 45; // batch new points (keeps network messages small)

let counter = 0;
const newId = (author: string) => `${author}-${Date.now().toString(36)}-${(counter++).toString(36)}`;

/**
 * Turns hand frames into drawing operations:
 * pointing (index up) = pen down, anything else = pen up.
 * Pure logic — no DOM, no React — so it is easy to test and reuse.
 */
export class PenEngine {
  private strokeId: string | null = null;
  private last: { u: number; v: number } | null = null;
  private pending: number[] = [];
  private lastFlush = 0;
  author: string;
  color: string = COLORS.gold;
  size = 18;
  enabled = true;
  private readonly emit: (op: DrawOp) => void;

  constructor(author: string, emit: (op: DrawOp) => void) {
    this.author = author;
    this.emit = emit;
  }

  get drawing() {
    return this.strokeId !== null;
  }

  update(frame: HandFrame, now: number) {
    const penDown = this.enabled && frame.present && frame.gesture === "point" && frame.tip !== null;
    if (!penDown) {
      this.lift();
      return;
    }
    const u = cameraToSelfie(frame.tip!.x);
    const v = frame.tip!.y;

    if (!this.strokeId) {
      this.strokeId = newId(this.author);
      this.emit({ type: "start", id: this.strokeId, author: this.author, color: this.color, size: this.size, u, v });
      this.last = { u, v };
      this.lastFlush = now;
      return;
    }
    if (this.last && Math.hypot(u - this.last.u, v - this.last.v) >= MIN_STEP) {
      this.pending.push(round(u), round(v));
      this.last = { u, v };
    }
    if (this.pending.length && now - this.lastFlush >= FLUSH_MS) this.flush(now);
  }

  lift() {
    if (!this.strokeId) return;
    this.flush(0);
    this.emit({ type: "end", id: this.strokeId });
    this.strokeId = null;
    this.last = null;
  }

  private flush(now: number) {
    if (this.strokeId && this.pending.length) {
      this.emit({ type: "append", id: this.strokeId, points: this.pending });
      this.pending = [];
    }
    this.lastFlush = now;
  }
}

const round = (n: number) => Math.round(n * 10000) / 10000;
