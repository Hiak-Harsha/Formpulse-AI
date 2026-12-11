import { describe, expect, it } from 'vitest';
import {
  calculateAngle,
  createInitialTrackerState,
  evaluateFrame,
  type Landmark,
} from './biomechanics';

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

describe('biomechanics engine', () => {
  it('computes 90 degree joint angles accurately', () => {
    const a = { x: 0, y: 1 };
    const b = { x: 0, y: 0 };
    const c = { x: 1, y: 0 };
    expect(Math.round(calculateAngle(a, b, c))).toBe(90);
  });

  it('counts a clean deep squat rep with 2s eccentric and zero faults', () => {
    let state = createInitialTrackerState();

    // Standing top (knee angle ~175 deg)
    const standing = makeLandmarks({
      11: { x: 0.5, y: 0.2 },
      23: { x: 0.5, y: 0.5 },
      25: { x: 0.52, y: 0.72 },
      27: { x: 0.5, y: 0.95 },
    });

    // Descending mid-squat (~140 deg)
    const mid = makeLandmarks({
      11: { x: 0.48, y: 0.3 },
      23: { x: 0.48, y: 0.55 },
      25: { x: 0.56, y: 0.72 },
      27: { x: 0.5, y: 0.95 },
    });

    // Bottom below parallel (hip y >= knee y, knee angle < 95 deg)
    const bottom = makeLandmarks({
      11: { x: 0.47, y: 0.42 },
      23: { x: 0.4, y: 0.74 },
      25: { x: 0.62, y: 0.72 },
      27: { x: 0.5, y: 0.95 },
    });

    let res = evaluateFrame('squat', standing, state, 0);
    state = res.state;
    expect(res.repCount).toBe(0);

    res = evaluateFrame('squat', mid, state, 500);
    state = res.state;
    expect(res.phase).toBe('eccentric');

    res = evaluateFrame('squat', bottom, state, 2300); // 1.8s eccentric
    state = res.state;
    expect(res.phase).toBe('bottom_pause');

    res = evaluateFrame('squat', mid, state, 3000);
    state = res.state;
    expect(res.phase).toBe('concentric');

    res = evaluateFrame('squat', standing, state, 3700);
    expect(res.repCount).toBe(1);
    expect(res.cleanReps).toBe(1);
    expect(res.formScore).toBe(100);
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
    state = evaluateFrame('squat', bottom, state, 600).state; // 500ms eccentric -> too fast!
    state = evaluateFrame('squat', mid, state, 1000).state;
    const res = evaluateFrame('squat', standing, state, 1500);

    expect(res.repCount).toBe(1);
    expect(res.cleanReps).toBe(0);
    expect(res.faults).toContain('Slow down eccentric (2s+)');
  });

  it('flags shoulder shrug on lateral raise', () => {
    let state = createInitialTrackerState();
    const start = makeLandmarks({
      11: { x: 0.4, y: 0.35 },
      13: { x: 0.38, y: 0.5 },
      23: { x: 0.42, y: 0.65 },
    });
    const shruggedTop = makeLandmarks({
      11: { x: 0.4, y: 0.26 }, // shoulder elevated by 0.09 (> 0.05 threshold)
      13: { x: 0.18, y: 0.28 },
      23: { x: 0.42, y: 0.65 },
    });

    state = evaluateFrame('lateral_raise', start, state, 0).state;
    const res = evaluateFrame('lateral_raise', shruggedTop, state, 1000);
    expect(res.faults).toContain("Don't shrug traps");
  });
});
