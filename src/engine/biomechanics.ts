import type { BiomechProfile } from '../data/program';

export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export type RepPhase = 'calibrating' | 'top' | 'eccentric' | 'bottom_pause' | 'concentric';

export interface RepSummary {
  repNumber: number;
  clean: boolean;
  eccentricMs: number;
  pauseMs: number;
  minAngle: number;
  maxAngle: number;
  faults: string[];
  videoTimeSec?: number;
}

export type CameraQuality = 'optimal' | 'suboptimal' | 'occluded';

export interface TrackerState {
  phase: RepPhase;
  calibrationFrames: number;
  repStartMs: number | null;
  eccentricStartMs: number | null;
  bottomStartMs: number | null;
  currentMinAngle: number;
  currentMaxAngle: number;
  lastEccentricMs: number;
  lastPauseMs: number;
  activeFaults: Set<string>;
  faultStreaks: Record<string, number>;
  repHistory: RepSummary[];
  baselineShoulderEarDist: number | null;
  baselineElbowX: number | null;
}

export interface FrameEvaluation {
  primaryAngle: number;
  secondaryAngle: number | null;
  phase: RepPhase;
  calibrated: boolean;
  trackedJoints: [number, number, number]; // [aIdx, bIdx, cIdx] for canvas angle arc
  repCount: number;
  cleanReps: number;
  faultyReps: number;
  formScore: number;
  faults: string[];
  statusColor: 'teal' | 'amber' | 'red';
  eccentricMs: number;
  pauseMs: number;
  cameraQuality: CameraQuality;
  cameraGuidance: string | null;
  state: TrackerState;
}

export function createInitialTrackerState(): TrackerState {
  return {
    phase: 'calibrating',
    calibrationFrames: 0,
    repStartMs: null,
    eccentricStartMs: null,
    bottomStartMs: null,
    currentMinAngle: 180,
    currentMaxAngle: 0,
    lastEccentricMs: 0,
    lastPauseMs: 0,
    activeFaults: new Set<string>(),
    faultStreaks: {},
    repHistory: [],
    baselineShoulderEarDist: null,
    baselineElbowX: null,
  };
}

/**
 * Computes true 2D joint angle in degrees at vertex b, corrected for video aspectRatio (width / height).
 * Using aspect-corrected 2D coordinates avoids noisy monocular z-depth spikes.
 */
export function calculateAngle(
  a: Landmark,
  b: Landmark,
  c: Landmark,
  aspectRatio = 1,
): number {
  const abx = (a.x - b.x) * aspectRatio;
  const aby = a.y - b.y;
  const cbx = (c.x - b.x) * aspectRatio;
  const cby = c.y - b.y;

  const dot = abx * cbx + aby * cby;
  const magAB = Math.hypot(abx, aby);
  const magCB = Math.hypot(cbx, cby);

  if (magAB < 1e-6 || magCB < 1e-6) return 180;
  const cosTheta = Math.max(-1, Math.min(1, dot / (magAB * magCB)));
  return (Math.acos(cosTheta) * 180) / Math.PI;
}

function pickSide(landmarks: Landmark[]): 'left' | 'right' {
  const leftIndices = [11, 13, 15, 23, 25, 27];
  const rightIndices = [12, 14, 16, 24, 26, 28];
  const leftVis = leftIndices.reduce((acc, idx) => acc + (landmarks[idx]?.visibility ?? 1), 0);
  const rightVis = rightIndices.reduce((acc, idx) => acc + (landmarks[idx]?.visibility ?? 1), 0);
  return leftVis >= rightVis ? 'left' : 'right';
}

interface ProfileThresholds {
  startHigh: boolean;
  startThresh: number;
  endThresh: number;
  targetPeak: number;
  minEccentricMs: number;
  minRepDurationMs: number;
  minRomDeg: number;
  prefersSagittal?: boolean;
  startPrompt: string;
}

const PROFILE_THRESHOLDS: Record<BiomechProfile, ProfileThresholds> = {
  squat: {
    startHigh: true,
    startThresh: 155,
    endThresh: 120,
    targetPeak: 102,
    minEccentricMs: 1300,
    minRepDurationMs: 900,
    minRomDeg: 38,
    prefersSagittal: true,
    startPrompt: 'Stand tall with full body in view to calibrate Squat',
  },
  rdl: {
    startHigh: true,
    startThresh: 158,
    endThresh: 128,
    targetPeak: 112,
    minEccentricMs: 1500,
    minRepDurationMs: 1000,
    minRomDeg: 35,
    prefersSagittal: true,
    startPrompt: 'Stand tall holding weight to calibrate RDL',
  },
  press: {
    startHigh: true,
    startThresh: 148,
    endThresh: 105,
    targetPeak: 88,
    minEccentricMs: 1200,
    minRepDurationMs: 800,
    minRomDeg: 35,
    startPrompt: 'Hold arms extended at top to calibrate Press',
  },
  row: {
    startHigh: true,
    startThresh: 142,
    endThresh: 100,
    targetPeak: 82,
    minEccentricMs: 1100,
    minRepDurationMs: 800,
    minRomDeg: 35,
    startPrompt: 'Extend arms forward to calibrate Row',
  },
  pulldown: {
    startHigh: true,
    startThresh: 148,
    endThresh: 105,
    targetPeak: 82,
    minEccentricMs: 1200,
    minRepDurationMs: 850,
    minRomDeg: 38,
    startPrompt: 'Reach arms overhead to calibrate Pulldown',
  },
  lateral_raise: {
    startHigh: false,
    startThresh: 32,
    endThresh: 68,
    targetPeak: 78,
    minEccentricMs: 1100,
    minRepDurationMs: 800,
    minRomDeg: 35,
    startPrompt: 'Keep arms relaxed at sides to calibrate Lateral Raise',
  },
  curl: {
    startHigh: true,
    startThresh: 145,
    endThresh: 78,
    targetPeak: 58,
    minEccentricMs: 1100,
    minRepDurationMs: 800,
    minRomDeg: 50,
    startPrompt: 'Extend arms down at sides to calibrate Curl',
  },
  triceps_overhead: {
    startHigh: true,
    startThresh: 148,
    endThresh: 92,
    targetPeak: 72,
    minEccentricMs: 1200,
    minRepDurationMs: 800,
    minRomDeg: 40,
    startPrompt: 'Lock arms overhead beside ears to calibrate Triceps',
  },
  calf_raise: {
    startHigh: false,
    startThresh: 98,
    endThresh: 118,
    targetPeak: 124,
    minEccentricMs: 1100,
    minRepDurationMs: 800,
    minRomDeg: 16,
    startPrompt: 'Stand straight on step to calibrate Calf Raise',
  },
  leg_extension: {
    startHigh: false,
    startThresh: 108,
    endThresh: 152,
    targetPeak: 162,
    minEccentricMs: 1100,
    minRepDurationMs: 800,
    minRomDeg: 38,
    startPrompt: 'Sit with knees bent (~90°) to calibrate Leg Extension',
  },
  leg_curl: {
    startHigh: true,
    startThresh: 148,
    endThresh: 100,
    targetPeak: 85,
    minEccentricMs: 1100,
    minRepDurationMs: 800,
    minRomDeg: 38,
    startPrompt: 'Extend legs straight to calibrate Leg Curl',
  },
  abs_flexion: {
    startHigh: true,
    startThresh: 148,
    endThresh: 115,
    targetPeak: 100,
    minEccentricMs: 1000,
    minRepDurationMs: 750,
    minRomDeg: 25,
    startPrompt: 'Start in neutral torso posture to calibrate Core',
  },
};

const REQUIRED_CALIBRATION_FRAMES = 6;

export function evaluateFrame(
  profile: BiomechProfile,
  landmarks: Landmark[],
  prevState: TrackerState,
  timestampMs: number,
  aspectRatio = 1,
  videoTimeSec?: number,
): FrameEvaluation {
  const defaultJoints: [number, number, number] = [23, 25, 27];
  if (!landmarks || landmarks.length < 29) {
    return buildResult(
      180,
      null,
      prevState,
      defaultJoints,
      'occluded',
      'Step into full camera view',
    );
  }

  const side = pickSide(landmarks);
  const sIdx = side === 'left' ? 11 : 12;
  const eIdx = side === 'left' ? 13 : 14;
  const wIdx = side === 'left' ? 15 : 16;
  const hIdx = side === 'left' ? 23 : 24;
  const kIdx = side === 'left' ? 25 : 26;
  const aIdx = side === 'left' ? 27 : 28;
  const earIdx = side === 'left' ? 7 : 8;
  const fIdx = side === 'left' ? 31 : 32;

  const shoulder = landmarks[sIdx];
  const elbow = landmarks[eIdx];
  const wrist = landmarks[wIdx];
  const hip = landmarks[hIdx];
  const knee = landmarks[kIdx];
  const ankle = landmarks[aIdx];
  const ear = landmarks[earIdx] ?? landmarks[0];
  const foot = landmarks[fIdx] ?? ankle;

  let trackedJoints: [number, number, number] = [hIdx, kIdx, aIdx];
  if (profile === 'rdl' || profile === 'abs_flexion') trackedJoints = [sIdx, hIdx, kIdx];
  else if (profile === 'lateral_raise') trackedJoints = [hIdx, sIdx, eIdx];
  else if (
    profile === 'press' ||
    profile === 'row' ||
    profile === 'pulldown' ||
    profile === 'curl' ||
    profile === 'triceps_overhead'
  ) {
    trackedJoints = [sIdx, eIdx, wIdx];
  } else if (profile === 'calf_raise') {
    trackedJoints = [kIdx, aIdx, fIdx];
  }

  // Only check visibility of the joints actually used by this exercise!
  const requiredJoints = trackedJoints.map((idx) => landmarks[idx]);
  const lowVis = requiredJoints.some((lm) => !lm || (lm.visibility ?? 1) < 0.45);
  const outOfFrame = requiredJoints.some(
    (lm) => lm && (lm.x < 0.02 || lm.x > 0.98 || lm.y < 0.02 || lm.y > 0.98),
  );
  if (lowVis) {
    return buildResult(
      180,
      null,
      prevState,
      trackedJoints,
      'occluded',
      'Tracked joints are occluded — adjust camera so your full working limb/body is visible.',
    );
  }

  const torsoHeight = Math.max(0.12, Math.hypot((hip.x - shoulder.x) * aspectRatio, hip.y - shoulder.y));
  const lSh = landmarks[11];
  const rSh = landmarks[12];
  const shoulderSpanRatio =
    lSh && rSh ? (Math.abs(lSh.x - rSh.x) * aspectRatio) / torsoHeight : 0.4;

  const cfg = PROFILE_THRESHOLDS[profile];
  let cameraQuality: CameraQuality = outOfFrame ? 'suboptimal' : 'optimal';
  let cameraGuidance: string | null = outOfFrame
    ? 'Step slightly back so all tracked joints stay inside the frame.'
    : null;

  if (cfg.prefersSagittal && shoulderSpanRatio > 0.65) {
    cameraQuality = 'suboptimal';
    cameraGuidance = 'Turn 45°–90° sideways to the camera for accurate Squat/RDL depth & back check.';
  }

  const state: TrackerState = {
    ...prevState,
    activeFaults: new Set(prevState.activeFaults),
    faultStreaks: { ...prevState.faultStreaks },
    repHistory: [...prevState.repHistory],
  };

  let primaryAngle = 180;
  let secondaryAngle: number | null = null;
  const frameFaults: string[] = [];

  switch (profile) {
    case 'squat': {
      primaryAngle = calculateAngle(hip, knee, ankle, aspectRatio);
      secondaryAngle = calculateAngle(shoulder, hip, knee, aspectRatio);
      const torsoTiltDeg =
        (Math.atan2(
          Math.abs(shoulder.x - hip.x) * aspectRatio,
          Math.max(0.05, hip.y - shoulder.y),
        ) *
          180) /
        Math.PI;
      if (state.phase !== 'top' && state.phase !== 'calibrating' && torsoTiltDeg > 50) {
        frameFaults.push('Keep chest up (avoid forward collapse)');
      }
      const lKnee = landmarks[25];
      const rKnee = landmarks[26];
      const lAnk = landmarks[27];
      const rAnk = landmarks[28];
      if (shoulderSpanRatio > 0.45 && lKnee && rKnee && lAnk && rAnk && primaryAngle < 135) {
        const kneeDist = Math.abs(lKnee.x - rKnee.x);
        const ankleDist = Math.abs(lAnk.x - rAnk.x);
        if (ankleDist > 0.05 && kneeDist < ankleDist * 0.78) {
          frameFaults.push('Push knees out (avoid inward cave)');
        }
      }
      break;
    }
    case 'rdl': {
      primaryAngle = calculateAngle(shoulder, hip, knee, aspectRatio);
      secondaryAngle = calculateAngle(hip, knee, ankle, aspectRatio);
      if (state.phase !== 'top' && state.phase !== 'calibrating' && secondaryAngle < 140) {
        frameFaults.push('Keep knees ~15° fixed (do not squat)');
      }
      const wristDrift = (Math.abs(wrist.x - ankle.x) * aspectRatio) / torsoHeight;
      if (state.phase !== 'top' && state.phase !== 'calibrating' && wristDrift > 0.5) {
        frameFaults.push('Keep bar closer to thighs/shins');
      }
      break;
    }
    case 'press': {
      const lWr = landmarks[15];
      const rWr = landmarks[16];
      if (shoulderSpanRatio > 0.52) {
        // Front-facing view (like Incline DB Press): 2D elbow angle foreshortens when forearms point at camera.
        // Instead, map wrist vertical travel relative to torso height to an equivalent [75° bottom .. 170° lockout] scale.
        const wristHeightNorm = (shoulder.y - wrist.y) / torsoHeight; // ~0 at chest/bottom, ~0.85 at top lockout
        primaryAngle = Math.max(70, Math.min(175, 80 + wristHeightNorm * 105));
        // Check left-right symmetry & forearm verticality (wrist stacked over elbow)
        if (lWr && rWr && Math.abs(lWr.y - rWr.y) / torsoHeight > 0.22) {
          frameFaults.push('Press evenly with both arms');
        }
        const forearmOffset = (Math.abs(wrist.x - elbow.x) * aspectRatio) / torsoHeight;
        if (primaryAngle < 115 && forearmOffset > 0.38) {
          frameFaults.push('Keep wrists stacked over elbows');
        }
      } else {
        primaryAngle = calculateAngle(shoulder, elbow, wrist, aspectRatio);
        secondaryAngle = calculateAngle(hip, shoulder, elbow, aspectRatio);
        if (secondaryAngle > 78 && primaryAngle < 120) {
          frameFaults.push('Tuck elbows to ~45°');
        }
      }
      break;
    }
    case 'row':
    case 'pulldown': {
      primaryAngle = calculateAngle(shoulder, elbow, wrist, aspectRatio);
      const earShoulderDist = Math.abs(shoulder.y - ear.y);
      if (
        state.baselineShoulderEarDist !== null &&
        state.baselineShoulderEarDist > 0.05 &&
        earShoulderDist < state.baselineShoulderEarDist * 0.72
      ) {
        frameFaults.push('Depress shoulders (do not shrug)');
      }
      break;
    }
    case 'lateral_raise': {
      primaryAngle = calculateAngle(hip, shoulder, elbow, aspectRatio);
      const earShoulderDist = Math.abs(shoulder.y - ear.y);
      if (
        state.baselineShoulderEarDist !== null &&
        state.baselineShoulderEarDist > 0.05 &&
        earShoulderDist < state.baselineShoulderEarDist * 0.74
      ) {
        frameFaults.push("Don't shrug traps");
      }
      if (primaryAngle > 106) {
        frameFaults.push('Stop at shoulder height (~90°)');
      }
      break;
    }
    case 'curl': {
      primaryAngle = calculateAngle(shoulder, elbow, wrist, aspectRatio);
      if (state.baselineElbowX !== null) {
        const drift = (Math.abs(elbow.x - state.baselineElbowX) * aspectRatio) / torsoHeight;
        if (drift > 0.28) {
          frameFaults.push('Pin elbows at sides (no swing)');
        }
      }
      break;
    }
    case 'triceps_overhead': {
      primaryAngle = calculateAngle(shoulder, elbow, wrist, aspectRatio);
      if (state.baselineElbowX !== null) {
        const drift = (Math.abs(elbow.x - state.baselineElbowX) * aspectRatio) / torsoHeight;
        if (drift > 0.32) {
          frameFaults.push('Keep upper arms fixed beside ears');
        }
      }
      break;
    }
    case 'leg_extension':
    case 'leg_curl': {
      primaryAngle = calculateAngle(hip, knee, ankle, aspectRatio);
      break;
    }
    case 'calf_raise': {
      primaryAngle = calculateAngle(knee, ankle, foot, aspectRatio);
      break;
    }
    case 'abs_flexion': {
      primaryAngle = calculateAngle(shoulder, hip, knee, aspectRatio);
      break;
    }
  }

  // 1. Calibration gate: require steady starting posture before counting reps
  const inStartPosture = cfg.startHigh
    ? primaryAngle >= cfg.startThresh
    : primaryAngle <= cfg.startThresh;

  if (state.phase === 'calibrating') {
    if (inStartPosture) {
      state.calibrationFrames += 1;
      const earShoulderDist = Math.abs(shoulder.y - ear.y);
      state.baselineShoulderEarDist =
        state.baselineShoulderEarDist === null
          ? earShoulderDist
          : state.baselineShoulderEarDist * 0.7 + earShoulderDist * 0.3;
      state.baselineElbowX =
        state.baselineElbowX === null ? elbow.x : state.baselineElbowX * 0.7 + elbow.x * 0.3;

      if (state.calibrationFrames >= REQUIRED_CALIBRATION_FRAMES) {
        state.phase = 'top';
      }
    } else {
      state.calibrationFrames = 0;
    }
    return buildResult(
      primaryAngle,
      secondaryAngle,
      state,
      trackedJoints,
      cameraQuality,
      cameraGuidance ?? (state.phase === 'calibrating' ? cfg.startPrompt : null),
    );
  }

  // Update baselines gently while resting at top
  if (state.phase === 'top') {
    const earShoulderDist = Math.abs(shoulder.y - ear.y);
    state.baselineShoulderEarDist =
      state.baselineShoulderEarDist === null
        ? earShoulderDist
        : state.baselineShoulderEarDist * 0.85 + earShoulderDist * 0.15;
    state.baselineElbowX =
      state.baselineElbowX === null ? elbow.x : state.baselineElbowX * 0.85 + elbow.x * 0.15;
  }

  // 3-frame fault persistence: ignore 1-frame pose glitches, only record real sustained faults
  const frameFaultSet = new Set(frameFaults);
  for (const key of Object.keys(state.faultStreaks)) {
    if (!frameFaultSet.has(key)) {
      state.faultStreaks[key] = 0;
    }
  }
  for (const f of frameFaults) {
    state.faultStreaks[f] = (state.faultStreaks[f] ?? 0) + 1;
    if (state.faultStreaks[f] >= 3) {
      state.activeFaults.add(f);
    }
  }

  state.currentMinAngle = Math.min(state.currentMinAngle, primaryAngle);
  state.currentMaxAngle = Math.max(state.currentMaxAngle, primaryAngle);

  if (cfg.startHigh) {
    if (state.phase === 'top' && primaryAngle < cfg.startThresh) {
      state.phase = 'eccentric';
      state.repStartMs = timestampMs;
      state.eccentricStartMs = timestampMs;
      state.currentMinAngle = primaryAngle;
      state.currentMaxAngle = primaryAngle;
      state.activeFaults.clear();
    } else if (state.phase === 'eccentric' && primaryAngle <= cfg.endThresh) {
      state.phase = 'bottom_pause';
      state.bottomStartMs = timestampMs;
      state.lastEccentricMs = state.eccentricStartMs ? timestampMs - state.eccentricStartMs : 0;
      if (state.lastEccentricMs > 0 && state.lastEccentricMs < cfg.minEccentricMs) {
        state.activeFaults.add('Slow down eccentric (2s+)');
      }
    } else if (
      (state.phase === 'concentric' || state.phase === 'bottom_pause') &&
      primaryAngle >= cfg.startThresh
    ) {
      const totalRepMs = state.repStartMs ? timestampMs - state.repStartMs : 0;
      const romDeg = state.currentMaxAngle - state.currentMinAngle;

      // Reject phantom twitches / noisy half-second glitches
      if (totalRepMs >= cfg.minRepDurationMs && romDeg >= cfg.minRomDeg) {
        if (state.currentMinAngle > cfg.targetPeak + 10) {
          state.activeFaults.add(
            profile === 'squat' ? 'Go deeper (below parallel)' : 'Use full range of motion',
          );
        }
        const faults = Array.from(state.activeFaults);
        state.repHistory.push({
          repNumber: state.repHistory.length + 1,
          clean: faults.length === 0,
          eccentricMs: state.lastEccentricMs,
          pauseMs: state.lastPauseMs,
          minAngle: Math.round(state.currentMinAngle),
          maxAngle: Math.round(state.currentMaxAngle),
          faults,
          videoTimeSec,
        });
      }
      state.phase = 'top';
      state.repStartMs = null;
      state.eccentricStartMs = null;
      state.bottomStartMs = null;
      state.activeFaults.clear();
    } else if (state.phase === 'bottom_pause' && primaryAngle > cfg.endThresh + 8) {
      state.phase = 'concentric';
      state.lastPauseMs = state.bottomStartMs ? timestampMs - state.bottomStartMs : 0;
    }
  } else {
    if (state.phase === 'top' && primaryAngle > cfg.startThresh) {
      state.phase = 'concentric';
      state.repStartMs = timestampMs;
      state.eccentricStartMs = null;
      state.bottomStartMs = timestampMs;
      state.currentMinAngle = primaryAngle;
      state.currentMaxAngle = primaryAngle;
      state.activeFaults.clear();
    } else if (state.phase === 'concentric' && primaryAngle >= cfg.endThresh) {
      state.phase = 'bottom_pause';
      state.bottomStartMs = timestampMs;
    } else if (
      (state.phase === 'eccentric' || state.phase === 'bottom_pause') &&
      primaryAngle <= cfg.startThresh
    ) {
      const eccMs = state.eccentricStartMs ? timestampMs - state.eccentricStartMs : 0;
      state.lastEccentricMs = eccMs;
      const totalRepMs = state.repStartMs ? timestampMs - state.repStartMs : 0;
      const romDeg = state.currentMaxAngle - state.currentMinAngle;

      if (totalRepMs >= cfg.minRepDurationMs && romDeg >= cfg.minRomDeg) {
        if (eccMs > 0 && eccMs < cfg.minEccentricMs) {
          state.activeFaults.add('Control the lowering (2s+)');
        }
        if (state.currentMaxAngle < cfg.targetPeak - 10) {
          state.activeFaults.add('Complete full range of motion');
        }
        const faults = Array.from(state.activeFaults);
        state.repHistory.push({
          repNumber: state.repHistory.length + 1,
          clean: faults.length === 0,
          eccentricMs: state.lastEccentricMs,
          pauseMs: state.lastPauseMs,
          minAngle: Math.round(state.currentMinAngle),
          maxAngle: Math.round(state.currentMaxAngle),
          faults,
          videoTimeSec,
        });
      }
      state.phase = 'top';
      state.repStartMs = null;
      state.eccentricStartMs = null;
      state.bottomStartMs = null;
      state.activeFaults.clear();
    } else if (state.phase === 'bottom_pause' && primaryAngle < cfg.endThresh - 8) {
      state.phase = 'eccentric';
      state.eccentricStartMs = timestampMs;
      state.lastPauseMs = state.bottomStartMs ? timestampMs - state.bottomStartMs : 0;
    }
  }

  return buildResult(primaryAngle, secondaryAngle, state, trackedJoints, cameraQuality, cameraGuidance);
}

function buildResult(
  primaryAngle: number,
  secondaryAngle: number | null,
  state: TrackerState,
  trackedJoints: [number, number, number],
  cameraQuality: CameraQuality,
  cameraGuidance: string | null,
): FrameEvaluation {
  const repCount = state.repHistory.length;
  const cleanReps = state.repHistory.filter((r) => r.clean).length;
  const faultyReps = repCount - cleanReps;
  const activeFaultList = Array.from(state.activeFaults);
  const lastRepFaults = repCount > 0 ? state.repHistory[repCount - 1].faults : [];
  const displayFaults =
    state.phase === 'calibrating'
      ? []
      : activeFaultList.length > 0
        ? activeFaultList
        : lastRepFaults;

  const formScore =
    repCount === 0
      ? activeFaultList.length === 0 || state.phase === 'calibrating'
        ? 100
        : 75
      : Math.round((cleanReps / repCount) * 100);

  let statusColor: 'teal' | 'amber' | 'red' = 'teal';
  if (state.phase !== 'calibrating' && (activeFaultList.length > 0 || formScore < 70)) {
    statusColor = activeFaultList.length >= 2 || formScore < 60 ? 'red' : 'amber';
  }

  return {
    primaryAngle: Math.round(primaryAngle),
    secondaryAngle: secondaryAngle !== null ? Math.round(secondaryAngle) : null,
    phase: state.phase,
    calibrated: state.phase !== 'calibrating',
    trackedJoints,
    repCount,
    cleanReps,
    faultyReps,
    formScore,
    faults: displayFaults,
    statusColor,
    eccentricMs: state.lastEccentricMs,
    pauseMs: state.lastPauseMs,
    cameraQuality,
    cameraGuidance,
    state,
  };
}
