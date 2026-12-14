import { describe, expect, it } from 'vitest';
import type { Landmark } from './biomechanics';
import {
  classifyExercisePattern,
  createMotionWindow,
  pushMotionSample,
} from './exerciseClassifier';

function makeFrame(overrides: Record<number, Landmark>): Landmark[] {
  const arr: Landmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    visibility: 1,
  }));
  for (const [k, v] of Object.entries(overrides)) {
    arr[Number(k)] = { visibility: 1, ...v };
  }
  return arr;
}

describe('exercise pattern classifier', () => {
  it('identifies Squat from knee + hip ROM', () => {
    const win = createMotionWindow();
    for (let i = 0; i < 20; i++) {
      const p = i / 19;
      pushMotionSample(
        win,
        makeFrame({
          11: { x: 0.5, y: 0.2 + p * 0.2 },
          13: { x: 0.48, y: 0.3 + p * 0.2 },
          15: { x: 0.5, y: 0.22 + p * 0.2 },
          23: { x: 0.5 - p * 0.1, y: 0.5 + p * 0.24 },
          25: { x: 0.52 + p * 0.1, y: 0.72 },
          27: { x: 0.5, y: 0.95 },
        }),
        1,
      );
    }
    const res = classifyExercisePattern(win);
    expect(res?.detectedProfile).toBe('squat');
  });

  it('identifies Biceps Curl when only elbow flexes with arm down', () => {
    const win = createMotionWindow();
    for (let i = 0; i < 20; i++) {
      const p = i / 19;
      const ang = 1.45 - p * 2.1;
      pushMotionSample(
        win,
        makeFrame({
          11: { x: 0.5, y: 0.25 },
          13: { x: 0.5, y: 0.42 },
          15: { x: 0.5 + Math.cos(ang) * 0.16, y: 0.42 + Math.sin(ang) * 0.16 },
          23: { x: 0.5, y: 0.6 },
          25: { x: 0.5, y: 0.78 },
          27: { x: 0.5, y: 0.95 },
        }),
        1,
      );
    }
    const res = classifyExercisePattern(win);
    expect(res?.detectedProfile).toBe('curl');
  });

  it('identifies Lateral Raise when shoulder abducts with straight elbow', () => {
    const win = createMotionWindow();
    for (let i = 0; i < 20; i++) {
      const p = i / 19;
      const ang = 0.2 + p * 1.3;
      pushMotionSample(
        win,
        makeFrame({
          11: { x: 0.5, y: 0.25 },
          13: { x: 0.5 + Math.sin(ang) * 0.15, y: 0.25 + Math.cos(ang) * 0.15 },
          15: { x: 0.5 + Math.sin(ang) * 0.3, y: 0.25 + Math.cos(ang) * 0.3 },
          23: { x: 0.5, y: 0.6 },
          25: { x: 0.5, y: 0.78 },
          27: { x: 0.5, y: 0.95 },
        }),
        1,
      );
    }
    const res = classifyExercisePattern(win);
    expect(res?.detectedProfile).toBe('lateral_raise');
  });

  it('distinguishes Front-View Incline Dumbbell Press from Lat Pulldown', () => {
    // Front-View Incline DB Press: elbows stay below shoulders, wrists rise from shoulder level to forehead (not high overhead)
    const pressWin = createMotionWindow();
    for (let i = 0; i < 20; i++) {
      const p = i / 19; // 0 = bottom stretch, 1 = top press
      pushMotionSample(
        pressWin,
        makeFrame({
          0: { x: 0.5, y: 0.25 }, // nose
          11: { x: 0.42, y: 0.4 }, // shoulder
          13: { x: 0.32, y: 0.52 - p * 0.1 }, // elbow stays below shoulder (0.52 -> 0.42 >= 0.40)
          15: { x: 0.35, y: 0.42 - p * 0.16 }, // wrist moves from shoulder (0.42) to forehead (0.26), not high above nose
          23: { x: 0.45, y: 0.78 },
          25: { x: 0.45, y: 0.9 },
          27: { x: 0.45, y: 0.98 },
        }),
        16 / 9,
      );
    }
    const pressRes = classifyExercisePattern(pressWin);
    expect(pressRes?.detectedProfile).toBe('press');

    // Lat Pulldown: wrists start high above head (y=0.06 < nose y=0.28) and pull down to upper chest
    const pullWin = createMotionWindow();
    for (let i = 0; i < 20; i++) {
      const p = i / 19; // 0 = top stretch, 1 = bottom pull
      pushMotionSample(
        pullWin,
        makeFrame({
          0: { x: 0.5, y: 0.28 },
          11: { x: 0.42, y: 0.4 },
          13: { x: 0.34, y: 0.22 + p * 0.3 }, // elbow starts high above shoulder (0.22 < 0.40)
          15: { x: 0.34, y: 0.06 + p * 0.34 }, // wrist starts high above head (0.06 << 0.28)
          23: { x: 0.45, y: 0.75 },
          25: { x: 0.45, y: 0.88 },
          27: { x: 0.45, y: 0.98 },
        }),
        16 / 9,
      );
    }
    const pullRes = classifyExercisePattern(pullWin);
    expect(pullRes?.detectedProfile).toBe('pulldown');
  });
});
