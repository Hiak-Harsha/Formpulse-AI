import type { BiomechProfile } from '../data/program';
import { calculateAngle, type Landmark } from './biomechanics';

export interface MotionWindow {
  kneeAngles: number[];
  hipAngles: number[];
  elbowAngles: number[];
  shoulderAbductionAngles: number[];
  wristAboveShoulderCount: number;
  wristBelowHipCount: number;
  horizontalTorsoCount: number;
  frameCount: number;
}

export interface ExerciseClassification {
  detectedProfile: BiomechProfile;
  label: string;
  confidence: number; // 0-100
  runnerUp?: { profile: BiomechProfile; label: string; confidence: number };
}

export function createMotionWindow(): MotionWindow {
  return {
    kneeAngles: [],
    hipAngles: [],
    elbowAngles: [],
    shoulderAbductionAngles: [],
    wristAboveShoulderCount: 0,
    wristBelowHipCount: 0,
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
  const isHorizontalTorso = Math.abs(hip.y - sh.y) / torsoLen < 0.45;
  const isWristAboveShoulder = wr.y < sh.y - 0.02;
  const isWristBelowHip = wr.y > hip.y - 0.04;

  win.kneeAngles.push(kneeAng);
  win.hipAngles.push(hipAng);
  win.elbowAngles.push(elbowAng);
  win.shoulderAbductionAngles.push(shAbdAng);
  if (isHorizontalTorso) win.horizontalTorsoCount += 1;
  if (isWristAboveShoulder) win.wristAboveShoulderCount += 1;
  if (isWristBelowHip) win.wristBelowHipCount += 1;
  win.frameCount += 1;

  if (win.frameCount > 150) {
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

function avg(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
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

/**
 * Scored multi-feature classifier across all exercise profiles.
 * Avoids brittle single-threshold cutoffs by scoring each movement pattern holistically.
 */
export function classifyExercisePattern(win: MotionWindow): ExerciseClassification | null {
  if (win.frameCount < 15) return null;

  const kneeR = rom(win.kneeAngles);
  const hipR = rom(win.hipAngles);
  const elbowR = rom(win.elbowAngles);
  const shAbdR = rom(win.shoulderAbductionAngles);

  if (Math.max(kneeR, hipR, elbowR, shAbdR) < 20) return null;

  const horizRatio = win.horizontalTorsoCount / win.frameCount;
  const overheadRatio = win.wristAboveShoulderCount / win.frameCount;
  const belowHipRatio = win.wristBelowHipCount / win.frameCount;
  const avgKnee = avg(win.kneeAngles);
  const avgHip = avg(win.hipAngles);
  const avgElbow = avg(win.elbowAngles);
  const minKnee = Math.min(...win.kneeAngles);
  const maxKnee = Math.max(...win.kneeAngles);

  const scores: Record<BiomechProfile, number> = {
    squat: 0,
    rdl: 0,
    press: 0,
    row: 0,
    pulldown: 0,
    lateral_raise: 0,
    curl: 0,
    triceps_overhead: 0,
    calf_raise: 0,
    leg_extension: 0,
    leg_curl: 0,
    abs_flexion: 0,
  };

  // Squat: both knee & hip flex significantly, torso upright-ish
  scores.squat =
    (kneeR >= 35 ? 40 : kneeR) +
    (hipR >= 25 ? 30 : hipR * 0.8) +
    (horizRatio < 0.5 ? 20 : 0) -
    (elbowR > 45 && kneeR < 25 ? 30 : 0);

  // RDL: hip hinges strongly while knees stay relatively fixed (>135 deg)
  scores.rdl =
    (hipR >= 25 ? 45 : hipR) +
    (kneeR < 26 ? 30 : Math.max(0, 30 - (kneeR - 26))) +
    (belowHipRatio > 0.5 ? 20 : 0) +
    (avgKnee > 140 ? 10 : 0);

  // Leg Extension / Seated Leg Curl: hip fixed (~85-115 deg), knee moves strongly
  if (hipR < 22 && kneeR >= 30 && avgHip < 130) {
    if (maxKnee > 150 && minKnee >= 75) {
      scores.leg_extension = 85;
    } else {
      scores.leg_curl = 85;
    }
  }

  // Bench / Chest Press: horizontal torso + strong elbow flexion/extension
  scores.press =
    (horizRatio > 0.45 ? 45 : horizRatio * 60) +
    (elbowR >= 30 ? 40 : elbowR) +
    (kneeR < 20 ? 10 : 0);

  // Lateral Raise: shoulder abducts strongly while elbows stay mostly straight (>130 deg)
  scores.lateral_raise =
    (shAbdR >= 30 ? 45 : shAbdR) +
    (avgElbow > 130 && elbowR < 28 ? 40 : 0) +
    (kneeR < 18 ? 10 : 0);

  // Biceps Curl: elbow flexes strongly, shoulder abduction stays low, hands stay below shoulders
  scores.curl =
    (elbowR >= 40 ? 45 : elbowR * 0.9) +
    (shAbdR < 26 ? 30 : Math.max(0, 30 - (shAbdR - 26))) +
    (overheadRatio < 0.25 ? 20 : 0) +
    (horizRatio < 0.35 ? 10 : 0);

  // Overhead Triceps Extension: elbow flexes strongly with hands/elbows overhead
  scores.triceps_overhead =
    (elbowR >= 35 ? 40 : elbowR * 0.8) +
    (overheadRatio >= 0.45 ? 40 : overheadRatio * 60) +
    (shAbdR < 35 ? 15 : 0);

  // Lat Pulldown: overhead reach + both elbow & shoulder abduction move
  scores.pulldown =
    (elbowR >= 35 ? 35 : elbowR * 0.7) +
    (shAbdR >= 25 ? 30 : shAbdR * 0.8) +
    (overheadRatio >= 0.3 ? 30 : overheadRatio * 50);

  // Row: horizontal pull with elbow + shoulder movement, hands not overhead
  scores.row =
    (elbowR >= 28 ? 35 : elbowR * 0.8) +
    (shAbdR >= 20 ? 30 : shAbdR * 0.8) +
    (overheadRatio < 0.2 ? 20 : 0) +
    (kneeR < 20 ? 10 : 0);

  // Abs Flexion: torso/hip flexes while knees & elbows stay relatively steady
  scores.abs_flexion =
    (hipR >= 22 ? 35 : hipR) +
    (kneeR < 20 && elbowR < 25 ? 35 : 0);

  const ranked = (Object.entries(scores) as [BiomechProfile, number][]).sort(
    (a, b) => b[1] - a[1],
  );
  const [bestProf, bestScore] = ranked[0];
  const [secondProf, secondScore] = ranked[1];

  if (bestScore < 55) return null;

  const confidence = Math.min(98, Math.max(55, Math.round(bestScore)));
  return {
    detectedProfile: bestProf,
    label: PROFILE_LABELS[bestProf],
    confidence,
    runnerUp:
      secondScore >= 40
        ? {
            profile: secondProf,
            label: PROFILE_LABELS[secondProf],
            confidence: Math.min(95, Math.round(secondScore)),
          }
        : undefined,
  };
}

const LOWER_PROFILES = new Set<BiomechProfile>(['squat', 'rdl', 'leg_extension', 'leg_curl', 'calf_raise']);

/**
 * Only warns if there is a clear Upper-Body vs Lower-Body mismatch (e.g. Squatting while Press is selected),
 * preventing false cross-pattern confusion between front-view Incline Press and Lat Pulldown.
 */
export function isMajorCategoryMismatch(
  selected: BiomechProfile,
  detected: BiomechProfile,
): boolean {
  return LOWER_PROFILES.has(selected) !== LOWER_PROFILES.has(detected);
}
