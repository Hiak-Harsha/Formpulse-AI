import type { BiomechProfile } from '../data/program';

export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export type RepPhase = 'top' | 'eccentric' | 'bottom_pause' | 'concentric';

export interface RepSummary {
  repNumber: number;
  clean: boolean;
  eccentricMs: number;
  pauseMs: number;
  minAngle: number;
  maxAngle: number;
  faults: string[];
}

export interface TrackerState {
  phase: RepPhase;
  eccentricStartMs: number | null;
  bottomStartMs: number | null;
  currentMinAngle: number;
  currentMaxAngle: number;
  lastEccentricMs: number;
  lastPauseMs: number;
  activeFaults: Set<string>;
  repHistory: RepSummary[];
  baselineShoulderY: number | null;
  baselineElbowX: number | null;
}

export interface FrameEvaluation {
  primaryAngle: number;
  secondaryAngle: number | null;
  phase: RepPhase;
  repCount: number;
  cleanReps: number;
  faultyReps: number;
  formScore: number;
  faults: string[];
  statusColor: 'teal' | 'amber' | 'red';
  eccentricMs: number;
  pauseMs: number;
  state: TrackerState;
}

export function createInitialTrackerState(): TrackerState {
  return {
    phase: 'top',
    eccentricStartMs: null,
    bottomStartMs: null,
    currentMinAngle: 180,
    currentMaxAngle: 0,
    lastEccentricMs: 0,
    lastPauseMs: 0,
    activeFaults: new Set<string>(),
    repHistory: [],
    baselineShoulderY: null,
    baselineElbowX: null,
  };
}

export function calculateAngle(a: Landmark, b: Landmark, c: Landmark): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;

  const dot = abx * cbx + aby * cby;
  const magAB = Math.hypot(abx, aby);
  const magCB = Math.hypot(cbx, cby);

  if (magAB === 0 || magCB === 0) return 180;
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
  startHigh: boolean; // true if rep starts at high angle (e.g. squat 170° -> 85°), false if starts low (e.g. lateral raise 15° -> 85°)
  startThresh: number;
  endThresh: number;
  targetPeak: number;
  minEccentricMs: number;
}

const PROFILE_THRESHOLDS: Record<BiomechProfile, ProfileThresholds> = {
  squat: { startHigh: true, startThresh: 155, endThresh: 120, targetPeak: 100, minEccentricMs: 1400 },
  rdl: { startHigh: true, startThresh: 160, endThresh: 125, targetPeak: 105, minEccentricMs: 1600 },
  press: { startHigh: true, startThresh: 150, endThresh: 105, targetPeak: 85, minEccentricMs: 1300 },
  row: { startHigh: true, startThresh: 145, endThresh: 100, targetPeak: 80, minEccentricMs: 1200 },
  pulldown: { startHigh: true, startThresh: 150, endThresh: 105, targetPeak: 80, minEccentricMs: 1300 },
  lateral_raise: { startHigh: false, startThresh: 28, endThresh: 68, targetPeak: 78, minEccentricMs: 1200 },
  curl: { startHigh: true, startThresh: 145, endThresh: 75, targetPeak: 55, minEccentricMs: 1200 },
  triceps_overhead: { startHigh: true, startThresh: 150, endThresh: 90, targetPeak: 70, minEccentricMs: 1300 },
  calf_raise: { startHigh: false, startThresh: 95, endThresh: 118, targetPeak: 125, minEccentricMs: 1200 },
  leg_extension: { startHigh: false, startThresh: 105, endThresh: 155, targetPeak: 165, minEccentricMs: 1200 },
  leg_curl: { startHigh: true, startThresh: 150, endThresh: 100, targetPeak: 85, minEccentricMs: 1200 },
  abs_flexion: { startHigh: true, startThresh: 150, endThresh: 115, targetPeak: 100, minEccentricMs: 1100 },
};

export function evaluateFrame(
  profile: BiomechProfile,
  landmarks: Landmark[],
  prevState: TrackerState,
  timestampMs: number,
): FrameEvaluation {
  if (!landmarks || landmarks.length < 29) {
    return buildResult(180, null, prevState);
  }

  const side = pickSide(landmarks);
  const sIdx = side === 'left' ? 11 : 12;
  const eIdx = side === 'left' ? 13 : 14;
  const wIdx = side === 'left' ? 15 : 16;
  const hIdx = side === 'left' ? 23 : 24;
  const kIdx = side === 'left' ? 25 : 26;
  const aIdx = side === 'left' ? 27 : 28;
  const fIdx = side === 'left' ? 31 : 32;

  const shoulder = landmarks[sIdx];
  const elbow = landmarks[eIdx];
  const wrist = landmarks[wIdx];
  const hip = landmarks[hIdx];
  const knee = landmarks[kIdx];
  const ankle = landmarks[aIdx];
  const foot = landmarks[fIdx] ?? ankle;

  // Skip noisy/occluded frames so flickering landmarks never count phantom reps
  const keyLandmarks = [shoulder, elbow, hip, knee];
  if (keyLandmarks.some((lm) => !lm || (lm.visibility ?? 1) < 0.35)) {
    return buildResult(180, null, prevState);
  }

  const torsoHeight = Math.max(0.12, Math.abs(hip.y - shoulder.y));

  const state: TrackerState = {
    ...prevState,
    activeFaults: new Set(prevState.activeFaults),
    repHistory: [...prevState.repHistory],
  };

  if (state.phase === 'top') {
    state.baselineShoulderY =
      state.baselineShoulderY === null ? shoulder.y : state.baselineShoulderY * 0.8 + shoulder.y * 0.2;
    state.baselineElbowX =
      state.baselineElbowX === null ? elbow.x : state.baselineElbowX * 0.8 + elbow.x * 0.2;
  } else {
    if (state.baselineShoulderY === null) state.baselineShoulderY = shoulder.y;
    if (state.baselineElbowX === null) state.baselineElbowX = elbow.x;
  }

  let primaryAngle = 180;
  let secondaryAngle: number | null = null;
  const frameFaults: string[] = [];

  switch (profile) {
    case 'squat': {
      primaryAngle = calculateAngle(hip, knee, ankle);
      secondaryAngle = calculateAngle(shoulder, hip, knee);
      if (secondaryAngle < 55) {
        frameFaults.push('Keep chest up (avoid excessive lean)');
      }
      break;
    }
    case 'rdl': {
      primaryAngle = calculateAngle(shoulder, hip, knee);
      secondaryAngle = calculateAngle(hip, knee, ankle);
      if (secondaryAngle < 145) {
        frameFaults.push('Keep knees ~15° fixed (do not squat)');
      }
      break;
    }
    case 'press': {
      primaryAngle = calculateAngle(shoulder, elbow, wrist);
      secondaryAngle = calculateAngle(hip, shoulder, elbow);
      if (secondaryAngle > 75 && primaryAngle < 120) {
        frameFaults.push('Tuck elbows to ~45°');
      }
      break;
    }
    case 'row':
    case 'pulldown': {
      primaryAngle = calculateAngle(shoulder, elbow, wrist);
      if (
        state.baselineShoulderY !== null &&
        (state.baselineShoulderY - shoulder.y) / torsoHeight > 0.16
      ) {
        frameFaults.push('Depress shoulders (do not shrug)');
      }
      break;
    }
    case 'lateral_raise': {
      primaryAngle = calculateAngle(hip, shoulder, elbow);
      if (
        state.baselineShoulderY !== null &&
        (state.baselineShoulderY - shoulder.y) / torsoHeight > 0.15
      ) {
        frameFaults.push("Don't shrug traps");
      }
      if (primaryAngle > 105) {
        frameFaults.push('Stop at shoulder height (~90°)');
      }
      break;
    }
    case 'curl': {
      primaryAngle = calculateAngle(shoulder, elbow, wrist);
      if (
        state.baselineElbowX !== null &&
        Math.abs(elbow.x - state.baselineElbowX) / torsoHeight > 0.28
      ) {
        frameFaults.push('Pin elbows at sides (no swing)');
      }
      break;
    }
    case 'triceps_overhead': {
      primaryAngle = calculateAngle(shoulder, elbow, wrist);
      if (
        state.baselineElbowX !== null &&
        Math.abs(elbow.x - state.baselineElbowX) / torsoHeight > 0.3
      ) {
        frameFaults.push('Keep upper arms fixed beside ears');
      }
      break;
    }
    case 'leg_extension':
    case 'leg_curl': {
      primaryAngle = calculateAngle(hip, knee, ankle);
      break;
    }
    case 'calf_raise': {
      primaryAngle = calculateAngle(knee, ankle, foot);
      break;
    }
    case 'abs_flexion': {
      primaryAngle = calculateAngle(shoulder, hip, knee);
      break;
    }
  }

  for (const f of frameFaults) {
    state.activeFaults.add(f);
  }

  const cfg = PROFILE_THRESHOLDS[profile];
  state.currentMinAngle = Math.min(state.currentMinAngle, primaryAngle);
  state.currentMaxAngle = Math.max(state.currentMaxAngle, primaryAngle);

  if (cfg.startHigh) {
    // High angle -> Low angle -> High angle
    if (state.phase === 'top' && primaryAngle < cfg.startThresh) {
      state.phase = 'eccentric';
      state.eccentricStartMs = timestampMs;
      state.currentMinAngle = primaryAngle;
      state.currentMaxAngle = primaryAngle;
      state.activeFaults.clear();
      for (const f of frameFaults) state.activeFaults.add(f);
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
      });
      state.phase = 'top';
      state.eccentricStartMs = null;
      state.bottomStartMs = null;
      state.activeFaults.clear();
    } else if (state.phase === 'bottom_pause' && primaryAngle > cfg.endThresh + 8) {
      state.phase = 'concentric';
      state.lastPauseMs = state.bottomStartMs ? timestampMs - state.bottomStartMs : 0;
    }
  } else {
    // Low angle -> High angle -> Low angle (e.g. lateral raise, leg extension, calf raise)
    if (state.phase === 'top' && primaryAngle > cfg.startThresh) {
      state.phase = 'concentric';
      state.eccentricStartMs = null;
      state.bottomStartMs = timestampMs;
      state.currentMinAngle = primaryAngle;
      state.currentMaxAngle = primaryAngle;
      state.activeFaults.clear();
      for (const f of frameFaults) state.activeFaults.add(f);
    } else if (state.phase === 'concentric' && primaryAngle >= cfg.endThresh) {
      state.phase = 'bottom_pause';
      state.bottomStartMs = timestampMs;
    } else if (
      (state.phase === 'eccentric' || state.phase === 'bottom_pause') &&
      primaryAngle <= cfg.startThresh
    ) {
      const eccMs = state.eccentricStartMs ? timestampMs - state.eccentricStartMs : 0;
      state.lastEccentricMs = eccMs;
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
      });
      state.phase = 'top';
      state.eccentricStartMs = null;
      state.bottomStartMs = null;
      state.activeFaults.clear();
    } else if (state.phase === 'bottom_pause' && primaryAngle < cfg.endThresh - 8) {
      state.phase = 'eccentric';
      state.eccentricStartMs = timestampMs;
      state.lastPauseMs = state.bottomStartMs ? timestampMs - state.bottomStartMs : 0;
    }
  }

  return buildResult(primaryAngle, secondaryAngle, state);
}

function buildResult(
  primaryAngle: number,
  secondaryAngle: number | null,
  state: TrackerState,
): FrameEvaluation {
  const repCount = state.repHistory.length;
  const cleanReps = state.repHistory.filter((r) => r.clean).length;
  const faultyReps = repCount - cleanReps;
  const activeFaultList = Array.from(state.activeFaults);
  const lastRepFaults = repCount > 0 ? state.repHistory[repCount - 1].faults : [];
  const displayFaults = activeFaultList.length > 0 ? activeFaultList : lastRepFaults;

  const formScore =
    repCount === 0
      ? activeFaultList.length === 0
        ? 100
        : 75
      : Math.round((cleanReps / repCount) * 100);

  let statusColor: 'teal' | 'amber' | 'red' = 'teal';
  if (activeFaultList.length > 0 || formScore < 70) {
    statusColor = activeFaultList.length >= 2 || formScore < 60 ? 'red' : 'amber';
  }

  return {
    primaryAngle: Math.round(primaryAngle),
    secondaryAngle: secondaryAngle !== null ? Math.round(secondaryAngle) : null,
    phase: state.phase,
    repCount,
    cleanReps,
    faultyReps,
    formScore,
    faults: displayFaults,
    statusColor,
    eccentricMs: state.lastEccentricMs,
    pauseMs: state.lastPauseMs,
    state,
  };
}
