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
});
