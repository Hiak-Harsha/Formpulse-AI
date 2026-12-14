/**
 * Adaptive One Euro Filter (Casiez et al., CHI 2012) for noisy real-time pose coordinates.
 * Suppresses high-frequency jitter during slow pauses while keeping lag near zero during fast reps.
 */
export class OneEuroFilter1D {
  private minCutoff: number;
  private beta: number;
  private dCutoff: number;
  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev: number | null = null;

  constructor(minCutoff = 1.2, beta = 0.05, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  private alpha(cutoff: number, dt: number): number {
    const tau = 1.0 / (2 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / dt);
  }

  filter(x: number, timestampMs: number): number {
    if (this.xPrev === null || this.tPrev === null) {
      this.xPrev = x;
      this.tPrev = timestampMs;
      return x;
    }

    const dt = Math.max(1e-3, (timestampMs - this.tPrev) / 1000);
    const dx = (x - this.xPrev) / dt;
    const edx = this.alpha(this.dCutoff, dt) * dx + (1 - this.alpha(this.dCutoff, dt)) * this.dxPrev;
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const a = this.alpha(cutoff, dt);
    const filtered = a * x + (1 - a) * this.xPrev;

    this.xPrev = filtered;
    this.dxPrev = edx;
    this.tPrev = timestampMs;
    return filtered;
  }

  reset(): void {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }
}

export interface Point3D {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export class LandmarkSmoother {
  private filters: { x: OneEuroFilter1D; y: OneEuroFilter1D; z: OneEuroFilter1D }[] = [];

  smooth<T extends Point3D>(landmarks: T[], timestampMs: number): T[] {
    if (this.filters.length !== landmarks.length) {
      this.filters = landmarks.map(() => ({
        x: new OneEuroFilter1D(1.5, 0.25, 1.0),
        y: new OneEuroFilter1D(1.5, 0.25, 1.0),
        z: new OneEuroFilter1D(1.2, 0.15, 1.0),
      }));
    }

    return landmarks.map((lm, i) => {
      const f = this.filters[i];
      return {
        ...lm,
        x: f.x.filter(lm.x, timestampMs),
        y: f.y.filter(lm.y, timestampMs),
        z: lm.z !== undefined ? f.z.filter(lm.z, timestampMs) : undefined,
      };
    });
  }

  reset(): void {
    for (const f of this.filters) {
      f.x.reset();
      f.y.reset();
      f.z.reset();
    }
  }
}
