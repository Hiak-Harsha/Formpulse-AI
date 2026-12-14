import { describe, expect, it } from 'vitest';
import {
  calculateAngle,
  createInitialTrackerState,
  evaluateFrame,
  type Landmark,
} from './biomechanics';
import { LandmarkSmoother } from './oneEuroFilter';

function makeLandmarks(overrides: Record<number, Landmark>): Landmark[] {
  const arr: Landmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 1,
  }));
  for (const [idx, lm] of Object.entries(overrides)) {
    arr[Number(idx)] = { visibility: 1, z: 0, ...lm };
  }
  return arr;
}

describe('biomechanics & One Euro smoothing engine', () => {
  it('computes 3D joint angles accurately', () => {
    const a = { x: 0, y: 1, z: 0 };
    const b = { x: 0, y: 0, z: 0 };
    const c = { x: 0, y: 0, z: 1 };
    expect(Math.round(calculateAngle(a, b, c))).toBe(90);
  });

  it('reduces high-frequency jitter with One Euro Filter', () => {
    const smoother = new LandmarkSmoother();
    const f1 = smoother.smooth([{ x: 0.5, y: 0.5, z: 0 }], 0);
    const f2 = smoother.smooth([{ x: 0.54, y: 0.5, z: 0 }], 16); // sudden 1-frame spike
    expect(f1[0].x).toBe(0.5);
    expect(f2[0].x).toBeLessThan(0.52); // spike damped heavily
  });

  it('counts a clean deep squat rep with 2s eccentric and zero faults', () => {
    let state = createInitialTrackerState();

    const standing = makeLandmarks({
      7: { x: 0.5, y: 0.12 },
      11: { x: 0.5, y: 0.2 },
      23: { x: 0.5, y: 0.5 },
      25: { x: 0.52, y: 0.72 },
      27: { x: 0.5, y: 0.95 },
    });

    const mid = makeLandmarks({
      7: { x: 0.48, y: 0.22 },
      11: { x: 0.48, y: 0.3 },
      23: { x: 0.48, y: 0.55 },
      25: { x: 0.56, y: 0.72 },
      27: { x: 0.5, y: 0.95 },
    });

    const bottom = makeLandmarks({
      7: { x: 0.47, y: 0.34 },
      11: { x: 0.47, y: 0.42 },
      23: { x: 0.4, y: 0.74 },
      25: { x: 0.62, y: 0.72 },
      27: { x: 0.5, y: 0.95 },
    });

    state = evaluateFrame('squat', standing, state, 0, standing).state;
    state = evaluateFrame('squat', mid, state, 500, mid).state;
    state = evaluateFrame('squat', bottom, state, 2300, bottom).state;
    state = evaluateFrame('squat', mid, state, 3000, mid).state;
    const res = evaluateFrame('squat', standing, state, 3700, standing);

    expect(res.repCount).toBe(1);
    expect(res.cleanReps).toBe(1);
    expect(res.formScore).toBe(100);
    expect(res.using3D).toBe(true);
    expect(res.faults).toHaveLength(0);
  });

  it('flags fast eccentric (<1.4s) on squat', () => {
    let state = createInitialTrackerState();
    const standing = makeLandmarks({
      11: { x: 0.5, y: 0.2 },
      23: { x: 0.5, y: 0.5 },
      25: { x: 0.52, y: 0.72 },
      27: { x: 0.5, y: 0.95 },
    });
    const mid = makeLandmarks({
      11: { x: 0.48, y: 0.3 },
      23: { x: 0.48, y: 0.55 },
      25: { x: 0.56, y: 0.72 },
      27: { x: 0.5, y: 0.95 },
    });
    const bottom = makeLandmarks({
      11: { x: 0.47, y: 0.42 },
      23: { x: 0.4, y: 0.74 },
      25: { x: 0.62, y: 0.72 },
      27: { x: 0.5, y: 0.95 },
    });

    state = evaluateFrame('squat', standing, state, 0).state;
    state = evaluateFrame('squat', mid, state, 100).state;
    state = evaluateFrame('squat', bottom, state, 600).state;
    state = evaluateFrame('squat', mid, state, 1000).state;
    const res = evaluateFrame('squat', standing, state, 1500);

    expect(res.repCount).toBe(1);
    expect(res.cleanReps).toBe(0);
    expect(res.faults).toContain('Slow down eccentric (2s+)');
  });

  it('flags shoulder shrug on lateral raise using ear-to-shoulder compression', () => {
    let state = createInitialTrackerState();
    const start = makeLandmarks({
      7: { x: 0.42, y: 0.22 },
      11: { x: 0.4, y: 0.35 },
      13: { x: 0.38, y: 0.5 },
      23: { x: 0.42, y: 0.65 },
    });
    const shruggedTop = makeLandmarks({
      7: { x: 0.42, y: 0.22 },
      11: { x: 0.4, y: 0.26 }, // ear-shoulder distance compressed from 0.13 to 0.04
      13: { x: 0.18, y: 0.28 },
      23: { x: 0.42, y: 0.65 },
    });

    state = evaluateFrame('lateral_raise', start, state, 0).state;
    const res = evaluateFrame('lateral_raise', shruggedTop, state, 1000);
    expect(res.faults).toContain("Don't shrug traps");
  });

  it('reports occluded cameraQuality when both sides have low visibility', () => {
    const state = createInitialTrackerState();
    const occluded = makeLandmarks({
      11: { x: 0.5, y: 0.3, visibility: 0.15 },
      12: { x: 0.5, y: 0.3, visibility: 0.15 },
      23: { x: 0.5, y: 0.6, visibility: 0.2 },
      24: { x: 0.5, y: 0.6, visibility: 0.2 },
    });
    const res = evaluateFrame('squat', occluded, state, 100);
    expect(res.cameraQuality).toBe('occluded');
    expect(res.cameraGuidance).toBeTruthy();
  });
});
