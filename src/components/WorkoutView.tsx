import { Camera, Check, Minus, Moon, Play, Plus, RefreshCw, Timer, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ExerciseSpec } from '../data/program';
import {
  evaluateSetProgression,
  type LoggedSet,
  type WorkoutSessionLog,
} from '../engine/progression';
import type { RoutineProgram } from '../engine/routineParser';
import { CameraCoach } from './CameraCoach';

interface WorkoutViewProps {
  routine: RoutineProgram;
  logs: WorkoutSessionLog[];
  onSaveSession: (session: WorkoutSessionLog) => void;
}

function playTimerChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // Ignore if audio blocked
  }
}

export function WorkoutView({ routine, logs, onSaveSession }: WorkoutViewProps) {
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(0);
  const [sleepUnder6h, setSleepUnder6h] = useState(false);
  const [swappedNames, setSwappedNames] = useState<Record<string, string>>({});
  const [activeSets, setActiveSets] = useState<Record<string, LoggedSet[]>>({});
  const [draftInputs, setDraftInputs] = useState<Record<string, { weight: string; reps: string; rir: string }>>({});
  const [coachExercise, setCoachExercise] = useState<ExerciseSpec | null>(null);
  const [restRemaining, setRestRemaining] = useState<number | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    setSelectedDayIdx(0);
  }, [routine.id]);

  useEffect(() => {
    if (!coachExercise) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCoachExercise(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [coachExercise]);

  const day = routine.days[selectedDayIdx] ?? routine.days[0];
  const totalTargetSets = day.exercises.reduce(
    (sum, ex) => sum + (sleepUnder6h && ex.isIsolation && ex.sets > 2 ? ex.sets - 1 : ex.sets),
    0,
  );
  const totalLoggedSets = day.exercises.reduce(
    (sum, ex) => sum + (activeSets[ex.id]?.length ?? 0),
    0,
  );
  const sessionPct = totalTargetSets > 0 ? Math.min(100, Math.round((totalLoggedSets / totalTargetSets) * 100)) : 0;

  useEffect(() => {
    if (restRemaining === null) return;
    if (restRemaining <= 0) {
      playTimerChime();
      setRestRemaining(null);
      return;
    }
    const id = window.setTimeout(() => setRestRemaining((r) => (r !== null ? r - 1 : null)), 1000);
    return () => clearTimeout(id);
  }, [restRemaining]);

  const getPreviousSets = (exerciseId: string): LoggedSet[] => {
    for (let i = logs.length - 1; i >= 0; i--) {
      const found = logs[i].entries.find((e) => e.exerciseId === exerciseId);
      if (found && found.sets.length > 0) return found.sets;
    }
    return [];
  };

  const getDraft = (ex: ExerciseSpec) => {
    if (draftInputs[ex.id]) return draftInputs[ex.id];
    const prev = getPreviousSets(ex.id);
    const rec = evaluateSetProgression(ex, prev, sleepUnder6h);
    return {
      weight: String(rec.nextWeightKg),
      reps: String(ex.repMin),
      rir: sleepUnder6h ? '2' : '2',
    };
  };

  const addSet = (ex: ExerciseSpec, customReps?: number, formScore?: number, faults?: string[]) => {
    const draft = getDraft(ex);
    const weightKg = Number(draft.weight) || 0;
    const reps = customReps ?? (Number(draft.reps) || ex.repMin);
    const rir = Number(draft.rir) || 1;

    setActiveSets((prev) => {
      const current = prev[ex.id] ?? [];
      return {
        ...prev,
        [ex.id]: [
          ...current,
          {
            setNumber: current.length + 1,
            weightKg,
            reps,
            rir,
            formScore,
            faults,
          },
        ],
      };
    });
    setRestRemaining(ex.restSeconds);
  };

  const removeSet = (exId: string, idx: number) => {
    setActiveSets((prev) => {
      const list = (prev[exId] ?? []).filter((_, i) => i !== idx).map((s, i) => ({ ...s, setNumber: i + 1 }));
      return { ...prev, [exId]: list };
    });
  };

  const handleFinishWorkout = () => {
    const entries = day.exercises
      .map((ex) => ({
        exerciseId: ex.id,
        exerciseName: swappedNames[ex.id] ?? ex.name,
        sets: activeSets[ex.id] ?? [],
      }))
      .filter((e) => e.sets.length > 0);

    if (entries.length === 0) return;

    const today = new Date().toISOString().slice(0, 10);
    onSaveSession({
      id: `${day.id}_${Date.now()}`,
      dateIso: today,
      dayId: day.id,
      sleepUnder6h,
      entries,
    });

    setActiveSets({});
    setSavedBanner(`${day.shortName} saved! Progression updated for your next session.`);
    window.setTimeout(() => setSavedBanner(null), 4000);
  };

  return (
    <div className="workout-view">
      <div className="day-tabs">
        {routine.days.map((d, idx) => (
          <button
            key={`${d.id}_${idx}`}
            type="button"
            className={`day-tab ${idx === selectedDayIdx ? 'active' : ''}`}
            onClick={() => setSelectedDayIdx(idx)}
          >
            <strong>{d.shortName}</strong>
            <span>{d.scheduleDay}</span>
          </button>
        ))}
      </div>

      <div className="day-header-card">
        <div className="day-header-main">
          <h2>{day.title}</h2>
          <p className="muted">
            {day.focus} &nbsp;•&nbsp; ~{day.estMinutes} min
          </p>
          <div className="session-progress" aria-label={`Session progress: ${totalLoggedSets} of ${totalTargetSets} sets`}>
            <div className="session-progress-bar">
              <div className="session-progress-fill" style={{ width: `${sessionPct}%` }} />
            </div>
            <span>{totalLoggedSets} / {totalTargetSets} sets ({sessionPct}%)</span>
          </div>
        </div>
        <button
          type="button"
          className={`sleep-toggle ${sleepUnder6h ? 'active' : ''}`}
          aria-pressed={sleepUnder6h}
          onClick={() => setSleepUnder6h((s) => !s)}
        >
          <Moon size={16} />
          <span>{sleepUnder6h ? 'Sleep <6h Mode ON (2–3 RIR)' : 'Sleep <6h Autoregulation'}</span>
        </button>
      </div>

      {restRemaining !== null && (
        <div className="rest-banner">
          <div className="rest-left">
            <Timer size={18} />
            <span>
              Rest Timer: <strong>{Math.floor(restRemaining / 60)}:{String(restRemaining % 60).padStart(2, '0')}</strong>
            </span>
          </div>
          <div className="rest-actions">
            <button type="button" className="mini-btn" onClick={() => setRestRemaining((r) => (r ?? 0) + 15)}>
              +15s
            </button>
            <button type="button" className="mini-btn" onClick={() => setRestRemaining(null)}>
              Skip
            </button>
          </div>
        </div>
      )}

      {savedBanner && <div className="alert success">{savedBanner}</div>}

      {coachExercise && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${coachExercise.name} AI Form Coach`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setCoachExercise(null);
          }}
        >
          <div className="modal-card">
            <CameraCoach
              exercise={coachExercise}
              onClose={() => setCoachExercise(null)}
              onSaveSet={(reps, formScore, faults) => {
                addSet(coachExercise, reps, formScore, faults);
                setCoachExercise(null);
              }}
            />
          </div>
        </div>
      )}

      <div className="exercise-list">
        {day.exercises.map((ex, idx) => {
          const prevSets = getPreviousSets(ex.id);
          const currentSets = activeSets[ex.id] ?? [];
          const rec = evaluateSetProgression(
            ex,
            currentSets.length > 0 ? currentSets : prevSets,
            sleepUnder6h,
          );
          const draft = getDraft(ex);
          const targetSets =
            sleepUnder6h && ex.isIsolation && ex.sets > 2 ? ex.sets - 1 : ex.sets;
          const displayName = swappedNames[ex.id] ?? ex.name;

          return (
            <div key={ex.id} className="ex-card">
              <div className="ex-top">
                <div>
                  <span className="ex-num">#{idx + 1}</span>
                  <h3>{displayName}</h3>
                </div>
                <button
                  type="button"
                  className="camera-btn"
                  onClick={() => setCoachExercise(ex)}
                >
                  <Camera size={16} /> AI Form Check
                </button>
              </div>

              <div className="ex-meta">
                <span>{targetSets} × {ex.repMin}–{ex.repMax} reps</span>
                <span>{sleepUnder6h ? '2–3 RIR (Sleep Adj)' : ex.rirTarget}</span>
                <span>Rest {Math.round(ex.restSeconds)}s</span>
                <span>Tempo {ex.tempo}</span>
              </div>

              <div className={`prog-pill status-${rec.status}`}>
                <strong>{rec.headline}</strong>
                <span>{rec.detail}</span>
              </div>

              <div className="ex-cues">
                <p><strong>How to:</strong> {ex.howTo}</p>
                <p><strong>Avoid:</strong> {ex.mistakes}</p>
              </div>

              {ex.alternatives.length > 0 && (
                <div className="swap-row">
                  <RefreshCw size={14} />
                  <span>Alternative:</span>
                  <select
                    value={displayName}
                    onChange={(e) =>
                      setSwappedNames((prev) => ({ ...prev, [ex.id]: e.target.value }))
                    }
                  >
                    <option value={ex.name}>{ex.name} (Primary)</option>
                    {ex.alternatives.map((alt) => (
                      <option key={alt} value={alt}>
                        {alt}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {currentSets.length > 0 && (
                <div className="logged-sets">
                  {currentSets.map((s, sIdx) => (
                    <div key={sIdx} className="set-chip">
                      <span>
                        Set {s.setNumber}: <strong>{s.weightKg} kg × {s.reps}</strong> @ {s.rir} RIR
                        {typeof s.formScore === 'number' && (
                          <em className={s.formScore >= 85 ? 'good' : 'warn'}>
                            {' '}• {s.formScore}% form
                          </em>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeSet(ex.id, sIdx)}
                        aria-label={`Remove set ${s.setNumber}`}
                        title="Remove set"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="set-input-row">
                <div className="stepper-field">
                  <span className="stepper-lbl">Weight (kg)</span>
                  <div className="stepper-box">
                    <button
                      type="button"
                      className="step-btn"
                      aria-label={`Decrease weight by ${ex.incrementKg} kg`}
                      onClick={() => {
                        const next = Math.max(0, (Number(draft.weight) || 0) - ex.incrementKg);
                        setDraftInputs((p) => ({
                          ...p,
                          [ex.id]: { ...draft, weight: String(Number(next.toFixed(2))) },
                        }));
                      }}
                    >
                      <Minus size={14} />
                    </button>
                    <input
                      type="number"
                      step="0.5"
                      aria-label="Weight in kg"
                      value={draft.weight}
                      onChange={(e) =>
                        setDraftInputs((p) => ({
                          ...p,
                          [ex.id]: { ...draft, weight: e.target.value },
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="step-btn"
                      aria-label={`Increase weight by ${ex.incrementKg} kg`}
                      onClick={() => {
                        const next = (Number(draft.weight) || 0) + ex.incrementKg;
                        setDraftInputs((p) => ({
                          ...p,
                          [ex.id]: { ...draft, weight: String(Number(next.toFixed(2))) },
                        }));
                      }}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>

                <div className="stepper-field">
                  <span className="stepper-lbl">Reps</span>
                  <div className="stepper-box">
                    <button
                      type="button"
                      className="step-btn"
                      aria-label="Decrease reps by 1"
                      onClick={() => {
                        const next = Math.max(1, (Number(draft.reps) || ex.repMin) - 1);
                        setDraftInputs((p) => ({
                          ...p,
                          [ex.id]: { ...draft, reps: String(next) },
                        }));
                      }}
                    >
                      <Minus size={14} />
                    </button>
                    <input
                      type="number"
                      aria-label="Reps"
                      value={draft.reps}
                      onChange={(e) =>
                        setDraftInputs((p) => ({
                          ...p,
                          [ex.id]: { ...draft, reps: e.target.value },
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="step-btn"
                      aria-label="Increase reps by 1"
                      onClick={() => {
                        const next = (Number(draft.reps) || ex.repMin) + 1;
                        setDraftInputs((p) => ({
                          ...p,
                          [ex.id]: { ...draft, reps: String(next) },
                        }));
                      }}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>

                <label>
                  RIR
                  <input
                    type="number"
                    min="0"
                    max="5"
                    aria-label="Reps in reserve"
                    value={draft.rir}
                    onChange={(e) =>
                      setDraftInputs((p) => ({
                        ...p,
                        [ex.id]: { ...draft, rir: e.target.value },
                      }))
                    }
                  />
                </label>
                <button type="button" className="add-set-btn" onClick={() => addSet(ex)}>
                  <Plus size={16} /> Log Set
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="finish-bar">
        <button type="button" className="primary-btn large" onClick={handleFinishWorkout}>
          <Check size={18} /> Finish &amp; Save {day.shortName} Session
        </button>
        <button
          type="button"
          className="secondary-btn"
          onClick={() => setRestRemaining(90)}
        >
          <Play size={15} /> Quick 90s Timer
        </button>
      </div>
    </div>
  );
}
