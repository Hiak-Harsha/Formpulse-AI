import { describe, expect, it } from 'vitest';
import {
  calculateAngle,
  createInitialTrackerState,
  evaluateFrame,
  type Landmark,
  type TrackerState,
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

function calibrate(
  profile: Parameters<typeof evaluateFrame>[0],
  startLandmarks: Landmark[],
  state: TrackerState,
): TrackerState {
  let s = state;
  for (let i = 0; i < 6; i++) {
    s = evaluateFrame(profile, startLandmarks, s, i * 33, 1).state;
  }
  return s;
}

describe('biomechanics & One Euro smoothing engine', () => {
  it('computes aspect-ratio-corrected joint angles accurately', () => {
    // In 16:9 normalized coords, horizontal dx=0.1 and vertical dy=0.1778 is a true 90 deg angle
    const a = { x: 0.5, y: 0.5 - 0.1778 };
    const b = { x: 0.5, y: 0.5 };
    const c = { x: 0.6, y: 0.5 };
    expect(Math.round(calculateAngle(a, b, c, 16 / 9))).toBe(90);
  });

  it('reduces high-frequency jitter with One Euro Filter', () => {
    const smoother = new LandmarkSmoother();
    const f1 = smoother.smooth([{ x: 0.5, y: 0.5, z: 0 }], 0);
    const f2 = smoother.smooth([{ x: 0.54, y: 0.5, z: 0 }], 16);
    expect(f1[0].x).toBe(0.5);
    expect(f2[0].x).toBeLessThan(0.52);
  });

  it('requires calibration before counting squat reps and scores a clean rep 100%', () => {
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

    state = calibrate('squat', standing, state);
    expect(state.phase).toBe('top');

    state = evaluateFrame('squat', mid, state, 500, 1).state;
    state = evaluateFrame('squat', bottom, state, 2300, 1).state;
    state = evaluateFrame('squat', mid, state, 3000, 1).state;
    const res = evaluateFrame('squat', standing, state, 3700, 1);

    expect(res.repCount).toBe(1);
    expect(res.cleanReps).toBe(1);
    expect(res.formScore).toBe(100);
    expect(res.calibrated).toBe(true);
    expect(res.faults).toHaveLength(0);
  });

  it('rejects phantom twitches (< 0.9s) and flags fast eccentrics on full reps', () => {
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

    state = calibrate('squat', standing, state);
    state = evaluateFrame('squat', mid, state, 500, 1).state;
    state = evaluateFrame('squat', bottom, state, 1000, 1).state; // 500ms eccentric -> fast
    state = evaluateFrame('squat', mid, state, 1400, 1).state;
    const res = evaluateFrame('squat', standing, state, 1800, 1); // 1300ms total rep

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
      11: { x: 0.4, y: 0.26 },
      13: { x: 0.18, y: 0.28 },
      23: { x: 0.42, y: 0.65 },
    });

    state = calibrate('lateral_raise', start, state);
    // 1-frame glitch should NOT trigger fault
    let res = evaluateFrame('lateral_raise', shruggedTop, state, 1000, 1);
    expect(res.faults).not.toContain("Don't shrug traps");
    // 3 consecutive frames SHOULD trigger fault
    res = evaluateFrame('lateral_raise', shruggedTop, res.state, 1033, 1);
    res = evaluateFrame('lateral_raise', shruggedTop, res.state, 1066, 1);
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
    const res = evaluateFrame('squat', occluded, state, 100, 1);
    expect(res.cameraQuality).toBe('occluded');
    expect(res.cameraGuidance).toBeTruthy();
  });
});
