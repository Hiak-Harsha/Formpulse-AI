import { ExternalLink, Image as ImageIcon, Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { resolveExerciseMedia } from '../data/exerciseMedia';
import type { BiomechProfile } from '../data/program';

interface ExerciseFormDemoProps {
  exerciseId: string;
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

export function ExerciseFormDemo({ exerciseId, profile, exerciseName }: ExerciseFormDemoProps) {
  const [view, setView] = useState<'motion' | 'sidebyside' | 'diagram'>('motion');
  const [playing, setPlaying] = useState(true);
  const [frame, setFrame] = useState<0 | 1>(0);

  const media = resolveExerciseMedia(exerciseId, exerciseName);
  const diagram = DIAGRAM_MAP[profile];

  useEffect(() => {
    if (!playing || view !== 'motion' || !media) return;
    const id = window.setInterval(() => {
      setFrame((f) => (f === 0 ? 1 : 0));
    }, 1350);
    return () => clearInterval(id);
  }, [playing, view, media]);

  return (
    <div className="form-demo-box">
      <div className="form-demo-bar">
        <div className="demo-tabs">
          {media && (
            <>
              <button
                type="button"
                className={`demo-tab ${view === 'motion' ? 'active' : ''}`}
                onClick={() => setView('motion')}
              >
                <Play size={13} /> Motion Demo
              </button>
              <button
                type="button"
                className={`demo-tab ${view === 'sidebyside' ? 'active' : ''}`}
                onClick={() => setView('sidebyside')}
              >
                Start / Peak
              </button>
            </>
          )}
          <button
            type="button"
            className={`demo-tab ${view === 'diagram' || !media ? 'active' : ''}`}
            onClick={() => setView('diagram')}
          >
            <ImageIcon size={13} /> Reference Sheet
          </button>
        </div>

        <div className="demo-controls">
          {view === 'motion' && media && (
            <>
              <span className="tempo-phase-pill">
                {frame === 0 ? 'START / STRETCH' : 'PEAK / LOCKOUT'}
              </span>
              <button
                type="button"
                className="mini-icon-btn"
                onClick={() => setPlaying((v) => !v)}
                aria-label={playing ? 'Pause demo' : 'Play demo'}
              >
                {playing ? <Pause size={13} /> : <Play size={13} />}
              </button>
            </>
          )}
          {media && (
            <a
              href={media.youtubeSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="yt-link-btn"
              title="Watch video tutorials on YouTube"
            >
              <ExternalLink size={12} /> Video
            </a>
          )}
        </div>
      </div>

      {view === 'motion' && media ? (
        <div className="photo-demo-stage">
          <img
            src={frame === 0 ? media.startUrl : media.peakUrl}
            alt={`${exerciseName} ${frame === 0 ? 'start position' : 'peak position'}`}
            loading="lazy"
          />
          <div className="svg-demo-cue">
            {media.matchedName} — {frame === 0 ? 'Position 1: Setup / Stretch' : 'Position 2: Peak / Contraction'}
          </div>
        </div>
      ) : view === 'sidebyside' && media ? (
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
      ) : (
        <div className="diagram-demo-stage">
          <img src={diagram.file} alt={diagram.label} loading="lazy" />
          <div className="svg-demo-cue">{diagram.label}</div>
        </div>
      )}
    </div>
  );
}
