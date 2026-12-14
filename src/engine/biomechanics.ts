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
  videoTimeSec?: number;
}

export type CameraQuality = 'optimal' | 'suboptimal' | 'occluded';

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
  baselineShoulderEarDist: number | null;
  baselineElbowPos: { x: number; z: number } | null;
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
  cameraQuality: CameraQuality;
  cameraGuidance: string | null;
  using3D: boolean;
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
    baselineShoulderEarDist: null,
    baselineElbowPos: null,
  };
}

/**
 * Computes 3D (or 2D when z is absent) joint angle in degrees at vertex b.
 */
export function calculateAngle(a: Landmark, b: Landmark, c: Landmark): number {
  const az = a.z ?? 0;
  const bz = b.z ?? 0;
  const cz = c.z ?? 0;

  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const abz = az - bz;

  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const cbz = cz - bz;

  const dot = abx * cbx + aby * cby + abz * cbz;
  const magAB = Math.hypot(abx, aby, abz);
  const magCB = Math.hypot(cbx, cby, cbz);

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
  prefersSagittal?: boolean;
}

const PROFILE_THRESHOLDS: Record<BiomechProfile, ProfileThresholds> = {
  squat: { startHigh: true, startThresh: 155, endThresh: 120, targetPeak: 102, minEccentricMs: 1400, prefersSagittal: true },
  rdl: { startHigh: true, startThresh: 158, endThresh: 128, targetPeak: 112, minEccentricMs: 1600, prefersSagittal: true },
  press: { startHigh: true, startThresh: 150, endThresh: 105, targetPeak: 88, minEccentricMs: 1300 },
  row: { startHigh: true, startThresh: 145, endThresh: 100, targetPeak: 82, minEccentricMs: 1200 },
  pulldown: { startHigh: true, startThresh: 150, endThresh: 105, targetPeak: 82, minEccentricMs: 1300 },
  lateral_raise: { startHigh: false, startThresh: 28, endThresh: 68, targetPeak: 78, minEccentricMs: 1200 },
  curl: { startHigh: true, startThresh: 145, endThresh: 78, targetPeak: 58, minEccentricMs: 1200 },
  triceps_overhead: { startHigh: true, startThresh: 150, endThresh: 92, targetPeak: 72, minEccentricMs: 1300 },
  calf_raise: { startHigh: false, startThresh: 95, endThresh: 118, targetPeak: 125, minEccentricMs: 1200 },
  leg_extension: { startHigh: false, startThresh: 105, endThresh: 155, targetPeak: 165, minEccentricMs: 1200 },
  leg_curl: { startHigh: true, startThresh: 150, endThresh: 100, targetPeak: 85, minEccentricMs: 1200 },
  abs_flexion: { startHigh: true, startThresh: 150, endThresh: 115, targetPeak: 100, minEccentricMs: 1100 },
};

export function evaluateFrame(
  profile: BiomechProfile,
  landmarks2D: Landmark[],
  prevState: TrackerState,
  timestampMs: number,
  worldLandmarks3D?: Landmark[],
  videoTimeSec?: number,
): FrameEvaluation {
  if (!landmarks2D || landmarks2D.length < 29) {
    return buildResult(180, null, prevState, 'occluded', 'Step into full camera view', false);
  }

  const using3D = Boolean(worldLandmarks3D && worldLandmarks3D.length >= 29);
  const landmarks = using3D ? worldLandmarks3D! : landmarks2D;

  const side = pickSide(landmarks2D);
  const sIdx = side === 'left' ? 11 : 12;
  const eIdx = side === 'left' ? 13 : 14;
  const wIdx = side === 'left' ? 15 : 16;
  const hIdx = side === 'left' ? 23 : 24;
  const kIdx = side === 'left' ? 25 : 26;
  const aIdx = side === 'left' ? 27 : 28;
  const earIdx = side === 'left' ? 7 : 8;
  const fIdx = side === 'left' ? 31 : 32;

  const shoulder2D = landmarks2D[sIdx];
  const hip2D = landmarks2D[hIdx];
  const knee2D = landmarks2D[kIdx];
  const elbow2D = landmarks2D[eIdx];

  // Visibility & framing safety check
  const key2D = [shoulder2D, elbow2D, hip2D, knee2D];
  const lowVis = key2D.some((lm) => !lm || (lm.visibility ?? 1) < 0.45);
  const outOfFrame = key2D.some(
    (lm) => lm && (lm.x < 0.02 || lm.x > 0.98 || lm.y < 0.02 || lm.y > 0.98),
  );
  if (lowVis) {
    return buildResult(
      180,
      null,
      prevState,
      'occluded',
      'Key joints occluded — adjust camera so your full side/body is clearly visible.',
      using3D,
    );
  }

  const shoulder = landmarks[sIdx];
  const elbow = landmarks[eIdx];
  const wrist = landmarks[wIdx];
  const hip = landmarks[hIdx];
  const knee = landmarks[kIdx];
  const ankle = landmarks[aIdx];
  const ear = landmarks[earIdx] ?? landmarks[0];
  const foot = landmarks[fIdx] ?? ankle;

  const torsoHeight = Math.max(0.15, Math.hypot(hip.x - shoulder.x, hip.y - shoulder.y, (hip.z ?? 0) - (shoulder.z ?? 0)));

  // Check camera orientation (sagittal vs frontal) using 2D shoulder width vs torso height
  const lSh2D = landmarks2D[11];
  const rSh2D = landmarks2D[12];
  const torso2D = Math.max(0.1, Math.hypot(hip2D.x - shoulder2D.x, hip2D.y - shoulder2D.y));
  const shoulderSpanRatio = lSh2D && rSh2D ? Math.abs(lSh2D.x - rSh2D.x) / torso2D : 0.4;

  const cfg = PROFILE_THRESHOLDS[profile];
  let cameraQuality: CameraQuality = outOfFrame ? 'suboptimal' : 'optimal';
  let cameraGuidance: string | null = outOfFrame
    ? 'Step slightly back so your head and feet stay inside the frame.'
    : null;

  if (cfg.prefersSagittal && shoulderSpanRatio > 0.62 && !using3D) {
    cameraQuality = 'suboptimal';
    cameraGuidance = 'Turn 45°–90° sideways to the camera for accurate depth & back analysis.';
  }

  const state: TrackerState = {
    ...prevState,
    activeFaults: new Set(prevState.activeFaults),
    repHistory: [...prevState.repHistory],
  };

  const earShoulderDist = Math.abs(shoulder.y - ear.y);
  if (state.phase === 'top') {
    state.baselineShoulderEarDist =
      state.baselineShoulderEarDist === null
        ? earShoulderDist
        : state.baselineShoulderEarDist * 0.85 + earShoulderDist * 0.15;
    state.baselineElbowPos =
      state.baselineElbowPos === null
        ? { x: elbow.x, z: elbow.z ?? 0 }
        : {
            x: state.baselineElbowPos.x * 0.85 + elbow.x * 0.15,
            z: state.baselineElbowPos.z * 0.85 + (elbow.z ?? 0) * 0.15,
          };
  } else {
    if (state.baselineShoulderEarDist === null) state.baselineShoulderEarDist = earShoulderDist;
    if (state.baselineElbowPos === null) {
      state.baselineElbowPos = { x: elbow.x, z: elbow.z ?? 0 };
    }
  }

  let primaryAngle = 180;
  let secondaryAngle: number | null = null;
  const frameFaults: string[] = [];

  switch (profile) {
    case 'squat': {
      primaryAngle = calculateAngle(hip, knee, ankle);
      secondaryAngle = calculateAngle(shoulder, hip, knee);
      // Forward torso tilt relative to vertical (0 deg = upright, >48 deg = excessive lean)
      const torsoTiltDeg =
        (Math.atan2(
          Math.hypot(shoulder.x - hip.x, (shoulder.z ?? 0) - (hip.z ?? 0)),
          Math.max(0.05, hip.y - shoulder.y),
        ) *
          180) /
        Math.PI;
      if (state.phase !== 'top' && torsoTiltDeg > 50) {
        frameFaults.push('Keep chest up (avoid forward collapse)');
      }
      // Frontal knee valgus check when knees are both clearly visible
      const lKnee2D = landmarks2D[25];
      const rKnee2D = landmarks2D[26];
      const lAnk2D = landmarks2D[27];
      const rAnk2D = landmarks2D[28];
      if (
        shoulderSpanRatio > 0.45 &&
        lKnee2D &&
        rKnee2D &&
        lAnk2D &&
        rAnk2D &&
        primaryAngle < 135
      ) {
        const kneeDist = Math.abs(lKnee2D.x - rKnee2D.x);
        const ankleDist = Math.abs(lAnk2D.x - rAnk2D.x);
        if (ankleDist > 0.05 && kneeDist < ankleDist * 0.78) {
          frameFaults.push('Push knees out (avoid inward cave)');
        }
      }
      break;
    }
    case 'rdl': {
      primaryAngle = calculateAngle(shoulder, hip, knee);
      secondaryAngle = calculateAngle(hip, knee, ankle);
      if (state.phase !== 'top' && secondaryAngle < 142) {
        frameFaults.push('Keep knees ~15° fixed (do not squat)');
      }
      // Wrist-to-ankle horizontal drift check (bar path)
      const wristDrift = Math.abs(wrist.x - ankle.x) / torsoHeight;
      if (state.phase !== 'top' && wristDrift > 0.48) {
        frameFaults.push('Keep bar closer to thighs/shins');
      }
      break;
    }
    case 'press': {
      primaryAngle = calculateAngle(shoulder, elbow, wrist);
      secondaryAngle = calculateAngle(hip, shoulder, elbow);
      if (secondaryAngle > 78 && primaryAngle < 120) {
        frameFaults.push('Tuck elbows to ~45°');
      }
      break;
    }
    case 'row':
    case 'pulldown': {
      primaryAngle = calculateAngle(shoulder, elbow, wrist);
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
      primaryAngle = calculateAngle(hip, shoulder, elbow);
      if (
        state.baselineShoulderEarDist !== null &&
        state.baselineShoulderEarDist > 0.05 &&
        earShoulderDist < state.baselineShoulderEarDist * 0.74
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
      if (state.baselineElbowPos !== null) {
        const drift = Math.hypot(
          elbow.x - state.baselineElbowPos.x,
          (elbow.z ?? 0) - state.baselineElbowPos.z,
        );
        if (drift / torsoHeight > 0.28) {
          frameFaults.push('Pin elbows at sides (no swing)');
        }
      }
      break;
    }
    case 'triceps_overhead': {
      primaryAngle = calculateAngle(shoulder, elbow, wrist);
      if (state.baselineElbowPos !== null) {
        const drift = Math.hypot(
          elbow.x - state.baselineElbowPos.x,
          (elbow.z ?? 0) - state.baselineElbowPos.z,
        );
        if (drift / torsoHeight > 0.32) {
          frameFaults.push('Keep upper arms fixed beside ears');
        }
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

  state.currentMinAngle = Math.min(state.currentMinAngle, primaryAngle);
  state.currentMaxAngle = Math.max(state.currentMaxAngle, primaryAngle);

  if (cfg.startHigh) {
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
        videoTimeSec,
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
        videoTimeSec,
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

  return buildResult(primaryAngle, secondaryAngle, state, cameraQuality, cameraGuidance, using3D);
}

function buildResult(
  primaryAngle: number,
  secondaryAngle: number | null,
  state: TrackerState,
  cameraQuality: CameraQuality,
  cameraGuidance: string | null,
  using3D: boolean,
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
    cameraQuality,
    cameraGuidance,
    using3D,
    state,
  };
}
