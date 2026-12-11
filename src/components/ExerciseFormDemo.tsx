import { Image as ImageIcon, Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { BiomechProfile } from '../data/program';

interface ExerciseFormDemoProps {
  profile: BiomechProfile;
  exerciseName: string;
}

const DIAGRAM_MAP: Record<BiomechProfile, { file: string; label: string }> = {
  press: { file: '/diagrams/chest.jpg', label: 'Chest & Pressing Mechanics' },
  row: { file: '/diagrams/back.jpg', label: 'Back Rowing & Rear-Delt Mechanics' },
  pulldown: { file: '/diagrams/back.jpg', label: 'Vertical Pulling Mechanics' },
  lateral_raise: { file: '/diagrams/arms_delts.jpg', label: 'Delts & Arms Mechanics' },
  curl: { file: '/diagrams/arms_delts.jpg', label: 'Incline / Elbow-Pinned Curl Mechanics' },
  triceps_overhead: { file: '/diagrams/arms_delts.jpg', label: 'Overhead Triceps Stretch Mechanics' },
  squat: { file: '/diagrams/quads.jpg', label: 'Below-Parallel Squat Mechanics' },
  leg_extension: { file: '/diagrams/quads.jpg', label: 'Seated Leg Extension Mechanics' },
  rdl: { file: '/diagrams/posterior.jpg', label: 'Romanian Deadlift Hinge Mechanics' },
  leg_curl: { file: '/diagrams/posterior.jpg', label: 'Seated Leg Curl Stretch Mechanics' },
  calf_raise: { file: '/diagrams/calves_abs.jpg', label: 'Straight-Knee Calf Stretch Mechanics' },
  abs_flexion: { file: '/diagrams/calves_abs.jpg', label: 'Spinal Flexion Core Mechanics' },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/**
 * Returns normalized rep progress p in [0..1] (0 = start/top, 1 = peak stretch/bottom)
 * and the current tempo phase label matching 2-1-X-0.
 */
function getTempoState(elapsedMs: number): { p: number; phase: string } {
  const cycleMs = 3700; // 2000ms eccentric + 800ms pause + 900ms concentric
  const t = elapsedMs % cycleMs;
  if (t < 2000) {
    return { p: easeInOut(t / 2000), phase: 'ECCENTRIC (2s)' };
  }
  if (t < 2800) {
    return { p: 1, phase: 'STRETCH PAUSE' };
  }
  return { p: 1 - easeInOut((t - 2800) / 900), phase: 'CONCENTRIC' };
}

interface JointSet {
  head: [number, number];
  shoulder: [number, number];
  elbow: [number, number];
  wrist: [number, number];
  hip: [number, number];
  knee: [number, number];
  ankle: [number, number];
  // Optional second side for bilateral/front views
  shoulder2?: [number, number];
  elbow2?: [number, number];
  wrist2?: [number, number];
  cue: string;
}

function computePose(profile: BiomechProfile, p: number): JointSet {
  switch (profile) {
    case 'squat': {
      // Side view: hip drops genuinely below parallel (hip.y > knee.y)
      const hipX = lerp(155, 118, p);
      const hipY = lerp(128, 178, p);
      const kneeX = lerp(162, 186, p);
      const kneeY = lerp(176, 173, p);
      const shX = lerp(156, 145, p);
      const shY = lerp(74, 126, p);
      return {
        head: [shX + 4, shY - 18],
        shoulder: [shX, shY],
        elbow: [shX - 10, shY + 22],
        wrist: [shX + 4, shY + 4],
        hip: [hipX, hipY],
        knee: [kneeX, kneeY],
        ankle: [158, 224],
        cue: p > 0.85 ? 'Hip crease below parallel ✓' : 'Sit between knees, neutral spine',
      };
    }
    case 'rdl': {
      // Side view: ~15 deg fixed knee, hips push straight back
      const hipX = lerp(152, 112, p);
      const hipY = lerp(128, 134, p);
      const shX = lerp(154, 198, p);
      const shY = lerp(74, 128, p);
      return {
        head: [shX + 12, shY - 12],
        shoulder: [shX, shY],
        elbow: [shX - 4, shY + 28],
        wrist: [lerp(156, 174, p), lerp(130, 176, p)],
        hip: [hipX, hipY],
        knee: [158, 176],
        ankle: [154, 224],
        cue: 'Knees ~15° fixed • Hips straight back',
      };
    }
    case 'press': {
      // Supine bench press side/angled view
      const elbowX = lerp(136, 136, p);
      const elbowY = lerp(112, 166, p);
      const wristX = lerp(136, 136, p);
      const wristY = lerp(72, 132, p);
      return {
        head: [104, 142],
        shoulder: [134, 150],
        elbow: [elbowX, elbowY],
        wrist: [wristX, wristY],
        hip: [194, 154],
        knee: [232, 172],
        ankle: [234, 222],
        cue: '45° elbow tuck • Controlled touch & pause',
      };
    }
    case 'row': {
      // Chest-supported / seated row
      const elbowX = lerp(188, 128, p);
      const elbowY = lerp(112, 120, p);
      const wristX = lerp(218, 156, p);
      const wristY = lerp(112, 126, p);
      return {
        head: [148, 72],
        shoulder: [148, 96],
        elbow: [elbowX, elbowY],
        wrist: [wristX, wristY],
        hip: [148, 156],
        knee: [204, 156],
        ankle: [208, 214],
        cue: 'Depress shoulders • Pull elbows to hips',
      };
    }
    case 'pulldown': {
      const elbowY = lerp(74, 134, p);
      const elbowX = lerp(156, 142, p);
      const wristY = lerp(38, 102, p);
      return {
        head: [156, 72],
        shoulder: [152, 98],
        elbow: [elbowX, elbowY],
        wrist: [152, wristY],
        hip: [156, 158],
        knee: [206, 158],
        ankle: [208, 216],
        cue: 'Full overhead stretch → Bar to upper chest',
      };
    }
    case 'lateral_raise': {
      // Front view: arms sweep from sides to 90° shoulder height
      const angle = lerp(0.22, 1.48, p);
      const armLen = 46;
      const sx1 = 128;
      const sy = 92;
      const sx2 = 172;
      const ex1 = sx1 - Math.sin(angle) * armLen * 0.55;
      const ey1 = sy + Math.cos(angle) * armLen * 0.55;
      const wx1 = sx1 - Math.sin(angle) * armLen;
      const wy1 = sy + Math.cos(angle) * armLen;
      const ex2 = sx2 + Math.sin(angle) * armLen * 0.55;
      const wx2 = sx2 + Math.sin(angle) * armLen;
      return {
        head: [150, 62],
        shoulder: [sx1, sy],
        elbow: [ex1, ey1],
        wrist: [wx1, wy1],
        shoulder2: [sx2, sy],
        elbow2: [ex2, ey1],
        wrist2: [wx2, wy1],
        hip: [150, 154],
        knee: [150, 192],
        ankle: [150, 226],
        cue: 'Traps relaxed • Stop at shoulder height',
      };
    }
    case 'curl': {
      // Side view: upper arm pinned still, forearm curls 170° -> 45°
      const shX = 148;
      const shY = 92;
      const elX = 142;
      const elY = 136;
      const angle = lerp(1.45, -0.75, p);
      const wx = elX + Math.cos(angle) * 40;
      const wy = elY + Math.sin(angle) * 40;
      return {
        head: [shX, 62],
        shoulder: [shX, shY],
        elbow: [elX, elY],
        wrist: [wx, wy],
        hip: [150, 156],
        knee: [152, 192],
        ankle: [152, 226],
        cue: 'Upper arm pinned • Full bottom extension',
      };
    }
    case 'triceps_overhead': {
      // Side view: upper arm overhead beside ear, forearm bends behind head
      const shX = 148;
      const shY = 92;
      const elX = 146;
      const elY = 50;
      const angle = lerp(-1.55, 0.55, p); // straight up -> bent behind head
      const wx = elX - Math.cos(angle) * 38;
      const wy = elY + Math.sin(angle) * 38;
      return {
        head: [154, 66],
        shoulder: [shX, shY],
        elbow: [elX, elY],
        wrist: [wx, wy],
        hip: [150, 154],
        knee: [152, 192],
        ankle: [152, 226],
        cue: 'Upper arms beside ears • Deep overhead stretch',
      };
    }
    case 'leg_extension': {
      // Seated, knee fixed, shin kicks from 90° to 175°
      const kX = 186;
      const kY = 152;
      const angle = lerp(1.55, 0.08, p);
      const ax = kX + Math.cos(angle) * 52;
      const ay = kY + Math.sin(angle) * 52;
      return {
        head: [122, 74],
        shoulder: [124, 102],
        elbow: [128, 134],
        wrist: [142, 150],
        hip: [130, 154],
        knee: [kX, kY],
        ankle: [ax, ay],
        cue: 'Hips pinned to seat • Full top lockout',
      };
    }
    case 'leg_curl': {
      // Seated, leg starts extended straight -> curls under seat
      const kX = 186;
      const kY = 152;
      const angle = lerp(0.12, 1.75, p);
      const ax = kX + Math.cos(angle) * 52;
      const ay = kY + Math.sin(angle) * 52;
      return {
        head: [122, 74],
        shoulder: [124, 102],
        elbow: [128, 134],
        wrist: [142, 150],
        hip: [130, 154],
        knee: [kX, kY],
        ankle: [ax, ay],
        cue: 'Straight-leg stretch at top • Pad behind heels',
      };
    }
    case 'calf_raise': {
      // Standing on block: heels drop below block (p=1) -> tiptoe peak (p=0)
      const bodyLift = lerp(-14, 10, p);
      return {
        head: [150, 56 + bodyLift],
        shoulder: [150, 82 + bodyLift],
        elbow: [150, 114 + bodyLift],
        wrist: [150, 142 + bodyLift],
        hip: [150, 144 + bodyLift],
        knee: [150, 184 + bodyLift],
        ankle: [150, 216 + bodyLift],
        cue: 'Straight knee • 2s deep heel-drop pause',
      };
    }
    case 'abs_flexion': {
      // Kneeling cable crunch / spinal flexion
      const shX = lerp(142, 184, p);
      const shY = lerp(104, 144, p);
      return {
        head: [shX + 10, shY - 18],
        shoulder: [shX, shY],
        elbow: [shX + 12, shY - 6],
        wrist: [shX + 4, shY - 14],
        hip: [134, 158],
        knee: [138, 212],
        ankle: [104, 216],
        cue: 'Hips locked above knees • Curl ribs to pelvis',
      };
    }
  }
}

export function ExerciseFormDemo({ profile, exerciseName }: ExerciseFormDemoProps) {
  const [view, setView] = useState<'animated' | 'diagram'>('animated');
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!playing || view !== 'animated') return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      setElapsed((prev) => prev + dt);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, view]);

  const { p, phase } = getTempoState(elapsed);
  const pose = computePose(profile, p);
  const diagram = DIAGRAM_MAP[profile];

  return (
    <div className="form-demo-box">
      <div className="form-demo-bar">
        <div className="demo-tabs">
          <button
            type="button"
            className={`demo-tab ${view === 'animated' ? 'active' : ''}`}
            onClick={() => setView('animated')}
          >
            <Play size={13} /> Live Motion
          </button>
          <button
            type="button"
            className={`demo-tab ${view === 'diagram' ? 'active' : ''}`}
            onClick={() => setView('diagram')}
          >
            <ImageIcon size={13} /> Reference Sheet
          </button>
        </div>

        {view === 'animated' && (
          <div className="demo-controls">
            <span className="tempo-phase-pill">{phase}</span>
            <button
              type="button"
              className="mini-icon-btn"
              onClick={() => setPlaying((v) => !v)}
              aria-label={playing ? 'Pause animation' : 'Play animation'}
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
            </button>
          </div>
        )}
      </div>

      {view === 'animated' ? (
        <div className="svg-demo-stage">
          <svg viewBox="0 0 300 250" className="demo-svg" role="img" aria-label={`${exerciseName} form animation`}>
            {/* Floor / Reference Lines */}
            <line x1="24" y1="228" x2="276" y2="228" stroke="#e2e8f0" strokeWidth="2" />

            {/* Apparatus cues */}
            {profile === 'calf_raise' && (
              <rect x="132" y="216" width="38" height="12" rx="2" fill="#cbd5e1" />
            )}
            {(profile === 'leg_extension' || profile === 'leg_curl' || profile === 'row' || profile === 'pulldown') && (
              <path d="M 118 162 L 194 162 M 118 162 L 114 96" stroke="#cbd5e1" strokeWidth="5" strokeLinecap="round" fill="none" />
            )}
            {profile === 'press' && (
              <line x1="94" y1="158" x2="212" y2="158" stroke="#cbd5e1" strokeWidth="6" strokeLinecap="round" />
            )}
            {profile === 'squat' && (
              <line x1="80" y1="173" x2="225" y2="173" stroke="#93c5fd" strokeWidth="1.5" strokeDasharray="4 4" />
            )}

            {/* Skeleton Links */}
            <g stroke="#0f172a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <line x1={pose.shoulder[0]} y1={pose.shoulder[1]} x2={pose.hip[0]} y2={pose.hip[1]} />
              <line x1={pose.hip[0]} y1={pose.hip[1]} x2={pose.knee[0]} y2={pose.knee[1]} />
              <line x1={pose.knee[0]} y1={pose.knee[1]} x2={pose.ankle[0]} y2={pose.ankle[1]} />
              <line x1={pose.shoulder[0]} y1={pose.shoulder[1]} x2={pose.elbow[0]} y2={pose.elbow[1]} stroke="#2563eb" />
              <line x1={pose.elbow[0]} y1={pose.elbow[1]} x2={pose.wrist[0]} y2={pose.wrist[1]} stroke="#2563eb" />
              {pose.shoulder2 && pose.elbow2 && pose.wrist2 && (
                <>
                  <line x1={pose.shoulder[0]} y1={pose.shoulder[1]} x2={pose.shoulder2[0]} y2={pose.shoulder2[1]} />
                  <line x1={pose.shoulder2[0]} y1={pose.shoulder2[1]} x2={pose.elbow2[0]} y2={pose.elbow2[1]} stroke="#2563eb" />
                  <line x1={pose.elbow2[0]} y1={pose.elbow2[1]} x2={pose.wrist2[0]} y2={pose.wrist2[1]} stroke="#2563eb" />
                </>
              )}
            </g>

            {/* Head & Joints */}
            <circle cx={pose.head[0]} cy={pose.head[1]} r="12" fill="#0f172a" />
            {[pose.shoulder, pose.elbow, pose.wrist, pose.hip, pose.knee, pose.ankle].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="4.2" fill="#ffffff" stroke="#2563eb" strokeWidth="2.2" />
            ))}
          </svg>
          <div className="svg-demo-cue">{pose.cue}</div>
        </div>
      ) : (
        <div className="diagram-demo-stage">
          <img src={diagram.file} alt={diagram.label} loading="lazy" />
          <div className="svg-demo-cue">{diagram.label}</div>
        </div>
      )}
    </div>
  );
}
