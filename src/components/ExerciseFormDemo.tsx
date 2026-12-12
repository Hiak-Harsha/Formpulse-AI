import { ExternalLink, Eye, Image as ImageIcon, Pause, Play, RotateCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { resolveExerciseMedia } from '../data/exerciseMedia';
import type { BiomechProfile } from '../data/program';

interface ExerciseFormDemoProps {
  exerciseId: string;
  profile: BiomechProfile;
  exerciseName: string;
}

const BASE = import.meta.env.BASE_URL;

const SINGLE_DIAGRAM_BY_ID: Record<string, { file: string; label: string }> = {
  ua_flat_press: { file: `${BASE}diagrams/single/flat_press.jpg`, label: 'Flat Chest Press — 45° Elbow Tuck' },
  ua_csr: { file: `${BASE}diagrams/single/chest_supported_row.jpg`, label: 'Chest-Supported Row — 45° Elbows' },
  ua_incline_db: { file: `${BASE}diagrams/single/incline_press.jpg`, label: '30° Incline DB Press — Wide Bottom Stretch' },
  ua_neutral_pulldown: { file: `${BASE}diagrams/single/lat_pulldown.jpg`, label: 'Lat Pulldown — 10–15° Lean, Depressed Shoulders' },
  ua_lat_raise: { file: `${BASE}diagrams/single/lateral_raise.jpg`, label: 'Cable Lateral Raise — Scapular Plane' },
  ua_oh_triceps: { file: `${BASE}diagrams/single/overhead_triceps.jpg`, label: 'Overhead Triceps Extension — Arms Beside Ears' },
  ua_incline_curl: { file: `${BASE}diagrams/single/incline_curl.jpg`, label: 'Incline DB Curl — Arms Behind Torso' },
  la_squat: { file: `${BASE}diagrams/single/squat.jpg`, label: 'High-Bar Back Squat — Below Parallel' },
  la_bss: { file: `${BASE}diagrams/single/split_squat.jpg`, label: 'Bulgarian Split Squat — 15° Lean' },
  la_leg_curl: { file: `${BASE}diagrams/single/leg_curl.jpg`, label: 'Seated Leg Curl — Pad Behind Heels' },
  la_leg_ext: { file: `${BASE}diagrams/single/leg_extension.jpg`, label: 'Seated Leg Extension — Knee at Pivot' },
  la_calf: { file: `${BASE}diagrams/single/calf_raise.jpg`, label: 'Standing Calf Raise — Deep Heel Drop' },
  la_abs: { file: `${BASE}diagrams/single/hanging_leg_raise.jpg`, label: 'Hanging Leg Raise — Curl Tailbone to Ribs' },
  ub_incline_db: { file: `${BASE}diagrams/single/incline_press.jpg`, label: '30° Incline DB Press — Wide Bottom Stretch' },
  ub_wide_pulldown: { file: `${BASE}diagrams/single/lat_pulldown.jpg`, label: 'Wide Lat Pulldown — Bar to Upper Chest' },
  ub_cable_flye: { file: `${BASE}diagrams/single/cable_flye.jpg`, label: 'Seated Cable Flye — Mid-Chest Pulleys' },
  ub_cable_row: { file: `${BASE}diagrams/single/cable_row.jpg`, label: 'Seated Cable Row — Upright Torso' },
  ub_lat_raise: { file: `${BASE}diagrams/single/lateral_raise.jpg`, label: 'Lateral Raise — Scapular Plane' },
  ub_face_pull: { file: `${BASE}diagrams/single/face_pull.jpg`, label: 'Face Pull — Rope to Forehead, Thumbs Back' },
  ub_curl: { file: `${BASE}diagrams/single/incline_curl.jpg`, label: 'Curl Mechanics — Elbows Pinned' },
  ub_oh_triceps: { file: `${BASE}diagrams/single/overhead_triceps.jpg`, label: 'Overhead Triceps Extension — Deep Flexion' },
  lb_rdl: { file: `${BASE}diagrams/single/rdl.jpg`, label: 'Romanian Deadlift — 15° Knee, Hips Back' },
  lb_hack_press: { file: `${BASE}diagrams/single/squat.jpg`, label: 'Hack Squat / Leg Press — Full Depth' },
  lb_leg_ext: { file: `${BASE}diagrams/single/leg_extension.jpg`, label: 'Seated Leg Extension — Full Lockout' },
  lb_leg_curl: { file: `${BASE}diagrams/single/leg_curl.jpg`, label: 'Seated Leg Curl — Full Straight-Leg Stretch' },
  lb_calf: { file: `${BASE}diagrams/single/calf_raise.jpg`, label: 'Standing Calf Raise — 1–2s Bottom Pause' },
  lb_cable_crunch: { file: `${BASE}diagrams/single/cable_crunch.jpg`, label: 'Cable Crunch — Hips Locked Above Knees' },
  sat_woodchopper: { file: `${BASE}diagrams/single/cable_crunch.jpg`, label: 'Core & Oblique Control' },
};

function resolveSingleDiagram(
  exerciseId: string,
  exerciseName: string,
  profile: BiomechProfile,
): { file: string; label: string } {
  const lower = exerciseName.toLowerCase();
  if (lower.includes('fly') || lower.includes('pec deck')) {
    return { file: `${BASE}diagrams/single/cable_flye.jpg`, label: `${exerciseName} — Reference Mechanics` };
  }
  if (lower.includes('incline') && lower.includes('press')) {
    return { file: `${BASE}diagrams/single/incline_press.jpg`, label: `${exerciseName} — 30° Incline Mechanics` };
  }
  if (lower.includes('face pull') || lower.includes('reverse pec') || lower.includes('rear delt')) {
    return { file: `${BASE}diagrams/single/face_pull.jpg`, label: `${exerciseName} — Rear Delt Mechanics` };
  }
  if (lower.includes('split squat') || lower.includes('lunge') || lower.includes('step')) {
    return { file: `${BASE}diagrams/single/split_squat.jpg`, label: `${exerciseName} — Unilateral Mechanics` };
  }
  if (lower.includes('cable crunch') || lower.includes('ab wheel')) {
    return { file: `${BASE}diagrams/single/cable_crunch.jpg`, label: `${exerciseName} — Spinal Flexion` };
  }

  if (SINGLE_DIAGRAM_BY_ID[exerciseId]) return SINGLE_DIAGRAM_BY_ID[exerciseId];

  const fallback: Record<BiomechProfile, { file: string; label: string }> = {
    press: { file: `${BASE}diagrams/single/flat_press.jpg`, label: 'Pressing Mechanics' },
    row: { file: `${BASE}diagrams/single/chest_supported_row.jpg`, label: 'Rowing Mechanics' },
    pulldown: { file: `${BASE}diagrams/single/lat_pulldown.jpg`, label: 'Vertical Pull Mechanics' },
    lateral_raise: { file: `${BASE}diagrams/single/lateral_raise.jpg`, label: 'Lateral Raise Mechanics' },
    curl: { file: `${BASE}diagrams/single/incline_curl.jpg`, label: 'Biceps Curl Mechanics' },
    triceps_overhead: { file: `${BASE}diagrams/single/overhead_triceps.jpg`, label: 'Overhead Triceps Mechanics' },
    squat: { file: `${BASE}diagrams/single/squat.jpg`, label: 'Squat Depth Mechanics' },
    leg_extension: { file: `${BASE}diagrams/single/leg_extension.jpg`, label: 'Leg Extension Mechanics' },
    rdl: { file: `${BASE}diagrams/single/rdl.jpg`, label: 'Hip Hinge Mechanics' },
    leg_curl: { file: `${BASE}diagrams/single/leg_curl.jpg`, label: 'Leg Curl Mechanics' },
    calf_raise: { file: `${BASE}diagrams/single/calf_raise.jpg`, label: 'Calf Raise Stretch Mechanics' },
    abs_flexion: { file: `${BASE}diagrams/single/hanging_leg_raise.jpg`, label: 'Core Flexion Mechanics' },
  };
  return fallback[profile];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

interface PoseFrame {
  head: [number, number];
  shoulder: [number, number];
  elbow: [number, number];
  wrist: [number, number];
  hip: [number, number];
  knee: [number, number];
  ankle: [number, number];
  shoulder2?: [number, number];
  elbow2?: [number, number];
  wrist2?: [number, number];
  hip2?: [number, number];
  knee2?: [number, number];
  ankle2?: [number, number];
  handCue: string;
  angleLabel: string;
}

function computeMultiViewPose(
  profile: BiomechProfile,
  p: number,
  angle: 'side' | 'front',
): PoseFrame {
  if (angle === 'front') {
    switch (profile) {
      case 'squat': {
        const drop = lerp(0, 48, p);
        return {
          head: [150, 46 + drop],
          shoulder: [126, 74 + drop],
          shoulder2: [174, 74 + drop],
          elbow: [106, 92 + drop],
          elbow2: [194, 92 + drop],
          wrist: [110, 68 + drop],
          wrist2: [190, 68 + drop],
          hip: [134, 132 + drop],
          hip2: [166, 132 + drop],
          knee: [126 - lerp(0, 10, p), 178 + drop * 0.25],
          knee2: [174 + lerp(0, 10, p), 178 + drop * 0.25],
          ankle: [128, 224],
          ankle2: [172, 224],
          handCue: 'Grip just outside shoulders • Pull bar into traps',
          angleLabel: 'Knees track over toes',
        };
      }
      case 'press': {
        const spread = lerp(0, 18, p);
        const drop = lerp(0, 22, p);
        return {
          head: [150, 62],
          shoulder: [124, 92],
          shoulder2: [176, 92],
          elbow: [104 - spread * 0.6, 118 + drop],
          elbow2: [196 + spread * 0.6, 118 + drop],
          wrist: [118 - spread, 74 + drop * 1.4],
          wrist2: [182 + spread, 74 + drop * 1.4],
          hip: [136, 152],
          hip2: [164, 152],
          knee: [126, 194],
          knee2: [174, 194],
          ankle: [126, 226],
          ankle2: [174, 226],
          handCue: '45° elbow tuck • Forearms vertical at bottom',
          angleLabel: '45°–60° Tuck',
        };
      }
      case 'lateral_raise': {
        const ang = lerp(0.2, 1.48, p);
        const len = 50;
        return {
          head: [150, 56],
          shoulder: [126, 86],
          shoulder2: [174, 86],
          elbow: [126 - Math.sin(ang) * len * 0.55, 86 + Math.cos(ang) * len * 0.55],
          elbow2: [174 + Math.sin(ang) * len * 0.55, 86 + Math.cos(ang) * len * 0.55],
          wrist: [126 - Math.sin(ang) * len, 86 + Math.cos(ang) * len],
          wrist2: [174 + Math.sin(ang) * len, 86 + Math.cos(ang) * len],
          hip: [138, 150],
          hip2: [162, 150],
          knee: [136, 190],
          knee2: [164, 190],
          ankle: [136, 226],
          ankle2: [164, 226],
          handCue: 'Thumbs neutral or slightly up • Never pour pitcher',
          angleLabel: `${Math.round(lerp(12, 86, p))}° Abduction`,
        };
      }
      case 'pulldown':
      case 'row': {
        const pull = lerp(0, 46, p);
        return {
          head: [150, 62],
          shoulder: [126, 92],
          shoulder2: [174, 92],
          elbow: [104, 72 + pull],
          elbow2: [196, 72 + pull],
          wrist: [112, 34 + pull],
          wrist2: [188, 34 + pull],
          hip: [136, 154],
          hip2: [164, 154],
          knee: [132, 192],
          knee2: [168, 192],
          ankle: [132, 226],
          ankle2: [168, 226],
          handCue: 'Hook/thumbless grip • Drive elbows down & in',
          angleLabel: 'Depressed Scapulae',
        };
      }
      default: {
        // Clean bilateral front stance for curls/rdl/calves/abs
        const flex = lerp(0, 34, p);
        return {
          head: [150, 58],
          shoulder: [126, 88],
          shoulder2: [174, 88],
          elbow: [118, 128],
          elbow2: [182, 128],
          wrist: [118, 166 - flex],
          wrist2: [182, 166 - flex],
          hip: [136, 150],
          hip2: [164, 150],
          knee: [134, 190],
          knee2: [166, 190],
          ankle: [134, 226],
          ankle2: [166, 226],
          handCue: 'Symmetrical grip • Keep shoulders level',
          angleLabel: 'Balanced Alignment',
        };
      }
    }
  }

  // Side view (biomechanical depth/hinge/ROM)
  switch (profile) {
    case 'squat': {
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
        handCue: 'Bar on upper traps • Elbows pulled down',
        angleLabel: `${Math.round(lerp(172, 82, p))}° Knee`,
      };
    }
    case 'rdl': {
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
        handCue: 'Overhand/hook grip • Bar drags down thighs/shins',
        angleLabel: `${Math.round(lerp(174, 96, p))}° Hip Hinge`,
      };
    }
    case 'press': {
      return {
        head: [104, 142],
        shoulder: [134, 150],
        elbow: [136, lerp(112, 166, p)],
        wrist: [136, lerp(72, 132, p)],
        hip: [194, 154],
        knee: [232, 172],
        ankle: [234, 222],
        handCue: 'Wrists stacked over elbows • 0.5–1s chest pause',
        angleLabel: `${Math.round(lerp(170, 82, p))}° Elbow`,
      };
    }
    case 'row': {
      return {
        head: [148, 72],
        shoulder: [148, 96],
        elbow: [lerp(188, 128, p), lerp(112, 120, p)],
        wrist: [lerp(218, 156, p), lerp(112, 126, p)],
        hip: [148, 156],
        knee: [204, 156],
        ankle: [208, 214],
        handCue: 'Neutral/pronated grip • Pull to lower ribs',
        angleLabel: 'Full Scapular Retraction',
      };
    }
    case 'pulldown': {
      return {
        head: [156, 72],
        shoulder: [152, 98],
        elbow: [lerp(156, 142, p), lerp(74, 134, p)],
        wrist: [152, lerp(38, 102, p)],
        hip: [156, 158],
        knee: [206, 158],
        ankle: [208, 216],
        handCue: 'Grip just outside shoulders • Pull to clavicle',
        angleLabel: '10–15° Torso Lean',
      };
    }
    case 'lateral_raise': {
      const ang = lerp(0.22, 1.48, p);
      return {
        head: [150, 62],
        shoulder: [150, 92],
        elbow: [150 + Math.sin(ang) * 26, 92 + Math.cos(ang) * 26],
        wrist: [150 + Math.sin(ang) * 48, 92 + Math.cos(ang) * 48],
        hip: [150, 154],
        knee: [150, 192],
        ankle: [150, 226],
        handCue: 'Arms 20–30° forward in scapular plane',
        angleLabel: `${Math.round(lerp(12, 88, p))}° Elevation`,
      };
    }
    case 'curl': {
      const ang = lerp(1.45, -0.75, p);
      return {
        head: [148, 62],
        shoulder: [148, 92],
        elbow: [142, 136],
        wrist: [142 + Math.cos(ang) * 40, 136 + Math.sin(ang) * 40],
        hip: [150, 156],
        knee: [152, 192],
        ankle: [152, 226],
        handCue: 'Supinate pinky up • Upper arm stays pinned',
        angleLabel: `${Math.round(lerp(172, 48, p))}° Elbow`,
      };
    }
    case 'triceps_overhead': {
      const ang = lerp(-1.55, 0.55, p);
      return {
        head: [154, 66],
        shoulder: [148, 92],
        elbow: [146, 50],
        wrist: [146 - Math.cos(ang) * 38, 50 + Math.sin(ang) * 38],
        hip: [150, 154],
        knee: [152, 192],
        ankle: [152, 226],
        handCue: 'Rope beside ears • Deep flexion behind head',
        angleLabel: `${Math.round(lerp(170, 58, p))}° Flexion`,
      };
    }
    case 'leg_extension': {
      const ang = lerp(1.55, 0.08, p);
      return {
        head: [122, 74],
        shoulder: [124, 102],
        elbow: [128, 134],
        wrist: [142, 150],
        hip: [130, 154],
        knee: [186, 152],
        ankle: [186 + Math.cos(ang) * 52, 152 + Math.sin(ang) * 52],
        handCue: 'Grip side handles hard • Pull hips into seat',
        angleLabel: `${Math.round(lerp(90, 175, p))}° Knee`,
      };
    }
    case 'leg_curl': {
      const ang = lerp(0.12, 1.75, p);
      return {
        head: [122, 74],
        shoulder: [124, 102],
        elbow: [128, 134],
        wrist: [142, 150],
        hip: [130, 154],
        knee: [186, 152],
        ankle: [186 + Math.cos(ang) * 52, 152 + Math.sin(ang) * 52],
        handCue: 'Pad behind Achilles • Straight leg at top stretch',
        angleLabel: `${Math.round(lerp(172, 80, p))}° Knee`,
      };
    }
    case 'calf_raise': {
      const lift = lerp(-14, 10, p);
      return {
        head: [150, 56 + lift],
        shoulder: [150, 82 + lift],
        elbow: [150, 114 + lift],
        wrist: [150, 142 + lift],
        hip: [150, 144 + lift],
        knee: [150, 184 + lift],
        ankle: [150, 216 + lift],
        handCue: 'Balls of feet on edge • 2s deep stretch pause',
        angleLabel: 'Straight Knee',
      };
    }
    case 'abs_flexion': {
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
        handCue: 'Rope at temples • Curl ribs down toward pelvis',
        angleLabel: 'Spinal Flexion',
      };
    }
  }
}

export function ExerciseFormDemo({ exerciseId, profile, exerciseName }: ExerciseFormDemoProps) {
  const [view, setView] = useState<'diagram' | 'motion' | 'photos'>('diagram');
  const [cameraAngle, setCameraAngle] = useState<'side' | 'front'>(
    profile === 'lateral_raise' ? 'front' : 'side',
  );
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5>(1);
  const [progress, setProgress] = useState(0); // 0..1 within cycle

  const media = resolveExerciseMedia(exerciseId, exerciseName);
  const diagram = resolveSingleDiagram(exerciseId, exerciseName, profile);

  useEffect(() => {
    if (!playing || view !== 'motion') return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) * speed;
      last = now;
      setProgress((prev) => (prev + dt / 3700) % 1);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speed, view]);

  // Convert cycle progress [0..1] into rep depth p [0..1] + phase
  let p = 0;
  let phase = 'ECCENTRIC (2s)';
  if (progress < 0.54) {
    p = easeInOut(progress / 0.54);
    phase = 'ECCENTRIC (2s)';
  } else if (progress < 0.76) {
    p = 1;
    phase = 'STRETCH PAUSE';
  } else {
    p = 1 - easeInOut((progress - 0.76) / 0.24);
    phase = 'CONCENTRIC';
  }

  const pose = computeMultiViewPose(profile, p, cameraAngle);

  return (
    <div className="form-demo-box">
      <div className="form-demo-bar">
        <div className="demo-tabs">
          <button
            type="button"
            className={`demo-tab ${view === 'diagram' ? 'active' : ''}`}
            onClick={() => setView('diagram')}
          >
            <ImageIcon size={13} /> Reference Sheet
          </button>
          <button
            type="button"
            className={`demo-tab ${view === 'motion' ? 'active' : ''}`}
            onClick={() => setView('motion')}
          >
            <Play size={13} /> Continuous Motion
          </button>
          {media && (
            <button
              type="button"
              className={`demo-tab ${view === 'photos' ? 'active' : ''}`}
              onClick={() => setView('photos')}
            >
              <Eye size={13} /> Real Start/Peak
            </button>
          )}
        </div>

        <div className="demo-controls">
          {media && (
            <a
              href={media.youtubeSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="yt-link-btn"
              title="Watch video tutorials on YouTube"
            >
              <ExternalLink size={12} /> Watch Video
            </a>
          )}
        </div>
      </div>

      {view === 'diagram' && (
        <div className="diagram-demo-stage">
          <img src={diagram.file} alt={diagram.label} loading="lazy" />
          <div className="svg-demo-cue">{diagram.label}</div>
        </div>
      )}

      {view === 'motion' && (
        <div className="svg-demo-stage">
          <div className="motion-toolbar">
            <span className="tempo-phase-pill">{phase}</span>
            <span className="angle-pill">{pose.angleLabel}</span>
            <div className="motion-btns">
              <button
                type="button"
                className="mini-pill-btn"
                onClick={() => setCameraAngle((a) => (a === 'side' ? 'front' : 'side'))}
              >
                <RotateCw size={12} /> {cameraAngle === 'side' ? 'Side View' : 'Front View'}
              </button>
              <button
                type="button"
                className="mini-pill-btn"
                onClick={() => setSpeed((s) => (s === 1 ? 0.5 : s === 0.5 ? 1.5 : 1))}
              >
                {speed}×
              </button>
              <button
                type="button"
                className="mini-icon-btn"
                onClick={() => setPlaying((v) => !v)}
                aria-label={playing ? 'Pause motion' : 'Play motion'}
              >
                {playing ? <Pause size={13} /> : <Play size={13} />}
              </button>
            </div>
          </div>

          <svg
            viewBox="0 0 300 250"
            className="demo-svg"
            role="img"
            aria-label={`${exerciseName} continuous motion`}
          >
            <line x1="24" y1="228" x2="276" y2="228" stroke="#e2e8f0" strokeWidth="2" />
            {profile === 'squat' && cameraAngle === 'side' && (
              <line x1="80" y1="173" x2="225" y2="173" stroke="#93c5fd" strokeWidth="1.5" strokeDasharray="4 4" />
            )}
            <g stroke="#0f172a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <line x1={pose.shoulder[0]} y1={pose.shoulder[1]} x2={pose.hip[0]} y2={pose.hip[1]} />
              <line x1={pose.hip[0]} y1={pose.hip[1]} x2={pose.knee[0]} y2={pose.knee[1]} />
              <line x1={pose.knee[0]} y1={pose.knee[1]} x2={pose.ankle[0]} y2={pose.ankle[1]} />
              <line x1={pose.shoulder[0]} y1={pose.shoulder[1]} x2={pose.elbow[0]} y2={pose.elbow[1]} stroke="#4f46e5" />
              <line x1={pose.elbow[0]} y1={pose.elbow[1]} x2={pose.wrist[0]} y2={pose.wrist[1]} stroke="#4f46e5" />
              {pose.shoulder2 && pose.elbow2 && pose.wrist2 && (
                <>
                  <line x1={pose.shoulder[0]} y1={pose.shoulder[1]} x2={pose.shoulder2[0]} y2={pose.shoulder2[1]} />
                  <line x1={pose.shoulder2[0]} y1={pose.shoulder2[1]} x2={pose.elbow2[0]} y2={pose.elbow2[1]} stroke="#4f46e5" />
                  <line x1={pose.elbow2[0]} y1={pose.elbow2[1]} x2={pose.wrist2[0]} y2={pose.wrist2[1]} stroke="#4f46e5" />
                </>
              )}
              {pose.hip2 && pose.knee2 && pose.ankle2 && (
                <>
                  <line x1={pose.hip[0]} y1={pose.hip[1]} x2={pose.hip2[0]} y2={pose.hip2[1]} />
                  <line x1={pose.hip2[0]} y1={pose.hip2[1]} x2={pose.knee2[0]} y2={pose.knee2[1]} />
                  <line x1={pose.knee2[0]} y1={pose.knee2[1]} x2={pose.ankle2[0]} y2={pose.ankle2[1]} />
                </>
              )}
            </g>
            <circle cx={pose.head[0]} cy={pose.head[1]} r="12" fill="#0f172a" />
            {[pose.shoulder, pose.elbow, pose.wrist, pose.hip, pose.knee, pose.ankle].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="4.2" fill="#ffffff" stroke="#4f46e5" strokeWidth="2.2" />
            ))}
          </svg>

          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={progress}
            aria-label="Scrub repetition position"
            className="rep-scrubber"
            onChange={(e) => {
              setPlaying(false);
              setProgress(Number(e.target.value));
            }}
          />
          <div className="svg-demo-cue">{pose.handCue}</div>
        </div>
      )}

      {view === 'photos' && media && (
        <div className="sidebyside-stage">
          <div>
            <img src={media.startUrl} alt={`${exerciseName} start`} loading="lazy" />
            <span>1. Start / Stretch</span>
          </div>
          <div>
            <img src={media.peakUrl} alt={`${exerciseName} peak`} loading="lazy" />
            <span>2. Peak / Finish</span>
          </div>
        </div>
      )}
    </div>
  );
}
