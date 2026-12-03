/**
 * One Euro filter (Casiez et al., 2012): an adaptive low-pass filter.
 * Slow movements are smoothed strongly (no jitter); fast movements pass through
 * with little lag. Values should be in a "pixel-like" range (we filter on 0..1000).
 */
class LowPass {
  private y: number | null = null;
  filter(x: number, alpha: number) {
    this.y = this.y === null ? x : alpha * x + (1 - alpha) * this.y;
    return this.y;
  }
  last() {
    return this.y;
  }
  reset() {
    this.y = null;
  }
}

function alpha(cutoff: number, dt: number) {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

export class OneEuroFilter {
  private x = new LowPass();
  private dx = new LowPass();
  private lastTime: number | null = null;
  minCutoff: number;
  beta: number;
  private readonly dCutoff: number;

  constructor(minCutoff: number, beta: number, dCutoff = 1) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  /** @param timeMs monotonic timestamp in milliseconds */
  filter(value: number, timeMs: number): number {
    const dt = this.lastTime === null ? 1 / 60 : Math.max((timeMs - this.lastTime) / 1000, 1e-3);
    this.lastTime = timeMs;
    const prev = this.x.last();
    const derivative = prev === null ? 0 : (value - prev) / dt;
    const edx = this.dx.filter(derivative, alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.x.filter(value, alpha(cutoff, dt));
  }

  reset() {
    this.x.reset();
    this.dx.reset();
    this.lastTime = null;
  }
}

/** Smooths a 2D point in normalized (0..1) space. */
export class PointSmoother {
  private static readonly SCALE = 1000;
  private fx: OneEuroFilter;
  private fy: OneEuroFilter;

  constructor(minCutoff: number, beta: number) {
    this.fx = new OneEuroFilter(minCutoff, beta);
    this.fy = new OneEuroFilter(minCutoff, beta);
  }

  configure(minCutoff: number, beta: number) {
    this.fx.minCutoff = this.fy.minCutoff = minCutoff;
    this.fx.beta = this.fy.beta = beta;
  }

  filter(x: number, y: number, timeMs: number) {
    const s = PointSmoother.SCALE;
    return { x: this.fx.filter(x * s, timeMs) / s, y: this.fy.filter(y * s, timeMs) / s };
  }

  reset() {
    this.fx.reset();
    this.fy.reset();
  }
}
