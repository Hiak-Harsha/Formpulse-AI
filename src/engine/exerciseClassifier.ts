import type { BiomechProfile } from '../data/program';
import { calculateAngle, type Landmark } from './biomechanics';

export interface MotionWindow {
  kneeAngles: number[];
  hipAngles: number[];
  elbowAngles: number[];
  shoulderAbductionAngles: number[];
  elbowAboveShoulderCount: number;
  horizontalTorsoCount: number;
  frameCount: number;
}

export interface ExerciseClassification {
  detectedProfile: BiomechProfile;
  label: string;
  confidence: number; // 0-100
}

export function createMotionWindow(): MotionWindow {
  return {
    kneeAngles: [],
    hipAngles: [],
    elbowAngles: [],
    shoulderAbductionAngles: [],
    elbowAboveShoulderCount: 0,
    horizontalTorsoCount: 0,
    frameCount: 0,
  };
}

export function pushMotionSample(
  win: MotionWindow,
  landmarks: Landmark[],
  aspectRatio = 1,
): MotionWindow {
  if (!landmarks || landmarks.length < 29) return win;

  const leftVis = [11, 13, 15, 23, 25, 27].reduce(
    (s, i) => s + (landmarks[i]?.visibility ?? 1),
    0,
  );
  const rightVis = [12, 14, 16, 24, 26, 28].reduce(
    (s, i) => s + (landmarks[i]?.visibility ?? 1),
    0,
  );
  const left = leftVis >= rightVis;

  const sh = landmarks[left ? 11 : 12];
  const el = landmarks[left ? 13 : 14];
  const wr = landmarks[left ? 15 : 16];
  const hip = landmarks[left ? 23 : 24];
  const kn = landmarks[left ? 25 : 26];
  const ank = landmarks[left ? 27 : 28];

  if (!sh || !el || !wr || !hip || !kn || !ank) return win;

  const kneeAng = calculateAngle(hip, kn, ank, aspectRatio);
  const hipAng = calculateAngle(sh, hip, kn, aspectRatio);
  const elbowAng = calculateAngle(sh, el, wr, aspectRatio);
  const shAbdAng = calculateAngle(hip, sh, el, aspectRatio);

  const torsoLen = Math.max(0.1, Math.hypot((hip.x - sh.x) * aspectRatio, hip.y - sh.y));
  const isHorizontalTorso = Math.abs(hip.y - sh.y) / torsoLen < 0.35;
  const isElbowAboveShoulder = el.y < sh.y - 0.03;

  win.kneeAngles.push(kneeAng);
  win.hipAngles.push(hipAng);
  win.elbowAngles.push(elbowAng);
  win.shoulderAbductionAngles.push(shAbdAng);
  if (isHorizontalTorso) win.horizontalTorsoCount += 1;
  if (isElbowAboveShoulder) win.elbowAboveShoulderCount += 1;
  win.frameCount += 1;

  // Keep rolling window of last ~90 frames (~3s)
  if (win.frameCount > 90) {
    win.kneeAngles.shift();
    win.hipAngles.shift();
    win.elbowAngles.shift();
    win.shoulderAbductionAngles.shift();
    win.frameCount -= 1;
  }

  return win;
}

function rom(arr: number[]): number {
  if (arr.length < 2) return 0;
  return Math.max(...arr) - Math.min(...arr);
}

const PROFILE_LABELS: Record<BiomechProfile, string> = {
  squat: 'Squat / Split Squat',
  rdl: 'Romanian Deadlift (RDL)',
  press: 'Chest / Bench Press',
  row: 'Row',
  pulldown: 'Lat Pulldown',
  lateral_raise: 'Lateral Raise',
  curl: 'Biceps Curl',
  triceps_overhead: 'Overhead Triceps Extension',
  calf_raise: 'Calf Raise',
  leg_extension: 'Leg Extension',
  leg_curl: 'Leg Curl',
  abs_flexion: 'Ab Crunch / Leg Raise',
};

export function classifyExercisePattern(win: MotionWindow): ExerciseClassification | null {
  if (win.frameCount < 18) return null;

  const kneeR = rom(win.kneeAngles);
  const hipR = rom(win.hipAngles);
  const elbowR = rom(win.elbowAngles);
  const shAbdR = rom(win.shoulderAbductionAngles);

  const horizRatio = win.horizontalTorsoCount / win.frameCount;
  const overheadRatio = win.elbowAboveShoulderCount / win.frameCount;
  const avgHip = win.hipAngles.reduce((a, b) => a + b, 0) / win.hipAngles.length;

  // Require meaningful movement before classifying
  if (Math.max(kneeR, hipR, elbowR, shAbdR) < 22) return null;

  // 1. Squat vs RDL vs Seated Leg Curl/Extension
  if (kneeR >= 35 && hipR >= 25 && avgHip < 155 && horizRatio < 0.5) {
    return { detectedProfile: 'squat', label: PROFILE_LABELS.squat, confidence: 90 };
  }
  if (kneeR >= 35 && hipR < 18) {
    // Seated leg extension or leg curl (torso & hip fixed, only knee moves)
    const minK = Math.min(...win.kneeAngles);
    const maxK = Math.max(...win.kneeAngles);
    const prof: BiomechProfile = maxK > 155 && minK > 80 ? 'leg_extension' : 'leg_curl';
    return { detectedProfile: prof, label: PROFILE_LABELS[prof], confidence: 82 };
  }
  if (hipR >= 28 && kneeR < 22 && horizRatio < 0.6) {
    return { detectedProfile: 'rdl', label: PROFILE_LABELS.rdl, confidence: 88 };
  }

  // 2. Upper body patterns
  if (horizRatio >= 0.55 && elbowR >= 30) {
    return { detectedProfile: 'press', label: PROFILE_LABELS.press, confidence: 86 };
  }
  if (shAbdR >= 32 && elbowR < 26) {
    return { detectedProfile: 'lateral_raise', label: PROFILE_LABELS.lateral_raise, confidence: 88 };
  }
  if (elbowR >= 38 && overheadRatio >= 0.5) {
    const prof: BiomechProfile = shAbdR >= 30 ? 'pulldown' : 'triceps_overhead';
    return { detectedProfile: prof, label: PROFILE_LABELS[prof], confidence: 84 };
  }
  if (elbowR >= 40 && shAbdR < 24 && overheadRatio < 0.3) {
    return { detectedProfile: 'curl', label: PROFILE_LABELS.curl, confidence: 90 };
  }
  if (elbowR >= 30 && shAbdR >= 24) {
    return { detectedProfile: 'row', label: PROFILE_LABELS.row, confidence: 78 };
  }

  return null;
}
