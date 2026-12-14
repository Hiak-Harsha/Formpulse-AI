import type { BiomechProfile } from '../data/program';
import { calculateAngle, type Landmark } from './biomechanics';

export interface MotionWindow {
  kneeAngles: number[];
  hipAngles: number[];
  elbowAngles: number[];
  shoulderAbductionAngles: number[];
  wristAboveHeadCount: number; // wrist.y < nose.y (true overhead like pulldown/OH tricep)
  wristAboveShoulderCount: number; // wrist.y < shoulder.y (presses & pulldowns, NOT rows)
  elbowAboveShoulderCount: number; // elbow.y < shoulder.y - 0.05*torso
  elbowBelowShoulderCount: number; // elbow.y > shoulder.y + 0.05*torso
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
    wristAboveHeadCount: 0,
    wristAboveShoulderCount: 0,
    elbowAboveShoulderCount: 0,
    elbowBelowShoulderCount: 0,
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

  const nose = landmarks[0];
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
  const isHorizontalTorso = Math.abs(hip.y - sh.y) / torsoLen < 0.42;
  const isWristAboveHead = nose ? wr.y < nose.y - 0.04 * torsoLen : wr.y < sh.y - 0.35 * torsoLen;
  const isWristAboveShoulder = wr.y < sh.y;
  const isElbowAboveShoulder = el.y < sh.y - 0.05 * torsoLen;
  const isElbowBelowShoulder = el.y > sh.y + 0.05 * torsoLen;
  const isWristBelowHip = wr.y > hip.y - 0.04;

  win.kneeAngles.push(kneeAng);
  win.hipAngles.push(hipAng);
  win.elbowAngles.push(elbowAng);
  win.shoulderAbductionAngles.push(shAbdAng);
  if (isHorizontalTorso) win.horizontalTorsoCount += 1;
  if (isWristAboveHead) win.wristAboveHeadCount += 1;
  if (isWristAboveShoulder) win.wristAboveShoulderCount += 1;
  if (isElbowAboveShoulder) win.elbowAboveShoulderCount += 1;
  if (isElbowBelowShoulder) win.elbowBelowShoulderCount += 1;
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
  press: 'Chest / Incline Press',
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
 * Normalized Pose-Embedding Prototype Classifier (inspired by MediaPipe FullBodyPoseEmbedder + k-NN).
 * Separates Press vs Lat Pulldown vs Curl vs Lateral Raise vs Squat vs RDL using
 * torso-normalized elbow/wrist height relative to nose/shoulder + joint ROMs.
 */
export function classifyExercisePattern(win: MotionWindow): ExerciseClassification | null {
  if (win.frameCount < 15) return null;

  const kneeR = rom(win.kneeAngles);
  const hipR = rom(win.hipAngles);
  const elbowR = rom(win.elbowAngles);
  const shAbdR = rom(win.shoulderAbductionAngles);

  if (Math.max(kneeR, hipR, elbowR, shAbdR) < 18) return null;

  const n = win.frameCount;
  const horizFrac = win.horizontalTorsoCount / n;
  const wristAboveHeadFrac = win.wristAboveHeadCount / n;
  const wristAboveShFrac = win.wristAboveShoulderCount / n;
  const elbowAboveShFrac = win.elbowAboveShoulderCount / n;
  const elbowBelowShFrac = win.elbowBelowShoulderCount / n;
  const belowHipFrac = win.wristBelowHipCount / n;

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

  // Lower Body
  scores.squat =
    (kneeR >= 35 ? 45 : kneeR) +
    (hipR >= 25 ? 30 : hipR * 0.8) +
    (horizFrac < 0.5 ? 20 : 0) -
    (elbowR > 45 && kneeR < 25 ? 30 : 0);

  scores.rdl =
    (hipR >= 25 ? 45 : hipR) +
    (kneeR < 26 ? 30 : Math.max(0, 30 - (kneeR - 26))) +
    (belowHipFrac > 0.45 ? 20 : 0) +
    (avgKnee > 140 ? 10 : 0);

  if (hipR < 22 && kneeR >= 30 && avgHip < 130) {
    if (maxKnee > 150 && minKnee >= 75) scores.leg_extension = 88;
    else scores.leg_curl = 88;
  }

  // Chest / Incline Press:
  // Either horizontal torso OR reclined front view where elbows stay mostly BELOW shoulders (elbowBelowShFrac > 0.5)
  // and wrists rise above shoulder level (wristAboveShFrac >= 0.4) without going high overhead like pulldown.
  scores.press =
    (elbowR >= 25 || shAbdR >= 20 ? 35 : 0) +
    (horizFrac > 0.45
      ? 42
      : elbowBelowShFrac >= 0.5 && wristAboveShFrac >= 0.4 && wristAboveHeadFrac < 0.35
        ? 48
        : 0) +
    (kneeR < 20 ? 15 : 0);

  // Lat Pulldown:
  // Wrists go ABOVE head/nose (wristAboveHeadFrac >= 0.35) AND elbows rise above shoulders at top
  scores.pulldown =
    (elbowR >= 30 ? 30 : elbowR * 0.7) +
    (shAbdR >= 25 ? 25 : shAbdR * 0.8) +
    (wristAboveHeadFrac >= 0.35 ? 35 : 0) +
    (elbowAboveShFrac >= 0.2 ? 15 : 0);

  // Overhead Triceps Extension:
  // Elbows stay HIGH above shoulders (elbowAboveShFrac >= 0.5) while shoulder abduction stays narrow
  scores.triceps_overhead =
    (elbowR >= 35 ? 40 : elbowR * 0.8) +
    (elbowAboveShFrac >= 0.45 ? 45 : 0) +
    (shAbdR < 35 ? 15 : 0);

  // Lateral Raise:
  // Shoulder abducts strongly while elbows stay mostly straight (avgElbow > 125)
  scores.lateral_raise =
    (shAbdR >= 30 ? 48 : shAbdR) +
    (avgElbow > 125 && elbowR < 28 ? 42 : 0) +
    (kneeR < 18 ? 10 : 0);

  // Biceps Curl:
  // Elbow flexes strongly, elbows stay BELOW shoulders, shoulder abduction stays small (< 24 deg)
  scores.curl =
    (elbowR >= 38 ? 45 : elbowR * 0.9) +
    (shAbdR < 24 ? 35 : Math.max(0, 35 - (shAbdR - 24) * 1.5)) +
    (elbowBelowShFrac >= 0.6 ? 15 : 0) +
    (wristAboveHeadFrac < 0.1 ? 10 : 0);

  // Row:
  // Elbow & shoulder move, elbows below shoulders, wrists stay below shoulder level (chest/ribs)
  scores.row =
    (elbowR >= 28 ? 35 : elbowR * 0.8) +
    (shAbdR >= 20 ? 25 : shAbdR * 0.8) +
    (wristAboveShFrac < 0.3 && wristAboveHeadFrac < 0.1 && elbowBelowShFrac >= 0.5 ? 28 : 0) +
    (kneeR < 20 ? 10 : 0);

  scores.abs_flexion =
    (hipR >= 22 ? 35 : hipR) +
    (kneeR < 20 && elbowR < 25 ? 35 : 0);

  const ranked = (Object.entries(scores) as [BiomechProfile, number][]).sort(
    (a, b) => b[1] - a[1],
  );
  const [bestProf, bestScore] = ranked[0];
  const [secondProf, secondScore] = ranked[1];

  if (bestScore < 52) return null;

  const confidence = Math.min(98, Math.max(55, Math.round(bestScore)));
  return {
    detectedProfile: bestProf,
    label: PROFILE_LABELS[bestProf],
    confidence,
    runnerUp:
      secondScore >= 45
        ? {
            profile: secondProf,
            label: PROFILE_LABELS[secondProf],
            confidence: Math.min(95, Math.round(secondScore)),
          }
        : undefined,
  };
}
