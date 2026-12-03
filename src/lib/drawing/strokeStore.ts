import type { DrawOp, Stroke } from "./types";

const MAX_STROKES = 2000;
const MAX_POINTS_PER_STROKE = 20000; // 10k points

/**
 * The canvas contents, as data. Local drawing and remote collaborators both change it
 * only through `apply(op)`, so every screen converges on the same picture.
 */
export class StrokeStore {
  private strokes = new Map<string, Stroke>();
  private listeners = new Set<() => void>();
  /** Bumps whenever a finished stroke appears/disappears (the ink layer redraws then). */
  committedVersion = 0;
  /** Bumps on any change (live layers and counters read this). */
  version = 0;

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(committed: boolean) {
    this.version++;
    if (committed) this.committedVersion++;
    this.listeners.forEach((fn) => fn());
  }

  apply(op: DrawOp) {
    switch (op.type) {
      case "start": {
        if (this.strokes.has(op.id) || this.strokes.size >= MAX_STROKES) return;
        this.strokes.set(op.id, {
          id: op.id,
          author: op.author,
          color: op.color,
          size: op.size,
          points: [op.u, op.v],
          done: false,
        });
        this.emit(false);
        return;
      }
      case "append": {
        const s = this.strokes.get(op.id);
        if (!s || s.done || s.points.length + op.points.length > MAX_POINTS_PER_STROKE) return;
        s.points.push(...op.points);
        this.emit(false);
        return;
      }
      case "end": {
        const s = this.strokes.get(op.id);
        if (!s || s.done) return;
        s.done = true;
        this.emit(true);
        return;
      }
      case "remove":
        if (this.strokes.delete(op.id)) this.emit(true);
        return;
      case "clear":
        if (this.strokes.size) {
          this.strokes.clear();
          this.emit(true);
        }
        return;
    }
  }

  all(): Stroke[] {
    return [...this.strokes.values()];
  }

  finished(): Stroke[] {
    return this.all().filter((s) => s.done);
  }

  active(): Stroke[] {
    return this.all().filter((s) => !s.done);
  }

  count() {
    return this.strokes.size;
  }

  /** Most recent finished stroke by this author (for undo). */
  lastBy(author: string): Stroke | undefined {
    const mine = this.all().filter((s) => s.author === author && s.done);
    return mine[mine.length - 1];
  }

  /** Replaces everything (a guest receiving the host's canvas when joining). */
  load(strokes: Stroke[]) {
    this.strokes = new Map(strokes.map((s) => [s.id, { ...s, points: [...s.points] }]));
    this.emit(true);
  }
}
